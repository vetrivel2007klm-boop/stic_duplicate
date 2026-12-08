import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle } from "@/lib/server/http";
import { assertMentorAssigned, findStudentByAnyId } from "@/lib/server/access";
import { formatAttendance } from "@/lib/server/format";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle("Failed to fetch student attendance", async () => {
    const user = await requireUser(request);
    const { id } = await params;

    const student = await findStudentByAnyId(id);
    const userId = student?.userId ?? id;

    if (user.role === "STUDENT" && user.id !== userId) {
      throw new HttpError(403, "Students can only view their own attendance");
    }
    await assertMentorAssigned(user, student, "Mentors can only view attendance for students assigned to them");

    const logs = await prisma.attendance.findMany({ where: { studentId: userId }, orderBy: { date: "desc" } });
    return Response.json(logs.map(formatAttendance));
  });
}
