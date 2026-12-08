import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle, optionalInt, presentId, readJson, str } from "@/lib/server/http";
import { assertMentorAssigned, studentIdFilter } from "@/lib/server/access";
import { STUDENT_FORMAT_INCLUDE, dateOnly, formatStudent } from "@/lib/server/format";
import { generateAndSaveOfferLetter } from "@/lib/server/internships";
import { throwStudentUniqueError } from "@/lib/server/students";
import { addInternshipWorkingDaysDate, calculateInternshipDays, toRomanYear } from "@/lib/studentDisplay";
import { validateEmail, validateName, validatePhone, validateRegNo, validateStudentIdForCollege, validateUniversityRollNo } from "@/lib/validation";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  return handle("Failed to fetch student", async () => {
    const user = await requireUser(request, ["ADMIN", "MENTOR"]);
    const { id } = await params;

    const student = await prisma.student.findFirst({ where: studentIdFilter(id), include: STUDENT_FORMAT_INCLUDE });
    if (!student) throw new HttpError(404, "Student not found");
    await assertMentorAssigned(user, student, "Mentors can only view students assigned to them");

    return Response.json(await formatStudent(student));
  });
}

export async function PUT(request: Request, { params }: Params) {
  return handle("Failed to update student", async () => {
    await requireUser(request, ["ADMIN"]);
    const { id } = await params;
    const body = await readJson(request);

    const student = await prisma.student.findFirst({
      where: studentIdFilter(id),
      include: STUDENT_FORMAT_INCLUDE,
    });
    if (!student) throw new HttpError(404, "Student not found");

    let nextName = student.name;
    if (body.name !== undefined) {
      const nameCheck = validateName(str(body.name), "Student name");
      if (!nameCheck.valid) throw new HttpError(400, nameCheck.error);
      nextName = nameCheck.value;
    }

    const regno = str(body.regno)?.trim();
    const idno = str(body.idno)?.trim();
    let nextRegNo = student.regNo;
    if (regno !== undefined || idno !== undefined) {
      const regCheck = validateRegNo(regno ?? idno, "Student ID");
      if (!regCheck.valid) throw new HttpError(400, regCheck.error);
      nextRegNo = regCheck.value;
    }
    const nextIdNo = idno ?? student.idNo;

    let universityRollNo: string | null | undefined = undefined;
    if (body.university_roll_no !== undefined || body.universityRollNo !== undefined) {
      const rollCheck = validateUniversityRollNo(str(body.university_roll_no) ?? str(body.universityRollNo), {
        required: false,
      });
      if (!rollCheck.valid) throw new HttpError(400, rollCheck.error);
      universityRollNo = rollCheck.value;
    }
    const nextUniRoll = universityRollNo !== undefined ? universityRollNo : student.universityRollNo;

    let nextPhone = student.phone;
    if (body.phone !== undefined) {
      const phoneCheck = validatePhone(str(body.phone), { required: false });
      if (!phoneCheck.valid) throw new HttpError(400, phoneCheck.error);
      nextPhone = phoneCheck.value;
    }

    const domain =
      body.domain !== undefined ? (str(body.domain) ?? "").trim() || null : undefined;
    const nextDomain = domain !== undefined ? domain : student.domain;
    const rawYear = str(body.year)?.trim();
    const year = rawYear !== undefined ? (rawYear ? toRomanYear(rawYear) : student.year) : undefined;
    const nextYear = year !== undefined ? year : student.year;
    const passoutYear = optionalInt(body.passoutyear ?? body.passout_year);
    const requestedDays = optionalInt(body.duration_days ?? body.number_of_days ?? body.durationDays);
    const nextDeptId = presentId(body.deptid) ?? student.deptId;
    const nextClgId = presentId(body.collegename) ?? student.clgId;
    const resolvedCollegeName =
      nextClgId && nextClgId !== student.clgId
        ? (await prisma.college.findUnique({ where: { id: nextClgId }, select: { collegeName: true } }))?.collegeName
        : student.college?.collegeName;
    const collegeIdCheck = validateStudentIdForCollege(nextRegNo, resolvedCollegeName);
    if (!collegeIdCheck.valid) throw new HttpError(400, collegeIdCheck.error);

    const mentorIdProvided = body.mentor_id !== undefined || body.mentorId !== undefined;
    const mentorIdValue = mentorIdProvided ? (presentId(body.mentor_id) || presentId(body.mentorId) || null) : undefined;

    let email: string | undefined = undefined;
    if (body.email !== undefined) {
      const emailCheck = validateEmail(str(body.email));
      if (!emailCheck.valid) throw new HttpError(400, emailCheck.error);
      email = emailCheck.value;
    }
    const emailChanged = Boolean(email && email !== student.user.email);

    const projectId = presentId(body.project_id);
    const startDate = str(body.start_date);
    const endDate = str(body.end_date);
    const existing = student.user.internships[0] ?? null;

    const nextStart = startDate ? new Date(startDate) : existing?.startDate ?? new Date();
    const daysFallback = requestedDays && requestedDays > 0 ? requestedDays : 15;
    const nextEnd = endDate
      ? new Date(endDate)
      : existing
        ? existing.endDate
        : addInternshipWorkingDaysDate(nextStart, daysFallback);
    const nextDurationDays = existing
      ? requestedDays !== undefined
        ? requestedDays
        : startDate || endDate
          ? calculateInternshipDays(nextStart, nextEnd)
          : existing.durationDays
      : calculateInternshipDays(nextStart, nextEnd, requestedDays);

    const nextProjectId = existing ? projectId ?? existing.projectId : projectId ?? null;
    const nextStipend = existing
      ? body.stipend !== undefined
        ? Boolean(body.stipend)
        : existing.stipend
      : Boolean(body.stipend);

    const hasInternshipInputs = Boolean(
      projectId ||
        startDate ||
        endDate ||
        requestedDays !== undefined ||
        body.stipend !== undefined
    );

    const internshipFieldsChanged = Boolean(
      existing &&
        (nextProjectId !== existing.projectId ||
          nextStipend !== existing.stipend ||
          dateOnly(nextStart) !== dateOnly(existing.startDate) ||
          dateOnly(nextEnd) !== dateOnly(existing.endDate) ||
          nextDurationDays !== existing.durationDays)
    );

    const offerFieldsChanged =
      !existing?.ofrLtrUrl ||
      internshipFieldsChanged ||
      nextName !== student.name ||
      nextRegNo !== student.regNo ||
      nextIdNo !== student.idNo ||
      nextUniRoll !== student.universityRollNo ||
      nextDomain !== student.domain ||
      nextYear !== student.year ||
      nextDeptId !== student.deptId ||
      nextClgId !== student.clgId;

    const studentUpdatePromise = prisma.student.update({
      where: { sid: student.sid },
      data: {
        name: nextName,
        regNo: nextRegNo,
        idNo: nextIdNo,
        ...(universityRollNo !== undefined ? { universityRollNo } : {}),
        ...(domain !== undefined ? { domain } : {}),
        year: nextYear,
        passoutYear: passoutYear === undefined ? student.passoutYear : passoutYear,
        phone: nextPhone,
        deptId: nextDeptId,
        clgId: nextClgId,
        ...(mentorIdProvided ? { mentorId: mentorIdValue } : {}),
        status: body.status === "ACTIVE" || body.status === "INACTIVE" ? body.status : student.status,
      },
      include: STUDENT_FORMAT_INCLUDE,
    });

    const userUpdatePromise = emailChanged
      ? prisma.user.update({ where: { id: student.userId }, data: { email } })
      : Promise.resolve(null);

    let internshipTargetId: string | null = existing?.id ?? null;
    const internshipWritePromise = existing
      ? internshipFieldsChanged
        ? prisma.internship.update({
            where: { id: existing.id },
            data: {
              projectId: nextProjectId,
              stipend: nextStipend,
              startDate: nextStart,
              endDate: nextEnd,
              durationDays: nextDurationDays,
            },
            include: { project: true },
          })
        : Promise.resolve(null)
      : hasInternshipInputs ||
          universityRollNo !== undefined ||
          domain !== undefined ||
          year !== undefined
        ? prisma.internship
            .create({
              data: {
                stuId: student.userId,
                projectId: nextProjectId,
                stipend: nextStipend,
                startDate: nextStart,
                endDate: nextEnd,
                durationDays: nextDurationDays,
                status: "VPENDING",
              },
              include: { project: true },
            })
            .then((created) => {
              internshipTargetId = created.id;
              return created;
            })
        : Promise.resolve(null);

    const attendanceRowsPromise = prisma.attendance.findMany({
      where: { studentId: student.userId },
      select: { studentId: true, date: true, status: true, isHalfDay: true },
    });

    let updatedStudentAfterWrite;
    let writtenInternship;
    let prefetchedAttendance;
    try {
      [updatedStudentAfterWrite, , writtenInternship, prefetchedAttendance] = await Promise.all([
        studentUpdatePromise,
        userUpdatePromise,
        internshipWritePromise,
        attendanceRowsPromise,
      ]);
    } catch (error) {
      throwStudentUniqueError(error);
    }

    // Merge updated email and internship directly in memory to avoid a 3rd DB round-trip.
    if (emailChanged && email) {
      updatedStudentAfterWrite.user.email = email;
    }
    if (writtenInternship) {
      updatedStudentAfterWrite.user.internships = [writtenInternship];
    }

    let shouldRefetch = false;
    if (internshipTargetId && offerFieldsChanged) {
      if (existing?.ofrLtrUrl) {
        // Non-blocking regeneration keeps student saves fast when an offer letter already exists.
        void generateAndSaveOfferLetter(internshipTargetId, undefined, { force: true }).catch((err) => {
          console.warn("Could not regenerate offer letter on student update:", err);
        });
      } else {
        try {
          await generateAndSaveOfferLetter(internshipTargetId);
          shouldRefetch = true;
        } catch (err) {
          console.warn("Could not regenerate offer letter on student update:", err);
        }
      }
    }

    const updated = shouldRefetch
      ? await prisma.student.findUniqueOrThrow({
          where: { sid: student.sid },
          include: STUDENT_FORMAT_INCLUDE,
        })
      : updatedStudentAfterWrite;
    return Response.json(await formatStudent(updated, { prefetchedAttendance }));
  });
}
