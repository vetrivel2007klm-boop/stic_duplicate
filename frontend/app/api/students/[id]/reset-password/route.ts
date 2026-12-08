import bcrypt from "bcryptjs";
import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle } from "@/lib/server/http";
import { findStudentByAnyId } from "@/lib/server/access";

// Resets the student's password back to their registration number.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle("Failed to reset password", async () => {
    await requireUser(request, ["ADMIN"]);
    const { id } = await params;

    const student = await findStudentByAnyId(id);
    if (!student) throw new HttpError(404, "Student not found");

    const defaultPassword = (student.regNo || student.idNo || "123456").trim();
    await prisma.user.update({
      where: { id: student.userId },
      data: { passwordHash: await bcrypt.hash(defaultPassword, 10), isFirstLogin: true },
    });

    return Response.json({ message: `Password for ${student.name} reset to default ID number` });
  });
}
