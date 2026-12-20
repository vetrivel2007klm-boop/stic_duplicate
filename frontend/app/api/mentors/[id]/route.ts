import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle, readJson, str } from "@/lib/server/http";
import { deriveMentorPassword, MENTOR_STUDENTS_INCLUDE, formatMentor } from "@/lib/server/mentors";
import { runInBackgroundEmail, sendMentorWelcomeEmail } from "@/lib/server/email";
import { validateEmail, validateMentorEmail, validateName, validatePhone } from "@/lib/validation";

type Params = { params: Promise<{ id: string }> };

export async function PUT(request: Request, { params }: Params) {
  return handle("Failed to update mentor", async () => {
    const user = await requireUser(request);
    const { id } = await params;
    const body = await readJson(request);

    const existing = await prisma.mentor.findUnique({ where: { mid: id } });
    if (!existing) throw new HttpError(404, "Mentor not found");
    if (user.role !== "ADMIN") {
      throw new HttpError(403, "Access denied: only administrators can edit mentor profiles");
    }

    let nextName = existing.name;
    if (body.name !== undefined) {
      const nameCheck = validateName(str(body.name), "Mentor name");
      if (!nameCheck.valid) throw new HttpError(400, nameCheck.error);
      nextName = nameCheck.value;
    }

    let nextEmail = existing.email;
    let emailChanged = false;
    if (body.email !== undefined) {
      const candidate = str(body.email)?.trim().toLowerCase() ?? "";
      const emailCheck =
        candidate === existing.email.toLowerCase()
          ? validateEmail(candidate)
          : validateMentorEmail(candidate);
      if (!emailCheck.valid) throw new HttpError(400, emailCheck.error);
      nextEmail = emailCheck.value;
      emailChanged = nextEmail !== existing.email;
    }

    let nextPhone = existing.phone;
    if (body.phone !== undefined) {
      const phoneCheck = validatePhone(str(body.phone), { required: true });
      if (!phoneCheck.valid) throw new HttpError(400, phoneCheck.error);
      nextPhone = phoneCheck.value;
    }

    const updated = await prisma.mentor.update({
      where: { mid: id },
      data: {
        name: nextName,
        email: nextEmail,
        phone: nextPhone,
      },
      include: MENTOR_STUDENTS_INCLUDE,
    });

    // Keep the login email in step with the mentor profile and deliver credentials if updated.
    if (emailChanged && existing.userId) {
      await prisma.user.update({ where: { id: existing.userId }, data: { email: nextEmail } }).catch((error) => {
        console.warn("Could not update mentor login email:", error);
      });
      runInBackgroundEmail(`Mentor updated email (${nextEmail})`, () =>
        sendMentorWelcomeEmail({
          toEmail: nextEmail,
          mentorName: nextName,
          initialPassword: deriveMentorPassword(nextName),
        })
      );
    }

    return Response.json(await formatMentor(updated));
  });
}

export async function DELETE(request: Request, { params }: Params) {
  return handle("Failed to delete mentor", async () => {
    await requireUser(request, ["ADMIN"]);
    const { id } = await params;

    const mentor = await prisma.mentor.findUnique({ where: { mid: id } });
    if (!mentor) throw new HttpError(404, "Mentor not found");

    await prisma.mentor.delete({ where: { mid: id } });
    if (mentor.userId) {
      await prisma.user.delete({ where: { id: mentor.userId } }).catch((error) => {
        console.warn("Could not delete mentor login:", error);
      });
    }
    return Response.json({ message: "Mentor deleted successfully" });
  });
}
