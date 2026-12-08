import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle } from "@/lib/server/http";
import { placeholderEmail } from "@/lib/server/students";

export async function GET(request: Request, { params }: { params: Promise<{ enrollmentId: string }> }) {
  return handle("Autofill failed", async () => {
    await requireUser(request, ["ADMIN", "MENTOR"]);
    const { enrollmentId } = await params;

    const student = await prisma.student.findFirst({
      where: {
        OR: [
          { regNo: { equals: enrollmentId, mode: "insensitive" } },
          { idNo: { equals: enrollmentId, mode: "insensitive" } },
        ],
      },
      include: { department: true, college: true },
    });
    if (!student) throw new HttpError(404, "Student not found");

    return Response.json({
      name: student.name,
      email: placeholderEmail(student.regNo),
      department: student.department?.deptName || "",
      organization: student.college?.collegeName || "",
      passout_year: student.passoutYear ?? new Date().getFullYear(),
    });
  });
}
