import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle } from "@/lib/server/http";
import { findStudentByAnyId } from "@/lib/server/access";

// Moves the student's latest internship to ONGOING.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle("Failed to approve student", async () => {
    await requireUser(request, ["ADMIN"]);
    const { id } = await params;

    const student = await findStudentByAnyId(id);
    const userId = student?.userId ?? id;

    const internship = await prisma.internship.findFirst({
      where: { stuId: userId },
      orderBy: { createdAt: "desc" },
    });
    if (!internship) throw new HttpError(404, "No internship found for student");

    const updated = await prisma.internship.update({
      where: { id: internship.id },
      data: { status: "ONGOING" },
    });

    return Response.json({
      message: "Student approved for studying status",
      student_id: userId,
      state: "assigned",
      status: updated.status,
    });
  });
}
