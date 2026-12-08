import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle } from "@/lib/server/http";
import { STUDENT_FORMAT_INCLUDE, formatStudents } from "@/lib/server/format";
import { appCache } from "@/lib/server/tokens/cache";

// GET /mentor/students: only the students assigned to the logged-in mentor.
export async function GET(request: Request) {
  return handle("Failed to fetch assigned students", async () => {
    const user = await requireUser(request, ["MENTOR"]);
    const payload = await appCache.get(
      `portal:mentor:students:${user.id}`,
      60,
      async () => {
        const mentor = await prisma.mentor.findUnique({ where: { userId: user.id }, select: { mid: true } });
        if (!mentor) throw new HttpError(404, "Mentor profile not found");

        const students = await prisma.student.findMany({
          where: { mentorId: mentor.mid },
          include: STUDENT_FORMAT_INCLUDE,
          orderBy: { name: "asc" },
        });
        return formatStudents(students);
      },
      ["portal:students", "portal:mentors"]
    );
    return Response.json(payload);
  });
}
