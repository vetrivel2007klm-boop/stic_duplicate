import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle, readJson, str } from "@/lib/server/http";
import { dateOnly, formatAttendance } from "@/lib/server/format";
import { isInternshipAttendanceEligible, syncInternshipStatusByStudentIds } from "@/lib/server/internships";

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
    const todayIst = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const targetDateStr = (date || todayIst).slice(0, 10);
    const scanDate = new Date(targetDateStr);

    const normalizedCodes = Array.from(
      new Set(regnos.map((r) => String(r).trim()).filter(Boolean))
    );

    const matchedStudents = normalizedCodes.length
      ? await prisma.student.findMany({
          where: {
            OR: normalizedCodes.flatMap((code) => [
              { regNo: { equals: code, mode: "insensitive" } },
              { idNo: { equals: code, mode: "insensitive" } },
            ]),
          },
          select: {
            sid: true,
            userId: true,
            name: true,
            regNo: true,
            idNo: true,
            user: {
              select: {
                internships: {
                  orderBy: { createdAt: "desc" },
                  take: 1,
                  select: { id: true, status: true, startDate: true, endDate: true, compCertUrl: true },
                },
              },
            },
          },
        })
      : [];

    const studentByCode = new Map<string, (typeof matchedStudents)[number]>();
    for (const s of matchedStudents) {
      if (s.regNo) studentByCode.set(s.regNo.toLowerCase(), s);
      if (s.idNo) studentByCode.set(s.idNo.toLowerCase(), s);
    }

    const eligibleEntries: Array<{ regno: string; student: (typeof matchedStudents)[number] }> = [];
    const notFound: string[] = [];
    const notEligible: string[] = [];
    const notEligibleDetails: Array<{ regno: string; reason: string }> = [];
    const alreadyMarked: string[] = [];
    const seenStudentIds = new Set<string>();

    for (const rawRegno of regnos) {
      const code = String(rawRegno).trim();
      if (!code) continue;
      const student = studentByCode.get(code.toLowerCase());
      if (!student) {
        notFound.push(code);
        continue;
      }

      if (seenStudentIds.has(student.userId)) {
        alreadyMarked.push(code);
        continue;
      }

      const latestInternship = student.user.internships[0] ?? null;
      const eligibility = isInternshipAttendanceEligible(latestInternship, dateOnly(scanDate) || targetDateStr);
      if (!eligibility.eligible) {
        notEligible.push(code);
        notEligibleDetails.push({ regno: code, reason: eligibility.reason });
        continue;
      }

      seenStudentIds.add(student.userId);
      eligibleEntries.push({ regno: code, student });
    }

    const eligibleUserIds = Array.from(new Set(eligibleEntries.map((e) => e.student.userId)));
    const existingLogs = eligibleUserIds.length
      ? await prisma.attendance.findMany({
          where: { studentId: { in: eligibleUserIds }, date: scanDate },
        })
      : [];
    const existingByUser = new Map(existingLogs.map((row) => [row.studentId, row]));

    // Only one attendance mark per student per day is allowed.
    const entriesToCreateOrUpdate: typeof eligibleEntries = [];
    for (const entry of eligibleEntries) {
      const existing = existingByUser.get(entry.student.userId);
      if (existing && existing.status === true) {
        alreadyMarked.push(entry.regno);
      } else {
        entriesToCreateOrUpdate.push(entry);
      }
    }

    const now = new Date();
    const markedUserIds: string[] = [];
    const writtenRecords = await Promise.all(
      entriesToCreateOrUpdate.map(async ({ student }) => {
        const existing = existingByUser.get(student.userId);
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

        markedUserIds.push(student.userId);
        return { ...formatAttendance(record), student_name: student.name, regno: student.regNo };
      })
    );

    if (markedUserIds.length > 0) {
      void syncInternshipStatusByStudentIds(markedUserIds).catch((err) => {
        console.warn("Async status sync after batch-scan failed:", err);
      });
    }

    return Response.json({
      message: `Batch scan processed for ${writtenRecords.length} students`,
      mode,
      marked: writtenRecords.length,
      results: writtenRecords,
      not_found: notFound,
      not_eligible: notEligible,
      not_eligible_details: notEligibleDetails,
      already_marked: alreadyMarked,
    });
  });
}
