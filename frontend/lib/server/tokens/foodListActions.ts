import 'server-only';
import { prisma } from '../db';
import { currentStaffId } from './context';
import { appCache } from './cache';
import { normalizeDepartmentName } from '@/lib/tokens/departmentUtils';
import { createIntern, getStudentById } from './studentActions';
import {
  getTodayISTDateString,
  getNextISTDateString,
  getPreviousISTDateString,
  getMealSession,
  formatISTTime,
} from '@/lib/tokens/timeUtils';

export interface FoodListEntry {
  studentId: string;
  studentName: string;
  category?: 'Student' | 'Intern';
  department: string;
  startupName?: string;
  year: number;
  addedBy: string;
  status: string;
}

export interface FoodListDetails {
  date: string;
  status: 'Draft' | 'Finalized';
  finalizedBy?: string | null;
  finalizedAt?: string | null;
  entries: FoodListEntry[];
}

export async function getDailyFoodList(dateInput?: string): Promise<FoodListDetails> {
  const date = dateInput || getTodayISTDateString();

  return appCache.get(`foodlist_${date}`, 60, async () => {
    try {
      const [list, eligibilities] = await Promise.all([
        prisma.dailyFoodList.findUnique({
          where: { date },
          select: { status: true, finalizedBy: true, finalizedAt: true },
        }),
        prisma.dailyFoodEligibility.findMany({
          where: { date },
          include: { student: true },
          orderBy: { createdAt: 'desc' },
        }),
      ]);

      const entries: FoodListEntry[] = eligibilities.map((e: any) => {
        const isIntern = e.student?.category === 'Intern' || e.student?.courseType === 'Intern' || e.studentId.startsWith('INT-');
        return {
          studentId: e.studentId,
          studentName: e.student?.name || e.studentId,
          category: (isIntern ? 'Intern' : 'Student') as 'Student' | 'Intern',
          department: isIntern ? (e.student?.startupName || e.student?.department || 'Startup Intern') : normalizeDepartmentName(e.student?.department),
          startupName: isIntern ? (e.student?.startupName || e.student?.department) : undefined,
          year: e.student?.year || 0,
          addedBy: e.addedBy || 'Staff',
          status: e.status || 'Eligible',
        };
      });

      return {
        date,
        status: list?.status === 'Finalized' ? 'Finalized' : 'Draft',
        finalizedBy: list?.finalizedBy || null,
        finalizedAt: list?.finalizedAt instanceof Date
          ? list.finalizedAt.toLocaleString('en-IN')
          : (list?.finalizedAt ? String(list.finalizedAt) : null),
        entries,
      };
    } catch (error) {
      console.error('Error fetching daily food list:', error);
      return {
        date,
        status: 'Draft',
        entries: [],
      };
    }
  }, ['foodlist']);
}

export interface LetterMealCounts {
  breakfastConsumed: number;
  lunchConsumed: number;
  dinnerToConsume: number;
}

export async function getLetterMealSessionCounts(dateInput?: string): Promise<LetterMealCounts> {
  const date = dateInput || getTodayISTDateString();
  try {
    const [breakfastCount, lunchCount, eligibilityCount, dinnerTokensCount] = await Promise.all([
      prisma.foodToken.count({
        where: {
          date,
          session: { in: ['BREAKFAST', 'Breakfast', 'breakfast'] },
        },
      }),
      prisma.foodToken.count({
        where: {
          date,
          session: { in: ['LUNCH', 'Lunch', 'lunch'] },
        },
      }),
      prisma.dailyFoodEligibility.count({
        where: { date },
      }),
      prisma.foodToken.count({
        where: {
          date,
          session: { in: ['DINNER', 'Dinner', 'dinner'] },
        },
      }),
    ]);

    return {
      breakfastConsumed: breakfastCount,
      lunchConsumed: lunchCount,
      dinnerToConsume: eligibilityCount > 0 ? eligibilityCount : dinnerTokensCount,
    };
  } catch (error) {
    console.error('Error fetching letter meal session counts:', error);
    return {
      breakfastConsumed: 0,
      lunchConsumed: 0,
      dinnerToConsume: 0,
    };
  }
}

