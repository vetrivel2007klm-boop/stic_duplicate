import "server-only";
import type { Attendance, InternshipStatus, Prisma } from "@prisma/client";
import { deriveInternshipStatus, evaluateStudentAttendanceSummary, isCompletionDateReached } from "./internships";
import { internshipFileUrls } from "./storage";
import { calculateInternshipDays, formatDepartmentShort, toRomanYear } from "@/lib/studentDisplay";

export type InternshipState = "pending" | "assigned" | "studying" | "Nil";

export function dateOnly(value: Date | null | undefined): string | null {
  return value ? value.toISOString().split("T")[0] : null;
}

/** Maps the DB enum to the state strings the frontend has always used. */
export function internshipState(status: InternshipStatus | null | undefined): InternshipState {
  if (status === "VPENDING") return "pending";
  if (status === "ONGOING") return "assigned";
  return "Nil";
}

export function formatAttendance(record: Attendance) {
  return {
    id: record.id,
    student_id: record.studentId,
    date: dateOnly(record.date),
    status: record.status,
    check_in: record.checkIn ? record.checkIn.toISOString() : null,
    check_out: record.checkOut ? record.checkOut.toISOString() : null,
    is_night_stay: record.isNightStay,
    is_half_day: record.isHalfDay,
  };
}

/** Everything formatStudents needs, loaded in one query (latest internship only). */
export const STUDENT_FORMAT_INCLUDE = {
  department: true,
  college: true,
  mentor: true,
  user: {
    include: {
      internships: { orderBy: { createdAt: "desc" }, take: 1, include: { project: true } },
    },
  },
} satisfies Prisma.StudentInclude;

export type StudentForFormat = Prisma.StudentGetPayload<{ include: typeof STUDENT_FORMAT_INCLUDE }>;

/** The student + current internship shape used across the admin and mentor screens. */
export async function formatStudents(
  students: StudentForFormat[],
  options?: {
    skipAttendanceQuery?: boolean;
    prefetchedAttendance?: Array<{ studentId: string; date: Date; status: boolean; isHalfDay?: boolean }>;
  }
) {
  const latestInternships = students
    .map((s) => s.user.internships[0])
    .filter((i): i is NonNullable<typeof i> => Boolean(i));
  const { statsByUser: statsMap, checksByInternship } = options?.skipAttendanceQuery
    ? { statsByUser: new Map(), checksByInternship: new Map() }
    : await evaluateStudentAttendanceSummary(
        students.map((student) => student.userId),
        latestInternships,
        options?.prefetchedAttendance
      );

  return Promise.all(
    students.map(async (student) => {
      const internship = student.user.internships[0] ?? null;
      const stats = statsMap.get(student.userId);
      const check = internship ? checksByInternship.get(internship.id) : undefined;
      const allDaysPresent = check?.allDaysPresent ?? false;
      const effectiveStatus = internship ? deriveInternshipStatus(internship, allDaysPresent) : null;
      const files = await internshipFileUrls(internship);
      const canViewCert =
        Boolean(files.cert) &&
        Boolean(internship) &&
        (isCompletionDateReached(internship?.endDate) || effectiveStatus === "COMPELETED" || !internship?.endDate);

      return {
        id: student.userId, // user.id is the primary identifier the frontend uses
        sid: student.sid,
        name: student.name,
        regno: student.regNo,
        idno: student.idNo || "",
        university_roll_no: student.universityRollNo || null,
        domain: student.domain || null,
        year: toRomanYear(student.year || "III Year"),
        passout_year: student.passoutYear ?? null,
        email: student.user.email || "",
        phone: student.phone || "",
        department: student.department?.deptName ? formatDepartmentShort(student.department.deptName) : null,
        deptid: student.deptId || null,
        college: student.college?.collegeName || null,
        collegename: student.clgId || null,
        mentor_id: student.mentorId || null,
        mentor_name: student.mentor?.name || null,
        status: student.status || "ACTIVE",
        internship_id: internship?.id || null,
        intern_name: internship?.project?.name || null,
        project_id: internship?.projectId || null,
        stipend: internship?.stipend ?? false,
        internship_status: effectiveStatus === "ONGOING",
        start_date: dateOnly(internship?.startDate),
        end_date: dateOnly(internship?.endDate),
        duration_days: internship
          ? calculateInternshipDays(internship.startDate, internship.endDate, internship.durationDays)
          : null,
        attendance_percentage: stats?.percentage ?? 100,
        all_days_present: allDaysPresent,
        state: internshipState(effectiveStatus),
        completed_at: effectiveStatus === "COMPELETED" ? dateOnly(internship?.endDate) : null,
        offer_letter_url: files.offer,
        signed_offer_url: files.signedOffer,
        signed_offer_status: internship?.signedOfferStatus || (internship?.signedOfferUrl ? "PENDING" : null),
        signed_offer_rejection_reason: internship?.signedOfferRejectionReason || null,
        od_letter_url: files.od,
        comp_cert_url: canViewCert ? files.cert : null,
        project_document_url: files.projectDoc,
      };
    })
  );
}

export async function formatStudent(
  student: StudentForFormat,
  options?: {
    skipAttendanceQuery?: boolean;
    prefetchedAttendance?: Array<{ studentId: string; date: Date; status: boolean; isHalfDay?: boolean }>;
  }
) {
  const [formatted] = await formatStudents([student], options);
  return formatted;
}
