import 'server-only';
import type { FoodMember } from '@prisma/client';
import { prisma } from '../db';
import { appCache } from './cache';
import { normalizeDepartmentName } from '@/lib/tokens/departmentUtils';
import { getTodayISTDateString, formatISTTime, getTokenEffectiveSession, getMealSession, getPreviousISTDateString } from '@/lib/tokens/timeUtils';

export interface StudentRecord {
  id: string;
  name: string;
  category: 'Student' | 'Intern';
  courseType: string;
  department: string;
  startupName?: string;
  year: number;
  email: string;
  phone: string | null;
  status: 'Active' | 'Inactive';
}

export function toStudentRecord(s: FoodMember): StudentRecord {
  const isIntern = s.category === 'Intern' || s.courseType === 'Intern' || s.id.startsWith('INT-');
  return {
    id: s.id,
    name: s.name,
    category: isIntern ? 'Intern' : 'Student',
    courseType: s.courseType || (isIntern ? 'Intern' : 'Bachelor'),
    department: isIntern ? s.department : normalizeDepartmentName(s.department),
    startupName: isIntern ? s.startupName || s.department : undefined,
    year: s.year || 0,
    email: s.email ?? '',
    phone: s.phone,
    status: s.status as 'Active' | 'Inactive',
  };
}

export async function getStudents(): Promise<StudentRecord[]> {
  return appCache.get('students_all', 120, async () => {
    try {
      const list = await prisma.foodMember.findMany({
        where: { status: { not: 'Deleted' } },
        orderBy: { name: 'asc' },
      });
      return list.map(toStudentRecord);
    } catch (error) {
      console.error('Error fetching students:', error);
      return [];
    }
  }, ['students']);
}

/**
 * Flexible member lookup: roll number, INT- id, 4-6 digit suffix, phone number, or name.
 */
export async function getStudentById(
  idInput: string,
  options?: { allowNameMatch?: boolean }
): Promise<StudentRecord | null> {
  const query = (idInput || '').trim();
  if (!query) return null;
  const upper = query.toUpperCase();
  const digits = query.replace(/\D/g, '');

  try {
    // 1. Direct ID match (any ID is allowed for startup interns, so match it exactly first)
    let student = await prisma.foodMember.findUnique({ where: { id: upper } });

    // 2. Prefixed INT- ID
    if (!student && upper.startsWith('INT')) {
      const cleanInt = 'INT-' + upper.replace(/^INT[-_\s]*/, '');
      student = await prisma.foodMember.findUnique({ where: { id: cleanInt } });
    }

    // 3. 4-6 digits: Intern ID suffix or phone suffix
    if (!student && digits.length >= 4 && digits.length <= 6) {
      student = await prisma.foodMember.findFirst({
        where: { OR: [{ id: `INT-${digits}` }, { id: { contains: digits } }, { phone: { endsWith: digits } }] },
      });
    }

    // 4. 10-digit phone
    if (!student && digits.length >= 10) {
      student = await prisma.foodMember.findFirst({ where: { phone: { contains: digits } } });
    }

    // 5. Name match (at least 3 characters). Skipped for scanned codes, which are IDs, never names.
    if (!student && query.length >= 3 && options?.allowNameMatch !== false) {
      student = await prisma.foodMember.findFirst({
        where: { name: { contains: query, mode: 'insensitive' }, status: { not: 'Deleted' } },
      });
    }

    if (!student || student.status === 'Deleted') return null;
    return toStudentRecord(student);
  } catch (error) {
    console.error('Error fetching student by ID:', error);
    return null;
  }
}

