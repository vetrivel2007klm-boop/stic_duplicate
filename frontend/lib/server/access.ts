import "server-only";
import type { Student } from "@prisma/client";
import { prisma } from "./db";
import { HttpError } from "./http";
import type { AuthUser } from "./auth";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

/**
 * The frontend refers to students by their user id (UUID) and occasionally by
 * the student `sid`; accept either.
 */
export function studentIdFilter(id: string) {
  return isUuid(id) ? { OR: [{ userId: id }, { sid: id }] } : { sid: id };
}

export async function findStudentByAnyId(id: string): Promise<Student | null> {
  return prisma.student.findFirst({ where: studentIdFilter(id) });
}

/** Mentors may only act on students assigned to them; other roles pass through. */
export async function assertMentorAssigned(
  user: AuthUser,
  student: Pick<Student, "mentorId"> | null | undefined,
  message: string
): Promise<void> {
  if (user.role !== "MENTOR") return;
  const mentor = await prisma.mentor.findUnique({ where: { userId: user.id } });
  if (!student || !mentor || student.mentorId !== mentor.mid) {
    throw new HttpError(403, message);
  }
}
