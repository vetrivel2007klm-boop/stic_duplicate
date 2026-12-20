import bcrypt from "bcryptjs";
import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle, readJson, str } from "@/lib/server/http";
import { deriveMentorPassword } from "@/lib/server/mentors";
import { runInBackgroundEmail, sendMentorWelcomeEmail } from "@/lib/server/email";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle("Failed to reset mentor password", async () => {
    await requireUser(request, ["ADMIN"]);
    const { id } = await params;
    const body = await readJson(request);

    const mentor = await prisma.mentor.findUnique({ where: { mid: id } });
    if (!mentor) throw new HttpError(404, "Mentor not found");

    const password = str(body.new_password) || deriveMentorPassword(mentor.name);
    const passwordHash = await bcrypt.hash(password, 10);

    if (mentor.userId) {
      await prisma.user.update({ where: { id: mentor.userId }, data: { passwordHash, isFirstLogin: true } });
    } else {
      // Mentors created before logins existed get an account on first reset.
      await prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: { email: mentor.email.toLowerCase(), passwordHash, role: "MENTOR", isFirstLogin: true },
        });
        await tx.mentor.update({ where: { mid: mentor.mid }, data: { userId: user.id } });
      });
    }

    runInBackgroundEmail(`Mentor password reset email (${mentor.email})`, () =>
      sendMentorWelcomeEmail({
        toEmail: mentor.email,
        mentorName: mentor.name,
        initialPassword: password,
        isPasswordReset: true,
      })
    );

    return Response.json({
      message: `Password for mentor ${mentor.name} reset to (${password}) and emailed to ${mentor.email}`,
    });
  });
}
