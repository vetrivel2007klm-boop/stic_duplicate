import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle } from "@/lib/server/http";
import { appCache } from "@/lib/server/tokens/cache";

export async function GET(request: Request) {
  return handle("Failed to fetch mentor profile", async () => {
    const user = await requireUser(request, ["MENTOR"], { allowFirstLogin: true });
    const payload = await appCache.get(
      `portal:mentor:me:${user.id}`,
      60,
      async () => {
        const [dbUser, mentor] = await Promise.all([
          prisma.user.findUnique({ where: { id: user.id }, select: { isFirstLogin: true } }),
          prisma.mentor.findFirst({
            where: {
              OR: [
                { userId: user.id },
                ...(user.email ? [{ email: { equals: user.email, mode: "insensitive" as const } }] : []),
              ],
            },
            select: { mid: true, userId: true, name: true, email: true, phone: true },
          }),
        ]);
        if (!mentor) throw new HttpError(404, "Mentor profile not found");
        return {
          id: mentor.mid,
          mid: mentor.mid,
          userId: mentor.userId,
          name: mentor.name,
          email: mentor.email,
          phone: mentor.phone || "",
          is_first_login: dbUser?.isFirstLogin ?? false,
          role: "MENTOR",
        };
      },
      ["portal:mentors", "auth-state"]
    );
    return Response.json(payload);
  });
}
