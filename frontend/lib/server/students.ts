import "server-only";
import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { isUuid } from "./access";
import { requireUser } from "./auth";
import { HttpError, handle, optionalInt, presentId, readJson, str } from "./http";
import { generateAndSaveOfferLetter } from "./internships";
import { runInBackgroundEmail, sendStudentWelcomeEmail } from "./email";
import { STUDENT_FORMAT_INCLUDE, dateOnly, formatStudent } from "./format";
import { appCache } from "./tokens/cache";
import { addInternshipWorkingDaysDate, calculateInternshipDays, formatDepartmentShort, toRomanYear } from "@/lib/studentDisplay";
import { validateEmail, validateName, validatePhone, validateRegNo, validateStudentIdForCollege, validateUniversityRollNo } from "@/lib/validation";

/** Maps Prisma P2002 unique-constraint violations to a clear 400 error per field. */
export function throwStudentUniqueError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    const rawTarget = error.meta?.target;
    const targets = Array.isArray(rawTarget)
      ? rawTarget.map(String)
      : typeof rawTarget === "string"
        ? [rawTarget]
        : [];
    const joined = targets.join(",").toLowerCase();
    if (joined.includes("university_roll_no") || joined.includes("universityrollno")) {
      throw new HttpError(400, "A student with this University Register Number already exists.");
    }
    if (joined.includes("phone")) {
      throw new HttpError(400, "A student with this Phone number already exists.");
    }
    if (joined.includes("reg_no") || joined.includes("regno") || joined.includes("id_no") || joined.includes("idno")) {
      throw new HttpError(400, "A student with this Student ID already exists.");
    }
    if (joined.includes("email")) {
      throw new HttpError(400, "A user with this Email address already exists.");
    }
    throw new HttpError(400, "A student with this ID, university register number, email, or phone already exists.");
  }
  throw error;
}

/** Students without an email get a placeholder address derived from their ID number. */
export function placeholderEmail(identifier: string): string {
  return `${identifier.toLowerCase()}@sairamtap.edu.in`;
}

function getCachedDepartments() {
  return appCache.get("ref:departments", 300, () =>
    prisma.department.findMany({ select: { id: true, deptName: true } })
  );
}

function getCachedColleges() {
  return appCache.get("ref:colleges", 300, () =>
    prisma.college.findMany({ select: { id: true, collegeName: true } })
  );
}

export async function resolveDepartmentId(value: unknown, caseInsensitive = false): Promise<string | null> {
  const id = presentId(value);
  if (!id) return null;
  const allDepts = await getCachedDepartments();
  if (isUuid(id)) {
    const byId = allDepts.find((d) => d.id === id);
    if (byId) return byId.id;
  }
  const normalizedTarget = id.toLowerCase();
  const byName = allDepts.find((d) =>
    caseInsensitive ? d.deptName.toLowerCase() === normalizedTarget : d.deptName === id
  );
  if (byName) return byName.id;

  const shortMatch = allDepts.find((d) => formatDepartmentShort(d.deptName).toLowerCase() === normalizedTarget);
  return shortMatch?.id ?? null;
}

export async function resolveCollegeRecord(
  value: unknown,
  caseInsensitive = false
): Promise<{ id: string; collegeName: string } | null> {
  const id = presentId(value);
  if (!id) return null;
  const allColleges = await getCachedColleges();
  if (isUuid(id)) {
    const byId = allColleges.find((c) => c.id === id);
    if (byId) return byId;
  }
  const normalizedTarget = id.toLowerCase();
  const byName = allColleges.find((c) =>
    caseInsensitive ? c.collegeName.toLowerCase() === normalizedTarget : c.collegeName === id
  );
  return byName ?? null;
}

export async function resolveCollegeId(value: unknown, caseInsensitive = false): Promise<string | null> {
  return (await resolveCollegeRecord(value, caseInsensitive))?.id ?? null;
}

