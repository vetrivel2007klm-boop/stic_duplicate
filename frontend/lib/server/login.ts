import "server-only";
import bcrypt from "bcryptjs";
import { prisma } from "./db";
import { signToken } from "./auth";
import { HttpError, handle, readJson, str } from "./http";

const INVALID_CREDENTIALS = "Invalid credentials. Check your email/registration number and password.";

/** Shared by /api/login and /api/student/login: accepts an email or a student reg/ID number. */
export function handleLogin(request: Request): Promise<Response> {
  return handle("Internal server error during login", async () => {
    const body = await readJson(request);
    const loginId = (str(body.email) || str(body.regno) || str(body.identifier) || "").trim();
    const password = str(body.password);

    if (!loginId || !password) {
      throw new HttpError(400, "Email/RegNo and password are required");
    }

    const userSelect = {
      id: true,
      email: true,
      passwordHash: true,
      role: true,
      isFirstLogin: true,
      student: { select: { sid: true, regNo: true, name: true } },
      mentor: { select: { name: true } },
    } as const;

    const user = loginId.includes("@")
      ? (await prisma.user.findUnique({
          where: { email: loginId.toLowerCase() },
          select: userSelect,
        })) ??
        (await prisma.user.findFirst({
          where: { email: { equals: loginId, mode: "insensitive" as const } },
          select: userSelect,
        }))
      : await prisma.user.findFirst({
          where: {
            OR: [
              { student: { is: { regNo: { equals: loginId, mode: "insensitive" as const } } } },
              { student: { is: { idNo: { equals: loginId, mode: "insensitive" as const } } } },
            ],
          },
          select: userSelect,
        });

    // Same message for unknown accounts and wrong passwords so logins can't be used to probe for accounts.
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new HttpError(401, INVALID_CREDENTIALS);
    }

    const token = await signToken({
      id: user.id,
      email: user.email,
      role: user.role,
      isFirstLogin: user.isFirstLogin,
      studentId: user.student?.sid,
      regNo: user.student?.regNo,
    });

    const displayName = user.mentor?.name || user.student?.name || user.email;

    return Response.json({
      access_token: token,
      token_type: "bearer",
      student_name: displayName,
      role: user.role,
      first_login: user.isFirstLogin,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        is_first_login: user.isFirstLogin,
        name: displayName,
        regno: user.student?.regNo || null,
        student_id: user.student?.sid || null,
      },
    });
  });
}
