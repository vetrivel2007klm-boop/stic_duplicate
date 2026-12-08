import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { dateOnly, internshipState } from "@/lib/server/format";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle("Failed to fetch project students", async () => {
    await requireUser(request, ["ADMIN", "MENTOR"]);
    const { id } = await params;

    const internships = await prisma.internship.findMany({
      where: { projectId: id },
      include: { user: { include: { student: { include: { department: true, college: true } } } } },
    });

    return Response.json(
      internships.flatMap((i) => {
        const student = i.user.student;
        if (!student) return [];
        return [
          {
            id: student.userId,
            name: student.name,
            regno: student.regNo,
            idno: student.idNo || "",
            email: i.user.email || "",
            department: student.department?.deptName || null,
            college: student.college?.collegeName || null,
            internship_id: i.id,
            stipend: i.stipend,
            internship_status: i.status === "ONGOING",
            start_date: dateOnly(i.startDate),
            end_date: dateOnly(i.endDate),
            state: internshipState(i.status),
            status: i.status,
          },
        ];
      })
    );
  });
}
