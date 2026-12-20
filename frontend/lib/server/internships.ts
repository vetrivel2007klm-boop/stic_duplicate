import "server-only";
import type { InternshipStatus, Prisma } from "@prisma/client";
import { prisma } from "./db";
import { dateOnly } from "./format";
import { HttpError } from "./http";
import { generateCompletionCertificatePdf, generateOfferLetterPdf } from "./pdf";
import { STORAGE_DIRECTORIES, deleteFile, fileUrl, internshipFileUrls, uploadFile } from "./storage";
import { runInBackgroundEmail, sendCompletionCertificateEmail } from "./email";
import { calculateInternshipDays } from "@/lib/studentDisplay";

export const INTERNSHIP_LIST_INCLUDE = {
  project: true,
  user: { include: { student: true } },
} satisfies Prisma.InternshipInclude;

type InternshipWithStudent = Prisma.InternshipGetPayload<{ include: typeof INTERNSHIP_LIST_INCLUDE }>;

export interface AttendanceStats {
  present: number;
  absent: number;
  halfDays: number;
  total: number;
  percentage: number;
  allDaysPresent: boolean;
}

export function isInternshipAttendanceEligible(
  internship: {
    status: InternshipStatus;
    startDate: Date | null;
    endDate: Date | null;
    compCertUrl?: string | null;
  } | null | undefined,
  targetDateStr: string
): { eligible: true } | { eligible: false; reason: string } {
  if (!internship) {
    return { eligible: false, reason: "No active internship assigned" };
  }
  if (internship.status === "COMPELETED" || Boolean(internship.compCertUrl)) {
    return { eligible: false, reason: "Internship is already completed" };
  }
  const endStr = dateOnly(internship.endDate);
  if (endStr && targetDateStr > endStr) {
    return { eligible: false, reason: "Internship end date has passed" };
  }
  const startStr = dateOnly(internship.startDate);
  if (startStr && targetDateStr < startStr) {
    return { eligible: false, reason: "Internship has not started on this date" };
  }
  return { eligible: true };
}

export async function attendanceStatsMap(userIds: string[]): Promise<Map<string, AttendanceStats>> {
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  const groups = uniqueIds.length
    ? await prisma.attendance.groupBy({
        by: ["studentId", "status", "isHalfDay"],
        where: { studentId: { in: uniqueIds } },
        _count: { _all: true },
      })
    : [];

  const totals = new Map<string, { present: number; absent: number; halfDays: number; total: number }>();
  for (const group of groups) {
    const entry = totals.get(group.studentId) ?? { present: 0, absent: 0, halfDays: 0, total: 0 };
    const count = group._count._all;
    entry.total += count;
    if (group.status) {
      if (group.isHalfDay) {
        entry.halfDays += count;
        entry.present += count * 0.5;
      } else {
        entry.present += count;
      }
    } else {
      entry.absent += count;
    }
    totals.set(group.studentId, entry);
  }

  const result = new Map<string, AttendanceStats>();
  for (const userId of uniqueIds) {
    const entry = totals.get(userId);
    const present = Math.round((entry?.present ?? 0) * 10) / 10;
    const absent = entry?.absent ?? 0;
    const halfDays = entry?.halfDays ?? 0;
    const total = entry?.total ?? 0;
    result.set(userId, {
      present,
      absent,
      halfDays,
      total,
      percentage: total > 0 ? Math.round((present / total) * 1000) / 10 : 100,
      allDaysPresent: total > 0 && absent === 0,
    });
  }
  return result;
}

export interface InternshipAttendanceCheck {
  requiredDays: number;
  presentDaysInRange: number;
  absentDaysInRange: number;
  totalRecorded: number;
  absentTotal: number;
  percentage: number;
  allDaysPresent: boolean;
}

/**
 * Computes per-user attendance stats AND per-internship attendance eligibility
 * in a single PostgreSQL query.
 */
