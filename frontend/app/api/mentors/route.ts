import bcrypt from "bcryptjs";
import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle, readJson, str } from "@/lib/server/http";
import { deriveMentorPassword, MENTOR_STUDENTS_INCLUDE, formatMentor } from "@/lib/server/mentors";
import { appCache } from "@/lib/server/tokens/cache";
import { runInBackgroundEmail, sendMentorWelcomeEmail } from "@/lib/server/email";
import { validateMentorEmail, validateName, validatePhone } from "@/lib/validation";

export async function GET(request: Request) {
  return handle("Failed to fetch mentors", async () => {
    await requireUser(request, ["ADMIN", "MENTOR"]);
    const payload = await appCache.get(
      "portal:mentors:list",
      120,
      async () => {
        const [mentors, attendanceRows] = await Promise.all([
          prisma.mentor.findMany({
            include: MENTOR_STUDENTS_INCLUDE,
            orderBy: { name: "asc" },
          }),
          prisma.attendance.findMany({
            select: { studentId: true, date: true, status: true, isHalfDay: true },
          }),
        ]);
        return Promise.all(mentors.map((mentor) => formatMentor(mentor, attendanceRows)));
      },
      ["portal:mentors", "portal:students", "portal:internships", "portal:attendance"]
    );
    return Response.json(payload);
  });
}

export async function POST(request: Request) {
  return handle("Failed to create mentor", async () => {
    await requireUser(request, ["ADMIN"]);
    const body = await readJson(request);
    const nameCheck = validateName(str(body.name), "Mentor name");
    if (!nameCheck.valid) throw new HttpError(400, nameCheck.error);
    const emailCheck = validateMentorEmail(str(body.email));
    if (!emailCheck.valid) throw new HttpError(400, emailCheck.error);
    const phoneCheck = validatePhone(str(body.phone), { required: true });
    if (!phoneCheck.valid) throw new HttpError(400, phoneCheck.error);

    const name = nameCheck.value;
    const email = emailCheck.value;
    const phone = phoneCheck.value;

    const existingMentor = await prisma.mentor.findUnique({ where: { email } });
    if (existingMentor) throw new HttpError(400, "A mentor with this email already exists");

    const initialPassword = deriveMentorPassword(name);

    // Reuse an existing login for this email, otherwise create one with the name-based password (requires first-login change).
    const user =
      (await prisma.user.findUnique({ where: { email } })) ??
      (await prisma.user.create({
        data: {
          email,
          passwordHash: await bcrypt.hash(initialPassword, 10),
          role: "MENTOR",
          isFirstLogin: true,
        },
      }));

    const mentor = await prisma.mentor.create({
      data: { userId: user.id, name, email, phone },
    });

    runInBackgroundEmail(`Mentor welcome email (${email})`, () =>
      sendMentorWelcomeEmail({
        toEmail: email,
        mentorName: name,
        initialPassword,
      })
    );

    return Response.json(await formatMentor(mentor), { status: 201 });
  });
}
