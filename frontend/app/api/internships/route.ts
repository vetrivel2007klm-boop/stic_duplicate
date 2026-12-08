import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle, optionalInt, presentId, readJson, str } from "@/lib/server/http";
import { dateOnly } from "@/lib/server/format";
import { addInternshipWorkingDaysDate, calculateInternshipDays } from "@/lib/studentDisplay";
import type { InternshipStatus } from "@prisma/client";
import { INTERNSHIP_LIST_INCLUDE, evaluateStudentAttendanceSummary, formatInternship } from "@/lib/server/internships";
import { appCache } from "@/lib/server/tokens/cache";

export async function GET(request: Request) {
  return handle("Failed to fetch internships", async () => {
    await requireUser(request, ["ADMIN", "MENTOR"]);
    const payload = await appCache.get(
      "portal:internships:list",
      120,
      async () => {
        const [internships, attendanceRows] = await Promise.all([
          prisma.internship.findMany({
            include: INTERNSHIP_LIST_INCLUDE,
            orderBy: { createdAt: "desc" },
          }),
          prisma.attendance.findMany({
            select: { studentId: true, date: true, status: true, isHalfDay: true },
          }),
        ]);
        const { checksByInternship } = await evaluateStudentAttendanceSummary([], internships, attendanceRows);
        return Promise.all(internships.map((i) => formatInternship(i, checksByInternship.get(i.id))));
      },
      ["portal:internships", "portal:students", "portal:attendance", "portal:projects"]
    );
    return Response.json(payload);
  });
}

export async function POST(request: Request) {
  return handle("Failed to create internship", async () => {
    await requireUser(request, ["ADMIN"]);
    const body = await readJson(request);
    const userId = str(body.stu_id) || str(body.student);
    if (!userId) throw new HttpError(400, "Student ID required");

    // New internships start pending unless the caller explicitly asks for another state.
    let status: InternshipStatus = "VPENDING";
    if (body.status === "ONGOING" || body.state === "assigned") status = "ONGOING";
    if (body.status === "COMPELETED" || body.state === "Nil") status = "COMPELETED";
    const startDate = str(body.start_date);
    const endDate = str(body.end_date);
    const requestedDays = optionalInt(body.duration_days ?? body.number_of_days ?? body.durationDays);
    const start = startDate ? new Date(startDate) : new Date();
    const end = endDate
      ? new Date(endDate)
      : addInternshipWorkingDaysDate(start, requestedDays && requestedDays > 0 ? requestedDays : 15);
    const durationDays = calculateInternshipDays(start, end, requestedDays);

    const internship = await prisma.internship.create({
      data: {
        stuId: userId,
        projectId: presentId(body.project_id) ?? null,
        stipend: Boolean(body.stipend),
        startDate: start,
        endDate: end,
        durationDays,
        status,
      },
    });

    return Response.json(
      {
        id: internship.id,
        stu_id: internship.stuId,
        project_id: internship.projectId,
        stipend: internship.stipend,
        start_date: dateOnly(internship.startDate) ?? undefined,
        end_date: dateOnly(internship.endDate) ?? undefined,
        status: internship.status,
        ofr_ltr_url: null,
        od_ltr_url: null,
        comp_cert_url: null,
        project_document_url: null,
      },
      { status: 201 }
    );
  });
}