export async function evaluateStudentAttendanceSummary(
  userIds: string[],
  internships: Array<{
    id: string;
    stuId: string;
    startDate: Date | null;
    endDate: Date | null;
    durationDays?: number | null;
  }>,
  prefetchedRows?: Array<{ studentId: string; date: Date; status: boolean; isHalfDay?: boolean }>
): Promise<{
  statsByUser: Map<string, AttendanceStats>;
  checksByInternship: Map<string, InternshipAttendanceCheck>;
}> {
  const uniqueUserIds = Array.from(
    new Set([...userIds, ...internships.map((i) => i.stuId)].filter(Boolean))
  );
  const rows =
    prefetchedRows !== undefined
      ? prefetchedRows
      : uniqueUserIds.length
        ? await prisma.attendance.findMany({
            where: { studentId: { in: uniqueUserIds } },
            select: { studentId: true, date: true, status: true, isHalfDay: true },
          })
        : [];

  const rowsByUser = new Map<string, typeof rows>();
  const statsByUser = new Map<string, AttendanceStats>();

  for (const row of rows) {
    const list = rowsByUser.get(row.studentId) ?? [];
    list.push(row);
    rowsByUser.set(row.studentId, list);
  }

  for (const userId of uniqueUserIds) {
    const studentRows = rowsByUser.get(userId) ?? [];
    let present = 0;
    let absent = 0;
    let halfDays = 0;
    for (const row of studentRows) {
      if (row.status) {
        if (row.isHalfDay) {
          halfDays++;
          present += 0.5;
        } else {
          present += 1;
        }
      } else {
        absent++;
      }
    }
    const total = studentRows.length;
    const roundedPresent = Math.round(present * 10) / 10;
    statsByUser.set(userId, {
      present: roundedPresent,
      absent,
      halfDays,
      total,
      percentage: total > 0 ? Math.round((roundedPresent / total) * 1000) / 10 : 100,
      allDaysPresent: total > 0 && absent === 0,
    });
  }

  const checksByInternship = new Map<string, InternshipAttendanceCheck>();
  for (const internship of internships) {
    const studentRows = rowsByUser.get(internship.stuId) ?? [];
    const userStats = statsByUser.get(internship.stuId);
    const requiredDays = calculateInternshipDays(
      internship.startDate,
      internship.endDate,
      internship.durationDays
    );
    const startStr = dateOnly(internship.startDate);
    const endStr = dateOnly(internship.endDate);

    let absentDaysInRange = 0;
    // Track effective full-day equivalents per date (2 half-days = 1 full day).
    const presentWeightByDate = new Map<string, number>();

    for (const row of studentRows) {
      const dStr = dateOnly(row.date);
      if (startStr && endStr && dStr && dStr >= startStr && dStr <= endStr) {
        if (row.status) {
          presentWeightByDate.set(dStr, row.isHalfDay ? 0.5 : 1);
        } else {
          absentDaysInRange++;
        }
      }
    }

    const totalRecorded = userStats?.total ?? 0;
    const absentTotal = userStats?.absent ?? 0;
    let presentDaysInRange = 0;
    for (const weight of presentWeightByDate.values()) {
      presentDaysInRange += weight;
    }
    presentDaysInRange = Math.round(presentDaysInRange * 10) / 10;
    const percentage = userStats?.percentage ?? 100;
    const allDaysPresent =
      Boolean(startStr && endStr) &&
      totalRecorded > 0 &&
      absentTotal === 0 &&
      absentDaysInRange === 0 &&
      presentDaysInRange >= requiredDays;

    checksByInternship.set(internship.id, {
      requiredDays,
      presentDaysInRange,
      absentDaysInRange,
      totalRecorded,
      absentTotal,
      percentage,
      allDaysPresent,
    });
  }

  return { statsByUser, checksByInternship };
}

/**
 * Evaluates attendance per internship, requiring zero absences and attendance
 * on at least `requiredDays` within [startDate, endDate].
 */
export async function evaluateInternshipsAttendance(
  internships: Array<{
    id: string;
    stuId: string;
    startDate: Date | null;
    endDate: Date | null;
    durationDays?: number | null;
  }>
): Promise<Map<string, InternshipAttendanceCheck>> {
  const { checksByInternship } = await evaluateStudentAttendanceSummary([], internships);
  return checksByInternship;
}

export function isCompletionDateReached(endDate: Date | null | undefined): boolean {
  if (!endDate) return false;
  const endStr = dateOnly(endDate);
  if (!endStr) return false;
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return todayStr >= endStr;
}

export function deriveInternshipStatus(
  internship: {
    status: InternshipStatus;
    signedOfferUrl: string | null;
    signedOfferStatus?: string | null;
    projectDocUrl: string | null;
    endDate: Date | null;
    compCertUrl?: string | null;
  },
  _allDaysPresent?: boolean
): InternshipStatus {
  if (internship.status === "COMPELETED" || Boolean(internship.compCertUrl)) {
    return "COMPELETED";
  }
  if (Boolean(internship.signedOfferUrl) && internship.signedOfferStatus === "VERIFIED") {
    return "ONGOING";
  }
  return "VPENDING";
}

