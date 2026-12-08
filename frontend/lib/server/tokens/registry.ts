import 'server-only';
import type { Role } from '../auth';
import * as students from './studentActions';
import * as foodList from './foodListActions';
import * as tokens from './tokenActions';
import * as reports from './reportActions';

/**
 * The food-token operations the screens may call, and who may call each one.
 * Everything not listed here is unreachable from the browser.
 */
const STAFF: Role[] = ['ADMIN', 'TOKEN'];
const DESK: Role[] = ['ADMIN', 'TOKEN', 'COUNTER'];
const ADMIN_ONLY: Role[] = ['ADMIN'];

type Action = { run: (...args: any[]) => Promise<unknown>; roles: Role[] };

export const ACTIONS = {
  // Members and dashboard
  getStudents: { run: students.getStudents, roles: STAFF },
  getStudentById: { run: students.getStudentById, roles: STAFF },
  createStudent: { run: students.createStudent, roles: STAFF },
  createIntern: { run: students.createIntern, roles: STAFF },
  updateStudent: { run: students.updateStudent, roles: STAFF },
  deleteStudent: { run: students.deleteStudent, roles: STAFF },
  getDashboardStats: { run: students.getDashboardStats, roles: STAFF },
  getDashboardBundle: { run: students.getDashboardBundle, roles: STAFF },
  getStudentsBundle: { run: students.getStudentsBundle, roles: STAFF },

  // Daily food lists
  getDailyFoodList: { run: foodList.getDailyFoodList, roles: DESK },
  getLetterMealSessionCounts: { run: foodList.getLetterMealSessionCounts, roles: STAFF },
  scanStudentIntoDailyFoodList: { run: foodList.scanStudentIntoDailyFoodList, roles: STAFF },
  addStudentToDailyList: { run: foodList.addStudentToDailyList, roles: STAFF },
  addBulkStudentsToDailyList: { run: foodList.addBulkStudentsToDailyList, roles: STAFF },
  removeStudentFromDailyList: { run: foodList.removeStudentFromDailyList, roles: STAFF },
  finalizeFoodList: { run: foodList.finalizeFoodList, roles: STAFF },
  reopenFoodList: { run: foodList.reopenFoodList, roles: STAFF },
  deleteEmptyFoodList: { run: foodList.deleteEmptyFoodList, roles: ADMIN_ONLY },
  getDatewiseFoodLogs: { run: foodList.getDatewiseFoodLogs, roles: STAFF },
  getNightStayBatchAudit: { run: foodList.getNightStayBatchAudit, roles: STAFF },

  // Tokens (the shared counter login may verify, issue and print)
  verifyStudentScan: { run: tokens.verifyStudentScan, roles: DESK },
  issueFoodToken: { run: tokens.issueFoodToken, roles: DESK },
  printTokenReceipt: { run: tokens.printTokenReceipt, roles: DESK },
  getAutoPrintSessionList: { run: tokens.getAutoPrintSessionList, roles: DESK },
  getFoodTokens: { run: tokens.getFoodTokens, roles: DESK },
  resetTestTokens: { run: tokens.resetTestTokens, roles: ADMIN_ONLY },

  // Reports
  getReport: { run: reports.getReport, roles: STAFF },
  getStudentHistory: { run: reports.getStudentHistory, roles: STAFF },
} satisfies Record<string, Action>;

export type ActionName = keyof typeof ACTIONS;

export function isActionName(name: string): name is ActionName {
  return Object.prototype.hasOwnProperty.call(ACTIONS, name);
}
