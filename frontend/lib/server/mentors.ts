import "server-only";
import type { Mentor, Prisma } from "@prisma/client";
import { dateOnly } from "./format";
import { deriveInternshipStatus, evaluateStudentAttendanceSummary, isCompletionDateReached } from "./internships";
import { internshipFileUrls } from "./storage";
import { calculateInternshipDays, formatDepartmentShort, toRomanYear } from "@/lib/studentDisplay";

export const DEFAULT_MENTOR_PASSWORD = "mentor123";

/** Derives an initial mentor login password directly from the mentor's name (lowercase letters/digits). */
export function deriveMentorPassword(name: string): string {
  const cleaned = name
    .trim()
    .replace(/^(dr|mr|mrs|ms|prof)\.?\s+/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
  return cleaned || "mentor";
}

export const MENTOR_STUDENTS_INCLUDE = {
  students: {
    include: {
      department: true,
      college: true,
      user: {
        include: {
          internships: {
            orderBy: { createdAt: "desc" as const },
            take: 1,
            include: { project: true },
          },
        },
      },
    },
    orderBy: { name: "asc" as const },
  },
} satisfies Prisma.MentorInclude;

export type MentorWithStudents = Mentor & {
  students?: Prisma.MentorGetPayload<{ include: typeof MENTOR_STUDENTS_INCLUDE }>["students"];
};

export async function formatMentor(
  mentor: MentorWithStudents,
  prefetchedAttendance?: Array<{ studentId: string; date: Date; status: boolean; isHalfDay?: boolean }>
) {
  const students = mentor.students || [];
  const latestInternships = students
    .map((s) => s.user?.internships?.[0])
    .filter((i): i is NonNullable<typeof i> => Boolean(i));
  const { statsByUser, checksByInternship } = await evaluateStudentAttendanceSummary(
    students.map((s) => s.userId),
    latestInternships,
    prefetchedAttendance
  );

  const formattedStudents = await Promise.all(
    students.map(async (s) => {
      const latest = s.user?.internships?.[0] ?? null;
      const stats = statsByUser.get(s.userId);
      const check = latest ? checksByInternship.get(latest.id) : undefined;
      const allDaysPresent = check?.allDaysPresent ?? false;
      const effectiveStatus = latest ? deriveInternshipStatus(latest, allDaysPresent) : "VPENDING";
      const files = await internshipFileUrls(latest);
      const canViewCert =
        Boolean(files.cert) &&
        Boolean(latest) &&
        (isCompletionDateReached(latest?.endDate) || effectiveStatus === "COMPELETED" || !latest?.endDate);

      return {
        id: s.userId,
        sid: s.sid,
        name: s.name,
        regno: s.regNo,
        university_roll_no: s.universityRollNo || null,
        domain: s.domain || null,
        email: s.user?.email || "",
        phone: s.phone || "",
        year: toRomanYear(s.year || "III Year"),
        department: s.department?.deptName ? formatDepartmentShort(s.department.deptName) : null,
        college: s.college?.collegeName || null,
        project: latest?.project?.name || null,
        internship_id: latest?.id || null,
        start_date: dateOnly(latest?.startDate),
        end_date: dateOnly(latest?.endDate),
        duration_days: latest
          ? calculateInternshipDays(latest.startDate, latest.endDate, latest.durationDays)
          : null,
        status: effectiveStatus,
        attendance_percentage: stats?.percentage ?? 100,
        all_days_present: allDaysPresent,
        offer_letter_url: files.offer,
        signed_offer_url: files.signedOffer,
        signed_offer_status: latest?.signedOfferStatus || (latest?.signedOfferUrl ? "PENDING" : null),
        signed_offer_rejection_reason: latest?.signedOfferRejectionReason || null,
        od_letter_url: files.od,
        project_document_url: files.projectDoc,
        comp_cert_url: canViewCert ? files.cert : null,
      };
    })
  );

  return {
    id: mentor.mid,
    mid: mentor.mid,
    userId: mentor.userId,
    name: mentor.name,
    email: mentor.email,
    phone: mentor.phone || "",
    allocated_count: students.length,
    students: formattedStudents,
  };
}