/**
 * Persists the derived status (VPENDING / ONGOING / COMPELETED) for the latest internship
 * of each provided student user id so Prisma Studio and API queries stay aligned.
 * Completion certificates are only generated upon explicit admin approval.
 */
export async function syncInternshipStatusByStudentIds(studentUserIds: string[]): Promise<void> {
  const uniqueIds = Array.from(new Set(studentUserIds.filter(Boolean)));
  if (uniqueIds.length === 0) return;

  const internships = await prisma.internship.findMany({
    where: { stuId: { in: uniqueIds } },
    orderBy: { createdAt: "desc" },
  });

  const latestInternships: typeof internships = [];
  const seenUsers = new Set<string>();
  for (const internship of internships) {
    if (seenUsers.has(internship.stuId)) continue;
    seenUsers.add(internship.stuId);
    latestInternships.push(internship);
  }

  const checksByInternship = await evaluateInternshipsAttendance(latestInternships);
  const updates: Promise<unknown>[] = [];

  for (const internship of latestInternships) {
    const allDaysPresent = checksByInternship.get(internship.id)?.allDaysPresent ?? false;
    const nextStatus = deriveInternshipStatus(internship, allDaysPresent);
    if (nextStatus !== internship.status) {
      updates.push(prisma.internship.update({ where: { id: internship.id }, data: { status: nextStatus } }));
    }
  }

  if (updates.length > 0) {
    await Promise.all(updates);
  }
}

/**
 * Completion certificate is available when the student has 100% present attendance
 * for all required days within [startDate, endDate] and the end date is reached,
 * with explicit admin approval.
 */
export function assertCompletionCertificateReady(
  internship: {
    status: InternshipStatus;
    signedOfferUrl: string | null;
    projectDocUrl: string | null;
    startDate: Date | null;
    endDate: Date | null;
  },
  attendanceCheck: InternshipAttendanceCheck | boolean
) {
  const startStr = dateOnly(internship.startDate);
  const endStr = dateOnly(internship.endDate);
  if (!startStr || !endStr) {
    throw new HttpError(400, "Internship start and end dates must be set before generating a completion certificate.");
  }

  if (typeof attendanceCheck === "boolean") {
    if (!attendanceCheck) {
      throw new HttpError(400, "Student must have 100% present attendance on all required days to generate a completion certificate.");
    }
  } else {
    if (attendanceCheck.absentTotal > 0 || attendanceCheck.absentDaysInRange > 0) {
      throw new HttpError(400, "Student must have 100% attendance (0 absences) to generate a completion certificate.");
    }
    if (attendanceCheck.presentDaysInRange < attendanceCheck.requiredDays) {
      throw new HttpError(
        400,
        `Student must be present for all ${attendanceCheck.requiredDays} days within ${startStr} to ${endStr} (${attendanceCheck.presentDaysInRange}/${attendanceCheck.requiredDays} days recorded).`
      );
    }
  }

  if (!isCompletionDateReached(internship.endDate)) {
    throw new HttpError(
      400,
      `Completion certificate can only be generated on or after the completion date (${endStr}).`
    );
  }
}

/** The row shape used by the internships admin screen. */
export async function formatInternship(
  internship: InternshipWithStudent,
  check?: InternshipAttendanceCheck
) {
  const resolvedCheck = check ?? (await evaluateInternshipsAttendance([internship])).get(internship.id);
  const allDaysPresent = resolvedCheck?.allDaysPresent ?? false;
  const effectiveStatus = deriveInternshipStatus(internship, allDaysPresent);
  const files = await internshipFileUrls(internship);
  const canViewCert =
    Boolean(files.cert) && (isCompletionDateReached(internship.endDate) || effectiveStatus === "COMPELETED" || !internship.endDate);
  return {
    id: internship.id,
    stu_id: internship.stuId,
    student_name: internship.user.student?.name || "Unknown",
    regno: internship.user.student?.regNo || "N/A",
    university_roll_no: internship.user.student?.universityRollNo || null,
    domain: internship.user.student?.domain || null,
    project_id: internship.projectId,
    project_name: internship.project?.name || "N/A",
    stipend: internship.stipend,
    start_date: dateOnly(internship.startDate),
    end_date: dateOnly(internship.endDate),
    duration_days: resolvedCheck?.requiredDays ?? internship.durationDays ?? null,
    required_days: resolvedCheck?.requiredDays ?? null,
    present_days_in_range: resolvedCheck?.presentDaysInRange ?? 0,
    status: effectiveStatus,
    attendance_percentage: resolvedCheck?.percentage ?? 100,
    all_days_present: allDaysPresent,
    ofr_ltr_url: files.offer,
    offer_letter_url: files.offer,
    signed_offer_url: files.signedOffer,
    signed_offer_status: internship.signedOfferStatus || (internship.signedOfferUrl ? "PENDING" : null),
    signed_offer_rejection_reason: internship.signedOfferRejectionReason || null,
    od_ltr_url: files.od,
    comp_cert_url: canViewCert ? files.cert : null,
    project_document_url: files.projectDoc,
    created_at: internship.createdAt.toISOString(),
  };
}

