import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle, readJson, str } from "@/lib/server/http";
import { isInternshipAttendanceEligible, syncInternshipStatusByStudentIds } from "@/lib/server/internships";
import { runInBackgroundEmail, sendAbsenceNotificationEmail } from "@/lib/server/email";

type AttendanceInput = Record<string, unknown>;

async function notifyAbsentStudents(entries: Array<{ studentId: string; dateLabel: string }>) {
  if (entries.length === 0) return;
  const studentIds = Array.from(new Set(entries.map((entry) => entry.studentId)));
  const users = await prisma.user.findMany({
    where: { id: { in: studentIds } },
    select: {
      id: true,
      email: true,
      student: { select: { name: true, regNo: true, idNo: true } },
      internships: {
        orderBy: { createdAt: "desc" },
        take: 1,
        include: { project: { select: { name: true } } },
      },
    },
  });
  const userMap = new Map(users.map((u) => [u.id, u]));

  await Promise.allSettled(
    entries.map(({ studentId, dateLabel }) => {
      const user = userMap.get(studentId);
      if (!user) return Promise.resolve();
      return sendAbsenceNotificationEmail({
        toEmail: user.email,
        studentName: user.student?.name || "Student",
        regNo: user.student?.regNo || user.student?.idNo || "N/A",
        date: dateLabel,
        projectName: user.internships[0]?.project?.name || null,
      });
    })
  );
}

// Upserts one attendance row per student per day.
export async function POST(request: Request) {
  return handle("Failed to save attendance", async () => {
    await requireUser(request, ["ADMIN", "MENTOR"]);
    const { attendance } = await readJson(request);
    if (!Array.isArray(attendance)) throw new HttpError(400, "Attendance array required");

    const parsedEntries = (attendance as AttendanceInput[]).map((item) => {
      const studentId = str(item.student_id) || str(item.studentId);
      const date = str(item.date);
      if (!studentId || !date) throw new HttpError(400, "Each attendance entry needs a student and a date");
      const day = new Date(date);
      const values = {
        status: Boolean(item.status ?? item.isPresent),
        isNightStay: Boolean(item.is_night_stay ?? item.isNightStay ?? false),
        isHalfDay: Boolean(item.is_half_day ?? item.isHalfDay ?? false),
      };
      return { studentId, day, dateLabel: day.toISOString().slice(0, 10), values };
    });

    const uniqueStudentIds = Array.from(new Set(parsedEntries.map((e) => e.studentId)));
    const uniqueDays = Array.from(new Map(parsedEntries.map((e) => [e.dateLabel, e.day])).values());

    // Enforce eligibility: completed internships and students past their endDate cannot get attendance.
    const latestInternships = uniqueStudentIds.length
      ? await prisma.internship.findMany({
          where: { stuId: { in: uniqueStudentIds } },
          orderBy: { createdAt: "desc" },
          select: { stuId: true, status: true, startDate: true, endDate: true, compCertUrl: true },
        })
      : [];
    const latestInternshipByStudent = new Map<string, (typeof latestInternships)[number]>();
    for (const row of latestInternships) {
      if (!latestInternshipByStudent.has(row.stuId)) {
        latestInternshipByStudent.set(row.stuId, row);
      }
    }
    for (const entry of parsedEntries) {
      const check = isInternshipAttendanceEligible(latestInternshipByStudent.get(entry.studentId), entry.dateLabel);
      if (!check.eligible) {
        throw new HttpError(400, check.reason);
      }
    }

    // Fetch existing attendance status in one query so repeated saves do not resend duplicate absent emails.
    const existingRows =
      uniqueStudentIds.length > 0 && uniqueDays.length > 0
        ? await prisma.attendance.findMany({
            where: { studentId: { in: uniqueStudentIds }, date: { in: uniqueDays } },
            select: { studentId: true, date: true, status: true },
          })
        : [];

    const prevStatusMap = new Map(
      existingRows.map((row) => [`${row.studentId}:${row.date.toISOString().slice(0, 10)}`, row.status])
    );

    const newlyAbsentMap = new Map<string, { studentId: string; dateLabel: string }>();
    const upserts = parsedEntries.map(({ studentId, day, dateLabel, values }) => {
      const key = `${studentId}:${dateLabel}`;
      if (!values.status && prevStatusMap.get(key) !== false) {
        newlyAbsentMap.set(key, { studentId, dateLabel });
      }
      return prisma.attendance.upsert({
        where: { studentId_date: { studentId, date: day } },
        update: values,
        create: { studentId, date: day, ...values, checkIn: new Date() },
      });
    });

    await Promise.all(upserts);
    void syncInternshipStatusByStudentIds(uniqueStudentIds).catch((err) => {
      console.warn("Async status sync after bulk attendance failed:", err);
    });

    const newlyAbsent = Array.from(newlyAbsentMap.values());
    if (newlyAbsent.length > 0) {
      runInBackgroundEmail(`Absence notifications (${newlyAbsent.length})`, async () => {
        await notifyAbsentStudents(newlyAbsent);
      });
    }

    return Response.json({ message: "Attendance saved successfully" });
  });
}