/** Returns an error message when the date's list is finalized (locked), otherwise null. */
async function lockedMessage(date: string): Promise<string | null> {
  const list = await prisma.dailyFoodList.findUnique({ where: { date }, select: { status: true } });
  return list?.status === 'Finalized'
    ? `The ${date} food list is finalized and locked. Unlock it to make changes.`
    : null;
}

function safeRevalidate(_path: string) {
  // Pruned blocking multi-page revalidation in server actions; client state and appCache handle instant UI updates
}

export async function scanStudentIntoDailyFoodList(
  studentIdInput: string,
  targetDate?: string,
  addedBy: string = 'Scanner / Desk',
  /** For an ID nobody has registered yet: the startup it belongs to. The scanned ID becomes the intern's ID. */
  startupName?: string
): Promise<{
  success: boolean;
  message: string;
  alreadyAdded?: boolean;
  notFound?: boolean;
  /** The ID was not found and can be registered right now by giving a startup name. */
  canRegisterStartup?: boolean;
  student?: { id: string; name: string; department: string; year: number };
  entry?: FoodListEntry;
}> {
  const query = (studentIdInput || '').trim();
  const date = targetDate || getTodayISTDateString();

  if (!query) {
    return { success: false, message: 'Member ID or 4-digit code cannot be empty.' };
  }

  try {
    const locked = await lockedMessage(date);
    if (locked) return { success: false, message: locked };

    // A scanned code is an ID, never a name, so names are not matched here.
    let student = await getStudentById(query, { allowNameMatch: false });
    if (!student) {
      const startup = (startupName || '').trim();
      if (!startup) {
        return {
          success: false,
          notFound: true,
          canRegisterStartup: true,
          message: `ID "${query}" is not registered yet. Enter the startup name to register it.`,
        };
      }
      // Whatever ID was scanned becomes the startup intern's ID.
      const created = await createIntern({ id: query, startupName: startup });
      if (!created.success || !created.student) return { success: false, message: created.message };
      student = created.student;
    }

    const studentId = student.id;

    // Check existing eligibility
    const existing = await prisma.dailyFoodEligibility.findUnique({
      where: {
        date_studentId: {
          date,
          studentId,
        },
      },
    });

    if (existing) {
      return {
        success: false,
        alreadyAdded: true,
        student: {
          id: student.id,
          name: student.name,
          department: student.department,
          year: student.year,
        },
        message: `${student.name} (${studentId}) is already on the food list for ${date}.`,
      };
    }

    // Ensure daily food list header exists
    const createdById = await currentStaffId();
    await prisma.dailyFoodList.upsert({
      where: { date },
      update: {},
      create: {
        date,
        status: 'Draft',
        createdById,
      },
    });

    // Create food eligibility entry
    await prisma.dailyFoodEligibility.create({
      data: {
        date,
        studentId,
        addedBy: addedBy || 'Staff',
        status: 'Eligible',
      },
    });

    appCache.invalidateTags(['foodlist', 'dashboard']);
    appCache.invalidateKey(`dash_bundle_${date}`);
    appCache.invalidateKey(`foodlist_${date}`);
    safeRevalidate('/daily-food-list');
    safeRevalidate('/dashboard');
    safeRevalidate('/scan-token');

    const createdEntry: FoodListEntry = {
      studentId: student.id,
      studentName: student.name,
      category: student.category,
      department: student.department,
      startupName: student.startupName,
      year: student.year,
      addedBy,
      status: 'Eligible',
    };

    return {
      success: true,
      message: `✓ Added ${student.name} (${studentId}) to Food List.`,
      student: {
        id: student.id,
        name: student.name,
        department: student.department,
        year: student.year,
      },
      entry: createdEntry,
    };
  } catch (error) {
    console.error('Error adding attendee to daily list:', error);
    return { success: false, message: 'Server error while adding attendee to food list.' };
  }
}