function studentFileSlug(student: { idNo?: string | null; regNo?: string | null } | null | undefined, fallbackId: string): string {
  const raw = (student?.regNo || student?.idNo || fallbackId).trim();
  return raw.replace(/[^a-zA-Z0-9._-]/g, "_");
}

/**
 * Generates (or uses the uploaded) official offer letter PDF, stores a single copy per student
 * in object storage (overwriting in place on updates), and saves the single key on the DB record.
 */
export async function generateAndSaveOfferLetter(
  internshipId: string,
  uploadedBuffer?: Uint8Array,
  options?: { force?: boolean }
): Promise<{
  key: string;
  url: string | null;
  pdf: Uint8Array;
  projectName: string;
  startDate: string | null;
  endDate: string | null;
}> {
  const internship = await prisma.internship.findUnique({
    where: { id: internshipId },
    include: {
      project: true,
      user: {
        include: {
          student: {
            include: {
              department: true,
              college: true,
            },
          },
        },
      },
    },
  });
  if (!internship) throw new HttpError(404, "Internship not found");

  const student = internship.user.student;
  const projectName = internship.project?.name || "STIC Incubation";
  const startDate = dateOnly(internship.startDate);
  const endDate = dateOnly(internship.endDate);

  // Enforce at most one stored offer letter per student unless replacing with an uploaded/updated copy.
  const existingOffer =
    internship.ofrLtrUrl ||
    (
      await prisma.internship.findFirst({
        where: { stuId: internship.stuId, ofrLtrUrl: { not: null } },
        orderBy: { createdAt: "desc" },
        select: { ofrLtrUrl: true },
      })
    )?.ofrLtrUrl ||
    null;

  if (existingOffer && !uploadedBuffer && !options?.force) {
    if (!internship.ofrLtrUrl) {
      await prisma.internship.update({ where: { id: internshipId }, data: { ofrLtrUrl: existingOffer } });
    }
    return {
      key: existingOffer,
      url: await fileUrl(existingOffer),
      pdf: new Uint8Array(),
      projectName,
      startDate,
      endDate,
    };
  }

  const pdf =
    uploadedBuffer ??
    (await generateOfferLetterPdf({
      studentName: student?.name || "Student",
      regNo: student?.regNo || student?.idNo || "N/A",
      universityRollNo: student?.universityRollNo || undefined,
      domain: student?.domain || undefined,
      year: student?.year || "III Year",
      department: student?.department?.deptName || "Engineering",
      college: student?.college?.collegeName || "Sri Sairam Engineering College",
      projectName,
      startDate: startDate || "N/A",
      endDate: endDate || "N/A",
      durationDays: internship.durationDays ?? null,
      stipend: internship.stipend,
    }));

  // Deterministic filename per student overwrites in place so only 1 copy exists in storage.
  const filename = `offer_${studentFileSlug(student, internship.stuId)}.pdf`;
  const key = await uploadFile(STORAGE_DIRECTORIES.OFFER_LETTERS, filename, pdf, "application/pdf");

  await prisma.$transaction([
    prisma.internship.updateMany({
      where: { stuId: internship.stuId, id: { not: internshipId }, ofrLtrUrl: { not: null } },
      data: { ofrLtrUrl: null },
    }),
    prisma.internship.update({ where: { id: internshipId }, data: { ofrLtrUrl: key } }),
  ]);

  if (existingOffer && existingOffer !== key) {
    void deleteFile(existingOffer);
  }

  return { key, url: await fileUrl(key), pdf, projectName, startDate, endDate };
}

