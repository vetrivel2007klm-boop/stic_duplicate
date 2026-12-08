import 'server-only';
import { prisma } from '../db';
import { normalizeDepartmentName } from '@/lib/tokens/departmentUtils';
import { formatISTTime } from '@/lib/tokens/timeUtils';

export interface ReportFilters {
  from: string; // YYYY-MM-DD
  to: string; // YYYY-MM-DD
  department?: string;
  session?: 'BREAKFAST' | 'LUNCH' | 'DINNER' | '';
}

export interface DailyRow {
  date: string;
  eligible: number;
  breakfast: number;
  lunch: number;
  dinner: number;
  totalTokens: number;
  /** Eligible members who have no Dinner token on this date. */
  noDinnerToken: number;
  listStatus: 'Draft' | 'Finalized' | '—';
}

export interface ReportData {
  daily: DailyRow[];
  totals: { eligible: number; tokens: number; breakfast: number; lunch: number; dinner: number; noDinnerToken: number };
  departments: string[];
}

interface EligRow { date: string; studentId: string; student?: { department?: string | null } | null }
interface TokRow { date: string; studentId: string; session: string; student?: { department?: string | null } | null }

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function getReport(filters: ReportFilters): Promise<ReportData> {
  const { from, to } = filters;
  const empty: ReportData = {
    daily: [],
    totals: { eligible: 0, tokens: 0, breakfast: 0, lunch: 0, dinner: 0, noDinnerToken: 0 },
    departments: [],
  };
  if (!DATE_RE.test(from) || !DATE_RE.test(to) || from > to) return empty;

  const deptFilter = filters.department ? normalizeDepartmentName(filters.department) : undefined;
  const sessionFilter = filters.session || undefined;

  const [eligibilitiesRaw, tokensRaw, listsRaw] = await Promise.all([
    prisma.dailyFoodEligibility.findMany({
      where: { date: { gte: from, lte: to } },
      include: { student: { select: { department: true } } },
    }),
    prisma.foodToken.findMany({
      where: { date: { gte: from, lte: to } },
      include: { student: { select: { department: true } } },
    }),
    prisma.dailyFoodList.findMany({ where: { date: { gte: from, lte: to } }, select: { date: true, status: true } }),
  ]);

  const eligibilities = eligibilitiesRaw as EligRow[];
  const tokens = tokensRaw as TokRow[];
  const lists = listsRaw as { date: string; status: string }[];

  const deptOf = (s?: { department?: string | null } | null) => normalizeDepartmentName(s?.department);
  const departments = Array.from(new Set([...eligibilities.map(e => deptOf(e.student)), ...tokens.map(t => deptOf(t.student))])).sort();

  const elig = eligibilities.filter(e => !deptFilter || deptOf(e.student) === deptFilter);
  const toks = tokens.filter(
    t =>
      (!deptFilter || deptOf(t.student) === deptFilter) &&
      (!sessionFilter || t.session.toUpperCase() === sessionFilter),
  );

  const listStatus = new Map<string, 'Draft' | 'Finalized'>(lists.map(l => [l.date, l.status === 'Finalized' ? 'Finalized' : 'Draft']));
  const dates = Array.from(new Set([...elig.map(e => e.date), ...toks.map(t => t.date)])).sort().reverse();

  const daily: DailyRow[] = dates.map(date => {
    const e = elig.filter(x => x.date === date);
    const t = toks.filter(x => x.date === date);
    const count = (s: string) => t.filter(x => x.session.toUpperCase() === s).length;
    const dinnerIds = new Set(t.filter(x => x.session.toUpperCase() === 'DINNER').map(x => x.studentId));
    return {
      date,
      eligible: e.length,
      breakfast: count('BREAKFAST'),
      lunch: count('LUNCH'),
      dinner: count('DINNER'),
      totalTokens: t.length,
      noDinnerToken: e.filter(x => !dinnerIds.has(x.studentId)).length,
      listStatus: listStatus.get(date) ?? '—',
    };
  });

  const sum = (f: (d: DailyRow) => number) => daily.reduce((a, d) => a + f(d), 0);

  return {
    daily,
    totals: {
      eligible: sum(d => d.eligible),
      tokens: sum(d => d.totalTokens),
      breakfast: sum(d => d.breakfast),
      lunch: sum(d => d.lunch),
      dinner: sum(d => d.dinner),
      noDinnerToken: sum(d => d.noDinnerToken),
    },
    departments,
  };
}

export interface StudentHistory {
  found: boolean;
  message?: string;
  student?: { id: string; name: string; department: string; year: number; category: string };
  listDates: string[];
  tokens: { date: string; session: string; tokenNumber: string; time: string }[];
}

export async function getStudentHistory(query: string): Promise<StudentHistory> {
  const q = (query || '').trim();
  if (!q) return { found: false, message: 'Enter a roll number or name.', listDates: [], tokens: [] };

  const student =
    (await prisma.foodMember.findUnique({ where: { id: q.toUpperCase() } })) ||
    (await prisma.foodMember.findFirst({
      where: { OR: [{ name: { contains: q, mode: 'insensitive' } }, { id: { endsWith: q.toUpperCase() } }] },
    }));

  if (!student) return { found: false, message: `No member found for "${q}".`, listDates: [], tokens: [] };

  const [listsRaw, tokensRaw] = await Promise.all([
    prisma.dailyFoodEligibility.findMany({ where: { studentId: student.id }, select: { date: true }, orderBy: { date: 'desc' } }),
    prisma.foodToken.findMany({ where: { studentId: student.id }, orderBy: { issuedAt: 'desc' } }),
  ]);

  const lists = listsRaw as { date: string }[];
  const tokens = tokensRaw as { date: string; session: string; tokenNumber: string; issuedAt: Date }[];

  return {
    found: true,
    student: {
      id: student.id,
      name: student.name,
      department: normalizeDepartmentName(student.department),
      year: student.year,
      category: student.category,
    },
    listDates: lists.map(l => l.date),
    tokens: tokens.map(t => ({ date: t.date, session: t.session, tokenNumber: t.tokenNumber, time: formatISTTime(t.issuedAt) })),
  };
}