export async function createStudent(data: {
  id: string;
  name: string;
  courseType?: string;
  department: string;
  year: number;
  email: string;
  phone?: string;
  status?: string;
}): Promise<{ success: boolean; message: string; student?: StudentRecord }> {
  const id = data.id.trim().toUpperCase();
  const name = data.name.trim();
  const email = data.email.trim();
  const courseType = data.courseType ? data.courseType.trim() : 'Bachelor';

  if (!id || !name || !email) {
    return { success: false, message: 'Student ID, Name, and Email are required.' };
  }

  try {
    const existing = await prisma.foodMember.findUnique({ where: { id } });
    if (existing && existing.status !== 'Deleted') {
      return { success: false, message: `Student ID ${id} already exists in registry.` };
    }

    const emailConflict = await prisma.foodMember.findFirst({ where: { email, NOT: { id } } });
    if (emailConflict) {
      return { success: false, message: `Email "${email}" is already registered (${emailConflict.name} - ${emailConflict.id}).` };
    }

    const values = {
      name,
      category: 'Student',
      startupName: null,
      courseType,
      department: normalizeDepartmentName(data.department),
      year: Number(data.year) || 1,
      email,
      phone: data.phone || null,
      status: data.status || 'Active',
    };

    // A previously removed member with the same ID is brought back.
    const saved = existing
      ? await prisma.foodMember.update({ where: { id }, data: values })
      : await prisma.foodMember.create({ data: { id, ...values } });

    appCache.invalidateTags(['students', 'dashboard']);
    return { success: true, message: `Student ${name} (${id}) registered successfully.`, student: toStudentRecord(saved) };
  } catch (error) {
    console.error('Error creating student:', error);
    return { success: false, message: 'Server error while creating student.' };
  }
}

/** Next free generated intern ID: INT-0001, INT-0002, ... */
async function nextInternId(): Promise<string> {
  const rows = await prisma.foodMember.findMany({ where: { id: { startsWith: 'INT-' } }, select: { id: true } });
  let max = 0;
  for (const row of rows) {
    const match = /^INT-(\d+)$/.exec(row.id);
    if (match) max = Math.max(max, Number.parseInt(match[1], 10));
  }
  return `INT-${String(max + 1).padStart(4, '0')}`;
}

/**
 * Registers a startup intern. Only the startup name is required: whatever ID is scanned or typed becomes the
 * intern's ID (no format rules), the name defaults to the startup name, and phone and email are optional.
 * With no ID given, one is generated (INT-0001, ...).
 */
export async function createIntern(data: {
  startupName: string;
  id?: string;
  name?: string;
  phone?: string;
  email?: string;
}): Promise<{ success: boolean; message: string; student?: StudentRecord }> {
  const startupName = (data.startupName || '').trim();
  const name = (data.name || '').trim() || startupName;
  const phone = (data.phone || '').replace(/\D/g, '') || null;
  const email = (data.email || '').trim().toLowerCase() || null;
  const requestedId = (data.id || '').trim().toUpperCase();

  if (!startupName) return { success: false, message: 'Startup / company name is required.' };
  if (requestedId.length > 64) return { success: false, message: 'IDs can be at most 64 characters.' };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { success: false, message: 'Please provide a valid email address.' };
  }

  try {
    const id = requestedId || (await nextInternId());
    const existing = await prisma.foodMember.findUnique({ where: { id } });
    if (existing && existing.status !== 'Deleted') {
      return { success: false, message: `ID ${id} is already registered (${existing.name}).` };
    }

    if (email) {
      const emailConflict = await prisma.foodMember.findFirst({ where: { email, NOT: { id } } });
      if (emailConflict) {
        return { success: false, message: `Email "${email}" is already registered (${emailConflict.name} - ${emailConflict.id}).` };
      }
    }

    const values = {
      name,
      category: 'Intern',
      startupName,
      courseType: 'Intern',
      department: startupName,
      year: 0,
      email,
      phone,
      status: 'Active',
    };
    // An intern removed earlier who registers again takes their ID back.
    const saved = existing
      ? await prisma.foodMember.update({ where: { id }, data: values })
      : await prisma.foodMember.create({ data: { id, ...values } });

    appCache.invalidateTags(['students', 'dashboard', 'food-list']);
    return { success: true, message: `✓ Registered ${name} with ID ${id} (${startupName}).`, student: toStudentRecord(saved) };
  } catch (error) {
    console.error('Error creating intern:', error);
    return { success: false, message: 'Server error while registering intern.' };
  }
}

