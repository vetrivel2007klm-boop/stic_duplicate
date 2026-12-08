'use client';

/**
 * Browser-side entry points to the food-token operations. Each export has exactly the signature of the
 * server function of the same name, and calls it through the authenticated /api/tokens/rpc endpoint.
 */
import type { ActionName, ACTIONS } from '@/lib/server/tokens/registry';
import { apiUrl } from '@/lib/apiConfig';

type Actions = { [K in ActionName]: (typeof ACTIONS)[K]['run'] };

export class TokenApiError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
  }
}

export function authHeaders(): Record<string, string> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function handleExpiredSession(status: number) {
  if (status === 401 && typeof window !== 'undefined') {
    localStorage.removeItem('token');
    localStorage.removeItem('role');
    window.location.href = '/login';
  }
}

/** fetch with the signed-in user's token attached. */
export async function tokenFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(apiUrl(input), { ...init, headers: { ...authHeaders(), ...(init.headers as Record<string, string> | undefined) } });
  handleExpiredSession(response.status);
  return response;
}

async function call(name: string, args: unknown[]): Promise<unknown> {
  const response = await tokenFetch(`/api/tokens/rpc/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ args }),
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const detail =
      payload && typeof payload === 'object' && 'detail' in payload && typeof payload.detail === 'string'
        ? payload.detail
        : `Request failed (HTTP ${response.status})`;
    throw new TokenApiError(response.status, detail);
  }
  return (payload as { result: unknown }).result;
}

function rpc<K extends ActionName>(name: K): Actions[K] {
  return ((...args: unknown[]) => call(name, args)) as unknown as Actions[K];
}

/** Downloads a protected file (CSV exports) with the auth header, since a plain link cannot send it. */
export async function downloadFile(url: string, fallbackName: string): Promise<void> {
  const response = await tokenFetch(url);
  if (!response.ok) throw new TokenApiError(response.status, 'Export failed.');
  const disposition = response.headers.get('content-disposition') || '';
  const name = /filename="?([^";]+)"?/.exec(disposition)?.[1] || fallbackName;
  const blob = await response.blob();
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(href);
}

export interface StaffSessionUser {
  id: string;
  name: string;
  email: string;
  role: string;
}

/** The signed-in user, as stored in the browser at login. */
export async function getStaffSession(): Promise<{ isAuthenticated: boolean; user: StaffSessionUser | null }> {
  if (typeof window === 'undefined' || !localStorage.getItem('token')) return { isAuthenticated: false, user: null };
  try {
    const stored = JSON.parse(localStorage.getItem('user') || 'null') as { id?: string; email?: string; name?: string; role?: string } | null;
    const email = stored?.email || '';
    const name = localStorage.getItem('studentName') || stored?.name || email || 'Staff';
    return { isAuthenticated: true, user: { id: stored?.id || '', name, email, role: localStorage.getItem('role') || stored?.role || '' } };
  } catch {
    return { isAuthenticated: true, user: null };
  }
}

export const getStudents = rpc('getStudents');
export const getStudentById = rpc('getStudentById');
export const createStudent = rpc('createStudent');
export const createIntern = rpc('createIntern');
export const updateStudent = rpc('updateStudent');
export const deleteStudent = rpc('deleteStudent');
export const getDashboardStats = rpc('getDashboardStats');
export const getDashboardBundle = rpc('getDashboardBundle');
export const getStudentsBundle = rpc('getStudentsBundle');

export const getDailyFoodList = rpc('getDailyFoodList');
export const getLetterMealSessionCounts = rpc('getLetterMealSessionCounts');
export const scanStudentIntoDailyFoodList = rpc('scanStudentIntoDailyFoodList');
export const addStudentToDailyList = rpc('addStudentToDailyList');
export const addBulkStudentsToDailyList = rpc('addBulkStudentsToDailyList');
export const removeStudentFromDailyList = rpc('removeStudentFromDailyList');
export const finalizeFoodList = rpc('finalizeFoodList');
export const reopenFoodList = rpc('reopenFoodList');
export const deleteEmptyFoodList = rpc('deleteEmptyFoodList');
export const getDatewiseFoodLogs = rpc('getDatewiseFoodLogs');
export const getNightStayBatchAudit = rpc('getNightStayBatchAudit');

export const verifyStudentScan = rpc('verifyStudentScan');
export const issueFoodToken = rpc('issueFoodToken');
export const printTokenReceipt = rpc('printTokenReceipt');
export const getAutoPrintSessionList = rpc('getAutoPrintSessionList');
export const getFoodTokens = rpc('getFoodTokens');
export const resetTestTokens = rpc('resetTestTokens');

export const getReport = rpc('getReport');
export const getStudentHistory = rpc('getStudentHistory');

export type {
  StudentRecord,
  DashboardBundleData,
  StudentsBundleData,
} from '@/lib/server/tokens/studentActions';
export type { FoodListEntry, FoodListDetails, LetterMealCounts, DatewiseLogSummary, StudentMealAudit, NightStayBatchAuditDetails } from '@/lib/server/tokens/foodListActions';
export type { IssueTokenResult, VerificationResult } from '@/lib/server/tokens/tokenActions';
export type { ReportFilters, DailyRow, ReportData, StudentHistory } from '@/lib/server/tokens/reportActions';