export async function addStudentToDailyList(
  date: string,
  studentIdInput: string,
  addedBy: string = 'Staff'
): Promise<{ success: boolean; message: string }> {
  const query = (studentIdInput || '').trim();

  try {
    const locked = await lockedMessage(date);
    if (locked) return { success: false, message: locked };

    const student = await getStudentById(query);
    if (!student) {
      return { success: false, message: `Member ID / 4-digit code "${query}" not found in institutional registry.` };
    }
    const studentId = student.id;

    // Ensure daily food list header exists
    const createdById = await currentStaffId();
    await prisma.dailyFoodList.upsert({
      where: { date },
      update: {},
      create: {
        date,
        status: 'Draft',
        createdById,
      },
    });

    // Check if already added
    const existing = await prisma.dailyFoodEligibility.findUnique({
      where: {
        date_studentId: {
          date,
          studentId,
        },
      },
    });

    if (existing) {
      return { success: false, message: `${student.name} (${studentId}) is already on the food list for ${date}.` };
    }

    await prisma.dailyFoodEligibility.create({
      data: {
        date,
        studentId,
        addedBy: addedBy || 'Staff',
        status: 'Eligible',
      },
    });

    appCache.invalidateTags(['foodlist', 'dashboard']);
    appCache.invalidateKey(`dash_bundle_${date}`);
    appCache.invalidateKey(`foodlist_${date}`);
    safeRevalidate('/daily-food-list');
    safeRevalidate('/dashboard');
    safeRevalidate('/scan-token');
    return { success: true, message: `✓ Added ${student.name} (${studentId}) to tonight's food list.` };
  } catch (error) {
    console.error('Error adding member to daily list:', error);
    return { success: false, message: 'Server error while adding member to food list.' };
  }
}

export async function addBulkStudentsToDailyList(
  date: string,
  studentIds: string[],
  addedBy: string = 'Staff'
): Promise<{ success: boolean; message: string; count: number }> {
  let addedCount = 0;

  try {
    const locked = await lockedMessage(date);
    if (locked) return { success: false, message: locked, count: 0 };

    const createdById = await currentStaffId();
    await prisma.dailyFoodList.upsert({
      where: { date },
      update: {},
      create: { date, status: 'Draft', createdById },
    });

    for (const rawId of studentIds) {
      const student = await getStudentById(rawId);
      if (!student) continue;

      const studentId = student.id;
      const existing = await prisma.dailyFoodEligibility.findUnique({
        where: { date_studentId: { date, studentId } },
      });
      if (!existing) {
        await prisma.dailyFoodEligibility.create({
          data: {
            date,
            studentId,
            addedBy: addedBy || 'Staff',
            status: 'Eligible',
          },
        });
        addedCount++;
      }
    }

    appCache.invalidateTags(['foodlist', 'dashboard']);
    appCache.invalidateKey(`dash_bundle_${date}`);
    appCache.invalidateKey(`foodlist_${date}`);
    safeRevalidate('/daily-food-list');
    safeRevalidate('/dashboard');
    safeRevalidate('/scan-token');
    return {
      success: true,
      message: `✓ Added ${addedCount} member(s) to the food list.`,
      count: addedCount,
    };
  } catch (error) {
    console.error('Error bulk adding attendees:', error);
    return { success: false, message: 'Server error during bulk addition.', count: 0 };
  }
}

export async function removeStudentFromDailyList(
  date: string,
  studentIdInput: string
): Promise<{ success: boolean; message: string }> {
  const studentId = studentIdInput.trim().toUpperCase();
  try {
    const locked = await lockedMessage(date);
    if (locked) return { success: false, message: locked };

    const student = await prisma.foodMember.findUnique({ where: { id: studentId } });
    const studentName = student?.name || studentId;

    const nextDate = getNextISTDateString(date);
    const [tokensOnDate, nextDayTokens] = await Promise.all([
      prisma.foodToken.findMany({
        where: { date, studentId },
        select: { session: true, tokenNumber: true },
      }),
      prisma.foodToken.findMany({
        where: {
          date: nextDate,
          studentId,
          session: { in: ['BREAKFAST', 'Breakfast', 'breakfast', 'LUNCH', 'Lunch', 'lunch'] },
        },
        select: { session: true, tokenNumber: true },
      }),
    ]);

    const allIssuedTokens = [...tokensOnDate, ...nextDayTokens];

    if (allIssuedTokens.length > 0) {
      const sessionNames = allIssuedTokens.map(t => (t.session || 'Meal').toUpperCase()).join(', ');
      return {
        success: false,
        message: `Cannot remove ${studentName}: meal token(s) (${sessionNames}) have already been issued for this date. Tokens must be revoked first.`,
      };
    }

    const res = await prisma.dailyFoodEligibility.deleteMany({
      where: {
        date,
        studentId,
      },
    });

    appCache.invalidateTags(['foodlist', 'dashboard']);
    appCache.invalidateKey(`dash_bundle_${date}`);
    appCache.invalidateKey(`foodlist_${date}`);
    safeRevalidate('/daily-food-list');
    safeRevalidate('/dashboard');
    safeRevalidate('/scan-token');

    if (res.count === 0) {
      return { success: true, message: 'Student was already removed from food list.' };
    }

    return { success: true, message: `Student ${studentName} removed from food list.` };
  } catch (error) {
    console.error('Error removing student from daily list:', error);
    return { success: false, message: 'Server error while removing student.' };
  }
}

