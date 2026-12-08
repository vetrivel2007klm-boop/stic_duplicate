import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle } from "@/lib/server/http";
import { MENTOR_STUDENTS_INCLUDE, formatMentor } from "@/lib/server/mentors";

export async function GET(request: Request) {
  return handle("Failed to fetch mentor profile", async () => {
    const user = await requireUser(request, ["MENTOR"], { allowFirstLogin: true });
    const [dbUser, mentor] = await Promise.all([
      prisma.user.findUnique({ where: { id: user.id }, select: { isFirstLogin: true } }),
      prisma.mentor.findFirst({
        where: {
          OR: [{ userId: user.id }, ...(user.email ? [{ email: { equals: user.email, mode: "insensitive" as const } }] : [])],
        },
        include: MENTOR_STUDENTS_INCLUDE,
      }),
    ]);
    if (!mentor) throw new HttpError(404, "Mentor profile not found");
    const isFirstLogin = dbUser?.isFirstLogin ?? false;
    const formatted = await formatMentor(isFirstLogin ? { ...mentor, students: [] } : mentor);
    return Response.json({ ...formatted, is_first_login: isFirstLogin, role: "MENTOR" });
  });
}
