import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle } from "@/lib/server/http";
import { isUuid } from "@/lib/server/access";

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle("Failed to delete student", async () => {
    await requireUser(request, ["ADMIN"]);
    const { id } = await params;

    // Deleting the user cascades to the student, internships and attendance in one query.
    const result = await prisma.user.deleteMany({
      where: {
        OR: [
          ...(isUuid(id) ? [{ id }, { student: { is: { sid: id } } }] : []),
          { student: { is: { regNo: id } } },
          { student: { is: { idNo: id } } },
        ],
      },
    });
    if (result.count === 0) throw new HttpError(404, "Student not found");

    return Response.json({ message: "Student deleted successfully" });
  });
}