export async function finalizeFoodList(
  date: string,
  finalizedBy: string = 'Staff Member'
): Promise<{ success: boolean; message: string }> {
  try {
    const entryCount = await prisma.dailyFoodEligibility.count({ where: { date } });
    if (entryCount === 0) {
      return { success: false, message: 'Add at least one member before finalizing the list.' };
    }
    const createdById = await currentStaffId();
    await prisma.dailyFoodList.upsert({
      where: { date },
      update: {
        status: 'Finalized',
        finalizedBy,
        finalizedAt: new Date(),
      },
      create: {
        date,
        status: 'Finalized',
        finalizedBy,
        finalizedAt: new Date(),
        createdById,
      },
    });

    appCache.invalidateTags(['foodlist', 'dashboard']);
    appCache.invalidateKey(`dash_bundle_${date}`);
    appCache.invalidateKey(`foodlist_${date}`);
    safeRevalidate('/daily-food-list');
    safeRevalidate('/dashboard');
    safeRevalidate('/scan-token');
    return { success: true, message: `Food eligibility list for ${date} finalized successfully.` };
  } catch (error) {
    console.error('Error finalizing food list:', error);
    return { success: false, message: 'Server error while finalizing food list.' };
  }
}

/** Unlocks a finalized list so members can be added or removed again. */
export async function reopenFoodList(date: string): Promise<{ success: boolean; message: string }> {
  try {
    const list = await prisma.dailyFoodList.findUnique({ where: { date }, select: { status: true } });
    if (!list) return { success: false, message: `No food list exists for ${date}.` };
    await prisma.dailyFoodList.update({
      where: { date },
      data: { status: 'Draft', finalizedBy: null, finalizedAt: null },
    });
    appCache.invalidateTags(['foodlist', 'dashboard']);
    appCache.invalidateKey(`dash_bundle_${date}`);
    appCache.invalidateKey(`foodlist_${date}`);
    return { success: true, message: `Food list for ${date} unlocked. It is a Draft again.` };
  } catch (error) {
    console.error('Error reopening food list:', error);
    return { success: false, message: 'Server error while unlocking food list.' };
  }
}

/** Deletes a food list for a date that has no members and no tokens (used to tidy up empty lists). */
export async function deleteEmptyFoodList(date: string): Promise<{ success: boolean; message: string }> {
  try {
    const [entries, tokens] = await Promise.all([
      prisma.dailyFoodEligibility.count({ where: { date } }),
      prisma.foodToken.count({ where: { date } }),
    ]);
    if (entries > 0 || tokens > 0) {
      return { success: false, message: `The ${date} list still has members or tokens, so it was kept.` };
    }
    const res = await prisma.dailyFoodList.deleteMany({ where: { date } });
    appCache.invalidateTags(['foodlist', 'dashboard']);
    return { success: true, message: res.count ? `Removed the empty ${date} list.` : `No list exists for ${date}.` };
  } catch (error) {
    console.error('Error deleting empty food list:', error);
    return { success: false, message: 'Server error while removing the list.' };
  }
}

export interface DatewiseLogSummary {
  date: string;
  nextDate: string;
  status: 'Draft' | 'Finalized' | 'No Stay';
  cycleStatus: 'Upcoming' | 'In Progress' | 'Completed' | 'No Stay Cohort';
  finalizedBy?: string | null;
  finalizedAt?: string | null;
  totalEligible: number;
  dinnerCount: number;
  breakfastCount: number;
  lunchCount: number;
  totalMealsServed: number;
  totalTokensIssued: number;
  maxPossibleMeals: number;
  turnoutPercentage: number;
  kitchenBreakfastCount: number;
  kitchenLunchCount: number;
  kitchenDinnerCount: number;
  kitchenTotalPlates: number;
}