export async function updateStudent(
  idInput: string,
  data: {
    name: string;
    courseType?: string;
    department: string;
    year: number;
    email?: string;
    phone?: string | null;
    status?: string;
  }
): Promise<{ success: boolean; message: string; student?: StudentRecord }> {
  const id = (idInput || '').trim().toUpperCase();
  const courseType = data.courseType ? data.courseType.trim() : 'Bachelor';

  if (!id) return { success: false, message: 'Member ID is required.' };

  try {
    const existing = await prisma.foodMember.findUnique({ where: { id } });
    if (!existing) return { success: false, message: `Member with ID "${id}" not found.` };

    const isIntern = existing.category === 'Intern' || data.courseType === 'Intern' || existing.courseType === 'Intern' || id.startsWith('INT-');
    const department = isIntern ? (data.department || '').trim() : normalizeDepartmentName(data.department);
    const name = (data.name || '').trim() || (isIntern ? department : '');
    // Interns only need a startup name; students also need an email.
    const email = (data.email || '').trim() || null;

    if (!name) return { success: false, message: 'Name is required.' };
    if (isIntern && !department) return { success: false, message: 'Startup / company name is required.' };
    if (!isIntern && !email) return { success: false, message: 'Name and Email are required.' };

    if (email) {
      const emailConflict = await prisma.foodMember.findFirst({ where: { email, NOT: { id } } });
      if (emailConflict) {
        return { success: false, message: `Email "${email}" is already used by another member (${emailConflict.name} - ${emailConflict.id}).` };
      }
    }

    const updated = await prisma.foodMember.update({
      where: { id },
      data: {
        name,
        category: isIntern ? 'Intern' : 'Student',
        startupName: isIntern ? department : null,
        courseType: isIntern ? 'Intern' : courseType,
        department,
        year: isIntern ? 0 : Number(data.year) || existing.year,
        email,
        phone: data.phone !== undefined ? data.phone : existing.phone,
        status: data.status || existing.status,
      },
    });

    appCache.invalidateTags(['students', 'dashboard', 'food-list']);
    return { success: true, message: `Member ${name} (${id}) updated successfully.`, student: toStudentRecord(updated) };
  } catch (error) {
    console.error('Error updating student:', error);
    return { success: false, message: 'Server error while updating member.' };
  }
}

export async function deleteStudent(studentIdInput: string): Promise<{ success: boolean; message: string }> {
  const studentId = studentIdInput.trim().toUpperCase();
  try {
    const student = await prisma.foodMember.findUnique({ where: { id: studentId } });
    if (!student) return { success: false, message: `Student ID "${studentId}" not found.` };

    const tokenCount = await prisma.foodToken.count({ where: { studentId } });

    // Drop them from any food list that has not been served yet.
    await prisma.dailyFoodEligibility.deleteMany({ where: { studentId, status: 'Eligible' } }).catch(() => {});

    if (tokenCount > 0) {
      // Keep the row (hidden) so the tokens already issued keep their member.
      await prisma.foodMember.update({ where: { id: studentId }, data: { status: 'Deleted' } });
      appCache.invalidateTags(['students', 'dashboard', 'food-list', 'foodtokens']);
      return {
        success: true,
        message: `Member ${student.name} (${studentId}) removed from registry. Past meal tokens (${tokenCount}) permanently preserved.`,
      };
    }

    await prisma.dailyFoodEligibility.deleteMany({ where: { studentId } }).catch(() => {});
    await prisma.foodMember.delete({ where: { id: studentId } });
    appCache.invalidateTags(['students', 'dashboard', 'food-list', 'foodtokens']);
    return { success: true, message: `Member ${student.name} (${studentId}) deleted successfully.` };
  } catch (error) {
    console.error('Error deleting student:', error);
    return { success: false, message: 'Server error while deleting student record.' };
  }
}

// ---------------------------------------------------------------------------
// Dashboard Bundle & Stats
// ---------------------------------------------------------------------------
export async function getDashboardStats(dateInput?: string) {
  const date = dateInput || getTodayISTDateString();
  return appCache.get(`dashboard_${date}`, 60, async () => {
    try {
      const session = getMealSession();
      const yesterdayStr = getPreviousISTDateString(date);
      const needYesterday = session === 'BREAKFAST' || session === 'LUNCH';

      const [students, foodList, eligibilities, tokens, overnightStayCount] = await Promise.all([
        prisma.foodMember.findMany({ where: { status: { not: 'Deleted' } }, select: { id: true, status: true } }),
        prisma.dailyFoodList.findUnique({ where: { date }, select: { status: true, finalizedBy: true } }),
        prisma.dailyFoodEligibility.findMany({ where: { date }, select: { id: true } }),
        prisma.foodToken.findMany({ where: { date }, include: { student: true }, orderBy: { issuedAt: 'desc' } }),
        needYesterday ? prisma.dailyFoodEligibility.count({ where: { date: yesterdayStr } }) : Promise.resolve(0),
      ]);

      return {
        date,
        listStatus: foodList?.status || 'Draft',
        finalizedBy: foodList?.finalizedBy || null,
        eligibleCount: eligibilities.length > 0 ? eligibilities.length : overnightStayCount,
        todayEligibleCount: eligibilities.length,
        overnightStayCount,
        tokensGeneratedCount: tokens.length,
        totalStudents: students.length,
        activeStudents: students.filter((s) => s.status === 'Active').length,
        tokens,
      };
    } catch (error) {
      console.error('Error fetching dashboard stats:', error);
      return {
        date,
        listStatus: 'Draft',
        finalizedBy: null,
        eligibleCount: 0,
        tokensGeneratedCount: 0,
        totalStudents: 0,
        activeStudents: 0,
        tokens: [],
      };
    }
  }, ['dashboard']);
}

