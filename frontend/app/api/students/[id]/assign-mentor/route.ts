import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle, readJson, str } from "@/lib/server/http";
import { findStudentByAnyId } from "@/lib/server/access";
import { STUDENT_FORMAT_INCLUDE, formatStudent } from "@/lib/server/format";

// Assign or reassign a student to a mentor.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle("Failed to assign mentor", async () => {
    await requireUser(request, ["ADMIN"]);
    const { id } = await params;
    const body = await readJson(request);
    const mentorId = str(body.mentorId)?.trim() || null;

    const student = await findStudentByAnyId(id);
    if (!student) throw new HttpError(404, "Student not found");

    if (mentorId) {
      const mentor = await prisma.mentor.findUnique({ where: { mid: mentorId }, include: { user: true } });
      if (!mentor) throw new HttpError(404, "Mentor not found");
      if (!mentor.user || mentor.user.role !== "MENTOR") {
        throw new HttpError(400, "Selected mentor does not have a mentor account");
      }
    }

    const updated = await prisma.student.update({
      where: { sid: student.sid },
      data: { mentorId },
      include: STUDENT_FORMAT_INCLUDE,
    });

    return Response.json({
      message: mentorId ? "Student assigned to mentor successfully" : "Mentor unassigned from student",
      student: await formatStudent(updated),
    });
  });
}
