import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { STUDENT_FORMAT_INCLUDE, formatStudents } from "@/lib/server/format";

// GET /students/active/internships: every student with their latest internship (admin list view).
export async function GET(request: Request) {
  return handle("Failed to fetch students", async () => {
    await requireUser(request, ["ADMIN"]);
    const students = await prisma.student.findMany({
      include: STUDENT_FORMAT_INCLUDE,
      orderBy: { createdAt: "desc" },
    });
    return Response.json(await formatStudents(students));
  });
}