export interface DashboardBundleData {
  foodList: any;
  tokens: any[];
  students: StudentRecord[];
  overnightStayCount?: number;
  yesterdayDinnerTokensCount?: number;
  yesterdayLastDinnerTime?: string | null;
}

export async function getDashboardBundle(dateInput?: string): Promise<DashboardBundleData> {
  const date = dateInput || getTodayISTDateString();
  return appCache.get(`dash_bundle_${date}`, 60, async () => {
    try {
      const session = getMealSession();
      const yesterdayStr = getPreviousISTDateString(date);
      const needYesterday = session === 'BREAKFAST' || session === 'LUNCH';

      const [list, eligibilities, rawTokens, students, oCount, yTokens] = await Promise.all([
        prisma.dailyFoodList.findUnique({ where: { date }, select: { status: true, finalizedBy: true, finalizedAt: true } }),
        prisma.dailyFoodEligibility.findMany({ where: { date }, include: { student: true } }),
        prisma.foodToken.findMany({ where: { date }, include: { student: true }, orderBy: { issuedAt: 'desc' } }),
        getStudents(),
        needYesterday ? prisma.dailyFoodEligibility.count({ where: { date: yesterdayStr } }) : Promise.resolve(0),
        needYesterday
          ? prisma.foodToken.findMany({
              where: { date: yesterdayStr, session: { in: ['DINNER', 'Dinner', 'dinner'] } },
              select: { id: true, issuedAt: true },
              orderBy: { issuedAt: 'desc' },
            })
          : Promise.resolve([]),
      ]);

      const overnightStayCount = oCount;
      const yesterdayDinnerTokensCount = Array.isArray(yTokens) ? yTokens.length : 0;
      let yesterdayLastDinnerTime: string | null = null;
      if (Array.isArray(yTokens) && yTokens.length > 0 && yTokens[0].issuedAt) {
        yesterdayLastDinnerTime = formatISTTime(yTokens[0].issuedAt);
      }

      const entries = eligibilities.map((e) => ({
        studentId: e.studentId,
        studentName: e.student?.name || e.studentId,
        department: normalizeDepartmentName(e.student?.department),
        year: e.student?.year || 0,
        addedBy: e.addedBy || 'Staff',
        status: e.status || 'Eligible',
      }));

      const foodList = {
        date,
        status: list?.status === 'Finalized' ? 'Finalized' : 'Draft',
        finalizedBy: list?.finalizedBy || null,
        finalizedAt: list?.finalizedAt ? list.finalizedAt.toLocaleString('en-IN') : null,
        entries,
      };

      const tokens = rawTokens.map((t) => ({
        id: t.id,
        tokenNumber: t.tokenNumber,
        studentId: t.studentId,
        studentName: t.student?.name || t.studentId,
        department: normalizeDepartmentName(t.student?.department),
        year: t.student?.year ? `Year ${t.student.year}` : '—',
        date: t.date,
        time: formatISTTime(t.issuedAt),
        session: getTokenEffectiveSession(t),
        status: t.status,
        generatedBy: t.issuedById || 'Staff',
      }));

      return { foodList, tokens, students, overnightStayCount, yesterdayDinnerTokensCount, yesterdayLastDinnerTime };
    } catch (err) {
      console.error('getDashboardBundle error:', err);
      return {
        foodList: { date, status: 'Draft', entries: [] },
        tokens: [],
        students: [],
        overnightStayCount: 0,
        yesterdayDinnerTokensCount: 0,
        yesterdayLastDinnerTime: null,
      };
    }
  }, ['dashboard', 'foodlist', 'foodtokens', 'students']);
}

export interface StudentsBundleData {
  students: StudentRecord[];
}

export async function getStudentsBundle(): Promise<StudentsBundleData> {
  return { students: await getStudents() };
}