export interface StudentMealAudit {
  studentId: string;
  studentName: string;
  department: string;
  year: number;
  dinner: { issued: boolean; tokenNumber?: string; time?: string; date?: string };
  breakfast: { issued: boolean; tokenNumber?: string; time?: string; date?: string };
  lunch: { issued: boolean; tokenNumber?: string; time?: string; date?: string };
  mealsClaimed: number;
}

export interface NightStayBatchAuditDetails {
  date: string;
  nextDate: string;
  status: string;
  cycleStatus: string;
  totalEligible: number;
  dinnerCount: number;
  breakfastCount: number;
  lunchCount: number;
  totalMealsServed: number;
  maxPossibleMeals: number;
  turnoutPercentage: number;
  students: StudentMealAudit[];
}

export async function getDatewiseFoodLogs(): Promise<DatewiseLogSummary[]> {
  return appCache.get('datewise_food_logs', 30, async () => {
    try {
      const [allLists, allEligibilities, allTokens] = await Promise.all([
        prisma.dailyFoodList.findMany(),
        prisma.dailyFoodEligibility.findMany({ select: { date: true, studentId: true } }),
        prisma.foodToken.findMany({ select: { date: true, studentId: true, session: true, tokenNumber: true, issuedAt: true } }),
      ]);

      const dateSet = new Set<string>();
      (allLists || []).forEach((l: any) => { if (l.date) dateSet.add(l.date); });
      (allEligibilities || []).forEach((e: any) => { if (e.date) dateSet.add(e.date); });
      (allTokens || []).forEach((t: any) => { if (t.date) dateSet.add(t.date); });

      const todayStr = getTodayISTDateString();
      dateSet.add(todayStr);

      let earliestDate = todayStr;
      for (const d of dateSet) {
        if (d && d < earliestDate) earliestDate = d;
      }

      let cursor = earliestDate;
      let iterations = 0;
      while (cursor <= todayStr && iterations < 90) {
        dateSet.add(cursor);
        cursor = getNextISTDateString(cursor);
        iterations++;
      }

      const currentSession = getMealSession();

      const logs: DatewiseLogSummary[] = Array.from(dateSet).map(date => {
        const nextDate = getNextISTDateString(date);
        const list = (allLists || []).find((l: any) => l.date === date);

        const dayEligibilities = (allEligibilities || []).filter((e: any) => e.date === date);
        const eligibleStudentIds = new Set(dayEligibilities.map((e: any) => e.studentId));

        const dinnerTokens = (allTokens || []).filter((t: any) =>
          t.date === date && (t.session || '').toUpperCase().includes('DINNER') && eligibleStudentIds.has(t.studentId)
        );

        const breakfastTokens = (allTokens || []).filter((t: any) =>
          t.date === nextDate && (t.session || '').toUpperCase().includes('BREAKFAST') && eligibleStudentIds.has(t.studentId)
        );

        const lunchTokens = (allTokens || []).filter((t: any) =>
          t.date === nextDate && (t.session || '').toUpperCase().includes('LUNCH') && eligibleStudentIds.has(t.studentId)
        );

        const totalEligible = dayEligibilities.length;
        const dinnerCount = Math.min(dinnerTokens.length, totalEligible);
        const breakfastCount = Math.min(breakfastTokens.length, totalEligible);
        const lunchCount = Math.min(lunchTokens.length, totalEligible);
        const totalMealsServed = dinnerCount + breakfastCount + lunchCount;
        const maxPossibleMeals = totalEligible * 3;

        const turnoutPercentage = maxPossibleMeals > 0
          ? Math.min(100, Math.round((totalMealsServed / maxPossibleMeals) * 100))
          : 0;

        const kitchenBreakfastCount = (allTokens || []).filter((t: any) =>
          t.date === date && (t.session || '').toUpperCase().includes('BREAKFAST')
        ).length;
        const kitchenLunchCount = (allTokens || []).filter((t: any) =>
          t.date === date && (t.session || '').toUpperCase().includes('LUNCH')
        ).length;
        const kitchenDinnerCount = (allTokens || []).filter((t: any) =>
          t.date === date && (t.session || '').toUpperCase().includes('DINNER')
        ).length;
        const kitchenTotalPlates = kitchenBreakfastCount + kitchenLunchCount + kitchenDinnerCount;

        let cycleStatus: 'Upcoming' | 'In Progress' | 'Completed' | 'No Stay Cohort' = 'Upcoming';
        if (totalEligible === 0 && date !== todayStr) {
          cycleStatus = 'No Stay Cohort';
        } else if (date > todayStr) {
          cycleStatus = 'Upcoming';
        } else if (date === todayStr) {
          cycleStatus = 'In Progress';
        } else if (nextDate === todayStr) {
          cycleStatus = (currentSession === 'BREAKFAST' || currentSession === 'LUNCH')
            ? 'In Progress'
            : 'Completed';
        } else {
          cycleStatus = 'Completed';
        }

        const listStatus: 'Draft' | 'Finalized' | 'No Stay' = list?.status === 'Finalized'
          ? 'Finalized'
          : (list?.status === 'Draft' || totalEligible > 0)
          ? 'Draft'
          : 'No Stay';

        return {
          date,
          nextDate,
          status: listStatus,
          cycleStatus,
          finalizedBy: list?.finalizedBy || null,
          finalizedAt: list?.finalizedAt ? new Date(list.finalizedAt).toLocaleString('en-IN') : null,
          totalEligible,
          dinnerCount,
          breakfastCount,
          lunchCount,
          totalMealsServed,
          totalTokensIssued: totalMealsServed,
          maxPossibleMeals,
          turnoutPercentage,
          kitchenBreakfastCount,
          kitchenLunchCount,
          kitchenDinnerCount,
          kitchenTotalPlates,
        };
      });

      return logs.sort((a, b) => b.date.localeCompare(a.date));
    } catch (error) {
      console.error('Error fetching datewise food logs:', error);
      return [];
    }
  }, ['foodlist', 'foodtokens']);
}

