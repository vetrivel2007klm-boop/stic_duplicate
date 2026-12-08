import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle } from "@/lib/server/http";
import { dateOnly, internshipState } from "@/lib/server/format";
import { deriveInternshipStatus, evaluateStudentAttendanceSummary, isCompletionDateReached } from "@/lib/server/internships";
import { internshipFileUrls } from "@/lib/server/storage";
import { appCache } from "@/lib/server/tokens/cache";
import { calculateInternshipDays, formatDepartmentShort, toRomanYear } from "@/lib/studentDisplay";

// GET /student/portal: the logged-in student's profile and latest internship.
export async function GET(request: Request) {
  return handle("Failed to fetch student profile", async () => {
    const user = await requireUser(request, undefined, { allowFirstLogin: true });

    const payload = await appCache.get(
      `portal:student:self:${user.id}`,
      60,
      async () => {
        const [dbUser, student, internship, attendanceRows] = await Promise.all([
          prisma.user.findUnique({ where: { id: user.id }, select: { isFirstLogin: true } }),
          prisma.student.findUnique({ where: { userId: user.id }, include: { department: true, college: true } }),
          prisma.internship.findFirst({
            where: { stuId: user.id },
            orderBy: { createdAt: "desc" },
            include: { project: true },
          }),
          prisma.attendance.findMany({
            where: { studentId: user.id },
            select: { studentId: true, date: true, status: true, isHalfDay: true },
          }),
        ]);
        if (!dbUser || !student) throw new HttpError(404, "Student record not found");

        const { statsByUser, checksByInternship } = await evaluateStudentAttendanceSummary(
          [user.id],
          internship ? [internship] : [],
          attendanceRows
        );
        const stats = statsByUser.get(user.id);
        const check = internship ? checksByInternship.get(internship.id) : undefined;
        const allDaysPresent = check?.allDaysPresent ?? false;
        const effectiveStatus = internship ? deriveInternshipStatus(internship, allDaysPresent) : null;
        const files = dbUser.isFirstLogin ? { offer: null, signedOffer: null, od: null, cert: null, projectDoc: null } : await internshipFileUrls(internship);

        return {
          id: student.userId,
          sid: student.sid,
          name: student.name,
          regno: student.regNo,
          idno: student.idNo || "",
          university_roll_no: student.universityRollNo || null,
          domain: student.domain || null,
          email: user.email || "",
          is_first_login: dbUser.isFirstLogin,
          phone: student.phone || null,
          year: toRomanYear(student.year || "III Year"),
          department: student.department?.deptName ? formatDepartmentShort(student.department.deptName) : null,
          college: student.college?.collegeName || null,
          internship_id: internship?.id || null,
          project_name: internship?.project?.name || null,
          start_date: dateOnly(internship?.startDate),
          end_date: dateOnly(internship?.endDate),
          duration_days: internship
            ? calculateInternshipDays(internship.startDate, internship.endDate, internship.durationDays)
            : null,
          state: internshipState(effectiveStatus),
          completed_at: effectiveStatus === "COMPELETED" ? dateOnly(internship?.endDate) : null,
          attendance_percentage: stats?.percentage ?? 100,
          all_days_present: allDaysPresent,
          od_letter_url: files.od,
          offer_letter_url: files.offer,
          signed_offer_url: files.signedOffer,
          signed_offer_status: internship?.signedOfferStatus || (internship?.signedOfferUrl ? "PENDING" : null),
          signed_offer_rejection_reason: internship?.signedOfferRejectionReason || null,
          project_document_url: files.projectDoc,
          comp_cert_url:
            files.cert && (isCompletionDateReached(internship?.endDate) || effectiveStatus === "COMPELETED" || !internship?.endDate)
              ? files.cert
              : null,
        };
      },
      ["portal:students", "portal:internships", "portal:attendance", "auth-state"]
    );

    return Response.json(payload);
  });
}
