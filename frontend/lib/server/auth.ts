import "server-only";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { validatePassword } from "@/lib/validation";
import { prisma } from "./db";
import { HttpError, readJson, str } from "./http";
import { appCache } from "./tokens/cache";

export type Role = "ADMIN" | "STUDENT" | "MENTOR" | "TOKEN" | "COUNTER";

export interface AuthUser {
  id: string;
  email: string;
  role: string;
  isFirstLogin?: boolean;
  studentId?: string;
  regNo?: string;
}

const DEV_JWT_SECRET = "dev-only-insecure-jwt-secret";
let warnedAboutDevSecret = false;

// Read lazily: `next build` imports route modules without runtime secrets present.
function jwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret) return new TextEncoder().encode(secret);

  if (process.env.NODE_ENV === "production") {
    throw new Error("JWT_SECRET must be set in production.");
  }
  if (!warnedAboutDevSecret) {
    console.warn("JWT_SECRET is not set; using an insecure development secret.");
    warnedAboutDevSecret = true;
  }
  return new TextEncoder().encode(DEV_JWT_SECRET);
}

export async function signToken(user: AuthUser): Promise<string> {
  return new SignJWT({ ...user })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt()
    .setExpirationTime("24h")
    .sign(jwtSecret());
}

/**
 * Verifies the `Authorization: Bearer <token>` header and, when `roles` is
 * given, that the user has one of them. For students, enforces completion of
 * first-login password change in PostgreSQL unless `allowFirstLogin` is set.
 * Throws HttpError(401/403) otherwise.
 */
export async function requireUser(
  request: Request,
  roles?: Role[],
  options?: { allowFirstLogin?: boolean }
): Promise<AuthUser> {
  const header = request.headers.get("authorization");
  if (!header || !header.startsWith("Bearer ")) {
    throw new HttpError(401, "Missing or invalid authorization header");
  }

  const secret = jwtSecret();
  let user: AuthUser;
  try {
    const { payload } = await jwtVerify(header.slice("Bearer ".length), secret, { algorithms: ["HS256"] });
    if (typeof payload.id !== "string" || typeof payload.role !== "string") throw new Error("Malformed token");
    user = payload as unknown as AuthUser;
  } catch {
    throw new HttpError(401, "Invalid or expired token");
  }

  if (roles && !roles.includes(user.role as Role)) {
    throw new HttpError(403, "Access denied: insufficient permissions");
  }

  if ((user.role === "STUDENT" || user.role === "MENTOR") && !options?.allowFirstLogin) {
    const dbUser = await appCache.get(
      `auth:firstLogin:${user.id}`,
      120,
      () =>
        prisma.user.findUnique({
          where: { id: user.id },
          select: { isFirstLogin: true },
        }),
      ["auth-state"]
    );
    if (!dbUser) {
      throw new HttpError(401, "Invalid or expired token");
    }
    if (dbUser.isFirstLogin) {
      throw new HttpError(403, "Password change is required on first login before accessing the portal.");
    }
  }
  return user;
}

/** Shared password-change handler for student and mentor portals. */
export async function handleAccountPasswordChange(request: Request, allowedRoles: Role[]) {
  const user = await requireUser(request, allowedRoles, { allowFirstLogin: true });
  const body = await readJson(request);
  const oldPassword = str(body.old_password);
  const newPassword = str(body.new_password);
  if (!oldPassword) throw new HttpError(400, "Current password is required.");

  const check = validatePassword(newPassword, "New password");
  if (!check.valid) throw new HttpError(400, check.error);
  if (check.value === oldPassword) {
    throw new HttpError(400, "New password must be different from your current password.");
  }

  const account = await prisma.user.findUnique({
    where: { id: user.id },
    include: { student: true },
  });
  if (!account) throw new HttpError(404, "User not found");
  if (!(await bcrypt.compare(oldPassword, account.passwordHash))) {
    throw new HttpError(400, "Incorrect current password.");
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(check.value, 10), isFirstLogin: false },
  });

  const access_token = await signToken({
    id: account.id,
    email: account.email,
    role: account.role,
    isFirstLogin: false,
    studentId: account.student?.sid,
    regNo: account.student?.regNo,
  });

  return Response.json({ message: "Password updated successfully", access_token });
}