export async function getNightStayBatchAudit(dateInput: string): Promise<NightStayBatchAuditDetails | null> {
  const date = dateInput;
  const nextDate = getNextISTDateString(date);

  return appCache.get(`batch_audit_${date}`, 20, async () => {
    try {
      const [list, eligibilities, dinnerTokens, nextDayTokens] = await Promise.all([
        prisma.dailyFoodList.findUnique({ where: { date } }),
        prisma.dailyFoodEligibility.findMany({
          where: { date },
          include: { student: true },
          orderBy: { studentId: 'asc' },
        }),
        prisma.foodToken.findMany({
          where: {
            date,
            session: { in: ['DINNER', 'Dinner', 'dinner'] },
          },
          include: { student: true },
        }),
        // Breakfast and lunch are served the morning after the list's night.
        prisma.foodToken.findMany({
          where: {
            date: nextDate,
            session: { in: ['BREAKFAST', 'Breakfast', 'breakfast', 'LUNCH', 'Lunch', 'lunch'] },
          },
          include: { student: true },
        }),
      ]);

      if (!list && eligibilities.length === 0 && dinnerTokens.length === 0 && nextDayTokens.length === 0) return null;

      const dinnerMap = new Map<string, any>();
      dinnerTokens.forEach((t: any) => dinnerMap.set(t.studentId, t));

      const breakfastMap = new Map<string, any>();
      const lunchMap = new Map<string, any>();
      nextDayTokens.forEach((t: any) => {
        const sess = (t.session || '').toUpperCase();
        if (sess.includes('BREAKFAST')) breakfastMap.set(t.studentId, t);
        if (sess.includes('LUNCH')) lunchMap.set(t.studentId, t);
      });

      const eligibilityStudentIds = new Set(eligibilities.map((e: any) => e.studentId));

      const students: StudentMealAudit[] = eligibilities.map((e: any) => {
        const dToken = dinnerMap.get(e.studentId);
        const bToken = breakfastMap.get(e.studentId);
        const lToken = lunchMap.get(e.studentId);

        let mealsClaimed = 0;
        if (dToken) mealsClaimed++;
        if (bToken) mealsClaimed++;
        if (lToken) mealsClaimed++;

        return {
          studentId: e.studentId,
          studentName: e.student?.name || e.studentId,
          department: e.student?.department || '—',
          year: e.student?.year || 1,
          dinner: {
            issued: Boolean(dToken),
            tokenNumber: dToken?.tokenNumber,
            time: dToken?.issuedAt ? formatISTTime(dToken.issuedAt) : undefined,
            date: dToken?.date || date,
          },
          breakfast: {
            issued: Boolean(bToken),
            tokenNumber: bToken?.tokenNumber,
            time: bToken?.issuedAt ? formatISTTime(bToken.issuedAt) : undefined,
            date: bToken?.date || nextDate,
          },
          lunch: {
            issued: Boolean(lToken),
            tokenNumber: lToken?.tokenNumber,
            time: lToken?.issuedAt ? formatISTTime(lToken.issuedAt) : undefined,
            date: lToken?.date || nextDate,
          },
          mealsClaimed,
        };
      });

      const extraTokenMap = new Map<string, any>();
      [...dinnerTokens, ...nextDayTokens].forEach((t: any) => {
        if (!eligibilityStudentIds.has(t.studentId) && !extraTokenMap.has(t.studentId)) {
          extraTokenMap.set(t.studentId, t);
        }
      });

      for (const [stId, sampleTok] of extraTokenMap.entries()) {
        const dToken = dinnerMap.get(stId);
        const bToken = breakfastMap.get(stId);
        const lToken = lunchMap.get(stId);

        let mealsClaimed = 0;
        if (dToken) mealsClaimed++;
        if (bToken) mealsClaimed++;
        if (lToken) mealsClaimed++;

        students.push({
          studentId: stId,
          studentName: sampleTok.student?.name || stId,
          department: sampleTok.student?.department || '—',
          year: sampleTok.student?.year || 1,
          dinner: {
            issued: Boolean(dToken),
            tokenNumber: dToken?.tokenNumber,
            time: dToken?.issuedAt ? formatISTTime(dToken.issuedAt) : undefined,
            date: dToken?.date || date,
          },
          breakfast: {
            issued: Boolean(bToken),
            tokenNumber: bToken?.tokenNumber,
            time: bToken?.issuedAt ? formatISTTime(bToken.issuedAt) : undefined,
            date: bToken?.date || nextDate,
          },
          lunch: {
            issued: Boolean(lToken),
            tokenNumber: lToken?.tokenNumber,
            time: lToken?.issuedAt ? formatISTTime(lToken.issuedAt) : undefined,
            date: lToken?.date || nextDate,
          },
          mealsClaimed,
        });
      }

      students.sort((a, b) => a.studentId.localeCompare(b.studentId));

      const todayStr = getTodayISTDateString();
      const currentSession = getMealSession();
      let cycleStatus = 'Upcoming';
      if (date > todayStr) {
        cycleStatus = 'Upcoming';
      } else if (date === todayStr) {
        cycleStatus = currentSession === 'DINNER' ? 'In Progress (Dinner Active)' : 'Upcoming (Tonight)';
      } else if (nextDate === todayStr) {
        if (currentSession === 'BREAKFAST') cycleStatus = 'In Progress (Breakfast Active)';
        else if (currentSession === 'LUNCH') cycleStatus = 'In Progress (Lunch Active)';
        else cycleStatus = 'Cycle Completed';
      } else {
        cycleStatus = 'Completed';
      }

      const totalEligible = eligibilities.length;
      const dinnerCount = dinnerTokens.length;
      const breakfastCount = breakfastMap.size;
      const lunchCount = lunchMap.size;
      const totalMealsServed = dinnerCount + breakfastCount + lunchCount;
      const maxPossibleMeals = totalEligible * 3;
      const turnoutPercentage = maxPossibleMeals > 0
        ? Math.min(100, Math.round((totalMealsServed / maxPossibleMeals) * 100))
        : 0;

      return {
        date,
        nextDate,
        status: list?.status === 'Finalized' ? 'Finalized' : 'Draft',
        cycleStatus,
        totalEligible,
        dinnerCount,
        breakfastCount,
        lunchCount,
        totalMealsServed,
        maxPossibleMeals,
        turnoutPercentage,
        students,
      };
    } catch (err) {
      console.error('Error fetching night stay batch audit:', err);
      return null;
    }
  });
}
