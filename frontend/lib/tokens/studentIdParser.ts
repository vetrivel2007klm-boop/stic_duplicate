/**
 * Student ID parser.
 *
 * ID format:  SIT 20 CS 025
 *             │   │  │  └─ serial number
 *             │   │  └──── department code      (DEPARTMENT_CODES)
 *             │   └─────── joining year (20 → 2020)
 *             └─────────── college code         (COLLEGE_CODES)
 *
 * Email is always <id in lowercase>@sairamtap.edu.in
 */

import { normalizeDepartmentName } from '@/lib/tokens/departmentUtils';

export const STUDENT_EMAIL_DOMAIN = 'sairamtap.edu.in';

/** Course length in years for the Bachelor (B.E. / B.Tech) programmes. */
export const BACHELOR_DURATION_YEARS = 4;

/** Course length in years for the Master (M.E.) programmes. */
export const MASTER_DURATION_YEARS = 2;

/** Month (0-based) in which a new academic year starts. June = 5. */
const ACADEMIC_YEAR_START_MONTH = 5;

/** College prefix → college name. Add new colleges here. */
export const COLLEGE_CODES: Record<string, string> = {
  SIT: 'Sri Sairam Institute of Technology',
  SEC: 'Sri Sairam Engineering College',
};

/**
 * Department code in the ID → department name.
 * Names must match those in departmentUtils.ts (they are passed through
 * normalizeDepartmentName). Add / correct codes here.
 */
export const DEPARTMENT_CODES: Record<string, string> = {
  CS: 'Computer Science and Engineering',
  EC: 'Electronics and Communication Engineering',
  EE: 'Electrical and Electronics Engineering',
  EI: 'Electronics and Instrumentation Engineering',
  ME: 'Mechanical Engineering',
  CE: 'Civil Engineering',
  IT: 'Information Technology (B.Tech)',
  AD: 'Artificial Intelligence and Data Science (B.Tech)',
  AM: 'Computer Science and Engineering (Artificial Intelligence and Machine Learning)',
  CY: 'Computer Science and Engineering (Cyber Security)',
  IO: 'Computer Science and Engineering (Internet of Things)',
  CB: 'Computer Science and Business Systems (B.Tech)',
  MT: 'Mechatronics Engineering',
  CC: 'Computer and Communication Engineering',
};

/**
 * Department code in the ID -> department name, for M.E. students (SECP24ES01).
 * Only codes confirmed from real IDs are listed; others are chosen by hand in the form.
 */
export const MASTER_DEPARTMENT_CODES: Record<string, string> = {
  ES: 'Embedded System Technologies (M.E.)',
};

/**
 * B.E. students have a 3-letter prefix (SIT23CS108); M.E. students have a 4-letter prefix, the college
 * code plus P (SECP24ES01).
 */
const ID_PATTERN = /^([A-Z]{3})(P?)(\d{2})([A-Z]{2})(\d+)$/;

export interface ParsedStudentId {
  collegeCode: string;
  collegeName?: string;
  /** M.E. (4-letter prefix, e.g. SECP) or B.E. / B.Tech (3-letter prefix). */
  courseType: 'Bachelor' | 'Master';
  joinYear: number;
  deptCode: string;
  /** Undefined when the department code is not in DEPARTMENT_CODES. */
  department?: string;
  serial: string;
  /** Current year of study (1..4 for Bachelor, 1..2 for Master, when inCurrentBatches). */
  year: number;
  /** True only for the batches currently studying: joined within the course length (4 years Bachelor, 2 years Master). */
  inCurrentBatches: boolean;
  /** Why the ID is outside the current batches, if it is. */
  batchIssue?: 'graduated' | 'future';
  email: string;
}

/** Calendar year in which the current academic year (June–May) began. */
export function academicYearStart(now: Date = new Date()): number {
  return now.getMonth() >= ACADEMIC_YEAR_START_MONTH ? now.getFullYear() : now.getFullYear() - 1;
}

export function studentEmailFromId(id: string): string {
  return `${id.trim().toLowerCase()}@${STUDENT_EMAIL_DOMAIN}`;
}

/** Returns null while the ID does not (yet) match the expected format. */
export function parseStudentId(rawId: string, now: Date = new Date()): ParsedStudentId | null {
  const id = rawId.trim().toUpperCase();
  const m = ID_PATTERN.exec(id);
  if (!m) return null;

  const [, collegeCode, postgrad, yy, deptCode, serial] = m;
  const courseType = postgrad ? 'Master' : 'Bachelor';
  const duration = courseType === 'Master' ? MASTER_DURATION_YEARS : BACHELOR_DURATION_YEARS;
  const joinYear = 2000 + Number(yy);
  const rawYear = academicYearStart(now) - joinYear + 1;
  const deptName = (courseType === 'Master' ? MASTER_DEPARTMENT_CODES : DEPARTMENT_CODES)[deptCode];

  return {
    collegeCode,
    collegeName: COLLEGE_CODES[collegeCode],
    courseType,
    joinYear,
    deptCode,
    department: deptName ? normalizeDepartmentName(deptName) : undefined,
    serial,
    year: Math.min(Math.max(rawYear, 1), duration),
    inCurrentBatches: rawYear >= 1 && rawYear <= duration,
    batchIssue: rawYear > duration ? 'graduated' : rawYear < 1 ? 'future' : undefined,
    email: studentEmailFromId(id),
  };
}
