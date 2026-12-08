import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { STUDENT_FORMAT_INCLUDE, formatStudents } from "@/lib/server/format";
import { appCache } from "@/lib/server/tokens/cache";

// GET /students/active/internships: every student with their latest internship (admin list view).
export async function GET(request: Request) {
  return handle("Failed to fetch students", async () => {
    await requireUser(request, ["ADMIN"]);
    const payload = await appCache.get(
      "portal:students:active",
      120,
      async () => {
        const [students, attendanceRows] = await Promise.all([
          prisma.student.findMany({
            include: STUDENT_FORMAT_INCLUDE,
            orderBy: { createdAt: "desc" },
          }),
          prisma.attendance.findMany({
            select: { studentId: true, date: true, status: true, isHalfDay: true },
          }),
        ]);
        return formatStudents(students, { prefetchedAttendance: attendanceRows });
      },
      ["portal:students", "portal:internships", "portal:attendance", "portal:mentors"]
    );
    return Response.json(payload);
  });
}
