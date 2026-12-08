import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle, readJson, str } from "@/lib/server/http";
import { formatAttendance } from "@/lib/server/format";
import { syncInternshipStatusByStudentIds } from "@/lib/server/internships";

// Barcode scanner batch: check students in or out by registration/ID number.
export async function POST(request: Request) {
  return handle("Failed to process batch scan", async () => {
    await requireUser(request, ["ADMIN", "MENTOR"]);
    const body = await readJson(request);
    const regnos = body.students;
    if (!Array.isArray(regnos)) throw new HttpError(400, "students (regnos) array required");

    const mode = body.mode === "checkout" ? "checkout" : "checkin";
    const halfDay = typeof body.is_half_day === "boolean" ? body.is_half_day : undefined;
    const date = str(body.date);
    const scanDate = new Date(date || new Date().toISOString().split("T")[0]);

    const results: unknown[] = [];
    const notFound: unknown[] = [];
    const notEligible: unknown[] = [];
    const updatedUserIds: string[] = [];

    for (const regno of regnos) {
      const code = String(regno).trim();
      const student = await prisma.student.findFirst({
        where: {
          OR: [
            { regNo: { equals: code, mode: "insensitive" } },
            { idNo: { equals: code, mode: "insensitive" } },
          ],
        },
      });
      if (!student) {
        notFound.push(regno);
        continue;
      }

      // Only students on an active internship can be marked.
      const internship = await prisma.internship.findFirst({
        where: { stuId: student.userId, status: "ONGOING" },
      });
      if (!internship) {
        notEligible.push(regno);
        continue;
      }

      const existing = await prisma.attendance.findFirst({
        where: { studentId: student.userId, date: scanDate },
      });
      const now = new Date();

      const record = existing
        ? await prisma.attendance.update({
            where: { id: existing.id },
            data:
              mode === "checkout"
                ? { checkOut: now, isHalfDay: halfDay ?? existing.isHalfDay }
                : { status: true, checkIn: existing.checkIn || now, isHalfDay: halfDay ?? existing.isHalfDay },
          })
        : await prisma.attendance.create({
            data: {
              studentId: student.userId,
              date: scanDate,
              status: true,
              ...(mode === "checkout" ? { checkOut: now } : { checkIn: now }),
              isHalfDay: Boolean(halfDay),
            },
          });

      updatedUserIds.push(student.userId);
      results.push({ ...formatAttendance(record), student_name: student.name, regno: student.regNo });
    }

    await syncInternshipStatusByStudentIds(updatedUserIds);

    return Response.json({
      message: `Batch scan processed for ${results.length} students`,
      mode,
      marked: results.length,
      results,
      not_found: notFound,
      not_eligible: notEligible,
    });
  });
}