/**
 * Generates (or uses the uploaded) completion certificate PDF, stores a single copy per student
 * in storage, saves `compCertUrl`, and sets the internship status to COMPELETED.
 */
export async function generateAndSaveCompletionCertificate(
  internshipId: string,
  uploadedBuffer?: Uint8Array,
  uploadMeta?: { filename?: string; contentType?: string }
): Promise<{ key: string; url: string | null }> {
  const internship = await prisma.internship.findUnique({
    where: { id: internshipId },
    include: {
      project: true,
      user: {
        include: {
          student: {
            include: {
              department: true,
              college: true,
            },
          },
        },
      },
    },
  });
  if (!internship) throw new HttpError(404, "Internship not found");

  // Enforce at most one stored completion letter per student unless explicitly replaced by an upload.
  const existingCert =
    internship.compCertUrl ||
    (
      await prisma.internship.findFirst({
        where: { stuId: internship.stuId, compCertUrl: { not: null } },
        orderBy: { createdAt: "desc" },
        select: { compCertUrl: true },
      })
    )?.compCertUrl ||
    null;

  if (existingCert && !uploadedBuffer) {
    if (!internship.compCertUrl || internship.status !== "COMPELETED") {
      await prisma.internship.update({
        where: { id: internshipId },
        data: { compCertUrl: existingCert, status: "COMPELETED" },
      });
    }
    return { key: existingCert, url: await fileUrl(existingCert) };
  }

  const student = internship.user.student;
  const pdf =
    uploadedBuffer ??
    (await generateCompletionCertificatePdf({
      studentName: student?.name || "Student",
      studentId: student?.idNo || internshipId,
      department: student?.department?.deptName || "Student",
      college: student?.college?.collegeName || "Sri Sairam Engineering College, Chennai",
      projectName: internship.project?.name || student?.domain || "STIC Internship",
      startDate: internship.startDate,
      endDate: internship.endDate,
    }));

  const contentType = uploadMeta?.contentType || "application/pdf";
  let ext = ".pdf";
  if (contentType === "image/png") ext = ".png";
  else if (contentType === "image/webp") ext = ".webp";
  else if (contentType.startsWith("image/")) ext = ".jpg";
  else if (uploadMeta?.filename) {
    const dot = uploadMeta.filename.lastIndexOf(".");
    if (dot >= 0) {
      const candidateExt = uploadMeta.filename.slice(dot).toLowerCase();
      if ([".pdf", ".png", ".jpg", ".jpeg", ".webp"].includes(candidateExt)) ext = candidateExt;
    }
  }

  // Deterministic filename per student overwrites in place so only 1 copy exists in storage.
  const filename = `completion_certificate_${studentFileSlug(student, internship.stuId)}${ext}`;
  const key = await uploadFile(STORAGE_DIRECTORIES.COMPLETION_CERTS, filename, pdf, contentType);

  await prisma.$transaction([
    prisma.internship.updateMany({
      where: { stuId: internship.stuId, id: { not: internshipId }, compCertUrl: { not: null } },
      data: { compCertUrl: null },
    }),
    prisma.internship.update({
      where: { id: internshipId },
      data: { compCertUrl: key, status: "COMPELETED" },
    }),
  ]);

  if (existingCert && existingCert !== key) {
    void deleteFile(existingCert);
  }

  // Notify student with the Completion Certificate PDF attached while keeping save instant.
  runInBackgroundEmail(`Completion certificate email (${student?.regNo || internship.stuId})`, () =>
    sendCompletionCertificateEmail({
      toEmail: internship.user.email,
      studentName: student?.name || "Student",
      regNo: student?.regNo || student?.idNo || "N/A",
      projectName: internship.project?.name || student?.domain || "STIC Internship",
      startDate: dateOnly(internship.startDate),
      endDate: dateOnly(internship.endDate),
      certificatePdf: pdf,
      certificateFilename: filename,
    })
  );

  return { key, url: await fileUrl(key) };
}

/** Accepts either the DB enum (`status`) or the frontend's state strings (`state`). */
export function statusFromInput(status: unknown, state: unknown): InternshipStatus | undefined {
  if (status === "VPENDING" || status === "ONGOING" || status === "COMPELETED") return status;
  if (state === "assigned") return "ONGOING";
  if (state === "Nil") return "COMPELETED";
  if (state === "pending") return "VPENDING";
  return undefined;
}