/** POST /students and POST /students/with-internship. */
export function handleCreateStudent(request: Request): Promise<Response> {
  return handle("Failed to create student", async () => {
    await requireUser(request, ["ADMIN"]);
    const body = await readJson(request);

    const nameCheck = validateName(str(body.name), "Student name");
    if (!nameCheck.valid) throw new HttpError(400, nameCheck.error);
    const name = nameCheck.value;

    const regCheck = validateRegNo(str(body.regno) || str(body.idno), "Student ID");
    if (!regCheck.valid) throw new HttpError(400, regCheck.error);
    const registrationNumber = regCheck.value;
    const identifier = (str(body.idno) || registrationNumber).trim();

    const emailCheck = validateEmail(str(body.email) || placeholderEmail(identifier));
    if (!emailCheck.valid) throw new HttpError(400, emailCheck.error);
    const email = emailCheck.value;

    const phoneCheck = validatePhone(str(body.phone), { required: false });
    if (!phoneCheck.valid) throw new HttpError(400, phoneCheck.error);

    const rollCheck = validateUniversityRollNo(str(body.university_roll_no) || str(body.universityRollNo), {
      required: false,
    });
    if (!rollCheck.valid) throw new HttpError(400, rollCheck.error);
    const rawDept = presentId(body.deptid);
    const rawCollege = presentId(body.collegename);
    const mentorRef = presentId(body.mentor_id) || presentId(body.mentorId);

    const initialPassword = registrationNumber || identifier || "123456";

    const [passwordHash, deptId, resolvedCollege, mentorId] = await Promise.all([
      bcrypt.hash(initialPassword, 10),
      rawDept && isUuid(rawDept) ? Promise.resolve(rawDept) : resolveDepartmentId(body.deptid),
      resolveCollegeRecord(body.collegename),
      mentorRef
        ? isUuid(mentorRef)
          ? Promise.resolve(mentorRef)
          : prisma.mentor
              .findFirst({ where: { OR: [{ mid: mentorRef }, { name: mentorRef }] } })
              .then((m) => m?.mid ?? null)
        : Promise.resolve(null),
    ]);
    const clgId = resolvedCollege?.id ?? (rawCollege && isUuid(rawCollege) ? rawCollege : null);

    const resolvedCollegeName = resolvedCollege?.collegeName ?? str(body.collegename);
    const collegeIdCheck = validateStudentIdForCollege(registrationNumber, resolvedCollegeName);
    if (!collegeIdCheck.valid) throw new HttpError(400, collegeIdCheck.error);

    const projectId = presentId(body.project_id) || presentId(body.projectId);
    const startDate = str(body.start_date) || str(body.startDate);
    const endDate = str(body.end_date) || str(body.endDate);
    const requestedDays = optionalInt(body.duration_days ?? body.number_of_days ?? body.durationDays);
    const universityRollNo = rollCheck.value;
    const domain = (str(body.domain) || "").trim() || null;
    const romanYear = toRomanYear(str(body.year)?.trim() || "III Year");
    const internshipStatus = body.internship_status === true || body.status === "ONGOING" ? "ONGOING" : "VPENDING";

    try {
      const start = startDate ? new Date(startDate) : new Date();
      const defaultDays = requestedDays && requestedDays > 0 ? requestedDays : 15;
      const end = endDate
        ? new Date(endDate)
        : addInternshipWorkingDaysDate(start, defaultDays);
      const durationDays = calculateInternshipDays(start, end, requestedDays);

      const createdUser = await prisma.user.create({
        data: {
          email,
          passwordHash,
          role: "STUDENT",
          isFirstLogin: true,
          student: {
            create: {
              name,
              regNo: registrationNumber,
              idNo: identifier,
              universityRollNo,
              domain,
              year: romanYear,
              passoutYear: optionalInt(body.passoutyear ?? body.passout_year) ?? null,
              phone: phoneCheck.value,
              deptId,
              clgId,
              mentorId,
              status: "ACTIVE",
            },
          },
          internships: {
            create: {
              projectId: projectId ?? null,
              stipend: Boolean(body.stipend),
              startDate: start,
              endDate: end,
              durationDays,
              status: internshipStatus,
            },
          },
        },
        include: {
          student: { include: STUDENT_FORMAT_INCLUDE },
          internships: { select: { id: true }, take: 1 },
        },
      });

      const createdStudent = createdUser.student;
      if (!createdStudent) {
        throw new HttpError(500, "Failed to create student record");
      }
      const createdInternshipId = createdUser.internships[0]?.id;

      if (createdInternshipId) {
        // Run via `after()` so serverless deployments wait for offer PDF generation & welcome email delivery.
        runInBackgroundEmail(`Student welcome email (${registrationNumber})`, async () => {
          let offer: Awaited<ReturnType<typeof generateAndSaveOfferLetter>> | null = null;
          try {
            offer = await generateAndSaveOfferLetter(createdInternshipId);
          } catch (offerErr) {
            console.error("Auto offer letter generation failed; sending login credentials anyway:", offerErr);
          }

          return sendStudentWelcomeEmail({
            toEmail: email,
            studentName: name,
            regNo: registrationNumber,
            initialPassword,
            projectName: offer?.projectName ?? null,
            startDate: offer?.startDate ?? dateOnly(start),
            endDate: offer?.endDate ?? dateOnly(end),
            offerLetterPdf: offer && offer.pdf.length > 0 ? offer.pdf : undefined,
            offerLetterFilename: `Offer_Letter_${registrationNumber}.pdf`,
          });
        });
      }

      return Response.json(await formatStudent(createdStudent, { skipAttendanceQuery: true }), { status: 201 });
    } catch (error) {
      throwStudentUniqueError(error);
    }
  });
}
