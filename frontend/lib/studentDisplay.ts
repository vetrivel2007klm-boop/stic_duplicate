const DEPARTMENT_SHORT_MAP: Record<string, string> = {
  "computer science & engineering": "CSE",
  "computer science and engineering": "CSE",
  "cse": "CSE",
  "electronics & communication engineering": "ECE",
  "electronics and communication engineering": "ECE",
  "ece": "ECE",
  "information technology": "IT",
  "information technology (b.tech)": "IT",
  "it": "IT",
  "artificial intelligence & data science": "AI&DS",
  "artificial intelligence and data science": "AI&DS",
  "artificial intelligence and data science (b.tech)": "AI&DS",
  "ai&ds": "AI&DS",
  "aids": "AI&DS",
  "electrical & electronics engineering": "EEE",
  "electrical and electronics engineering": "EEE",
  "eee": "EEE",
  "electronics & instrumentation engineering": "I&E",
  "electronics and instrumentation engineering": "I&E",
  "instrumentation and electronics engineering": "I&E",
  "eie": "I&E",
  "i&e": "I&E",
  "mechanical engineering": "MECH",
  "mech": "MECH",
  "mechatronics engineering": "MTRX",
  "mtrx": "MTRX",
  "civil engineering": "CIVIL",
  "civil": "CIVIL",
  "computer science & business systems": "CSBS",
  "computer science and business systems": "CSBS",
  "computer science and business systems (b.tech)": "CSBS",
  "csbs": "CSBS",
  "computer & communication engineering": "CCE",
  "computer and communication engineering": "CCE",
  "cce": "CCE",
  "computer science and engineering (artificial intelligence and machine learning)": "AIML",
  "aiml": "AIML",
  "computer science and engineering (cyber security)": "CYBER",
  "cyber": "CYBER",
  "computer science and engineering (internet of things)": "IOT",
  "iot": "IOT",
  "m.tech. computer science and engineering (5 years integrated)": "M.Tech CSE",
  "computer science and engineering (5 years integrated)": "M.Tech CSE",
  "m.tech cse": "M.Tech CSE",
  "master of business administration (mba)": "MBA",
  "mba": "MBA",
};

/** Converts full department names (e.g. "Computer Science & Engineering") to short codes like "CSE". */
export function formatDepartmentShort(dept?: string | null): string {
  if (!dept) return "";
  const trimmed = dept.trim();
  if (!trimmed) return "";
  const mapped = DEPARTMENT_SHORT_MAP[trimmed.toLowerCase()];
  if (mapped) return mapped;

  // For unrecognized multi-word department names, build an uppercase acronym (ignoring conjunctions).
  const words = trimmed
    .split(/[\s/&,-]+/)
    .filter((w) => w && !["and", "of", "in", "for", "the"].includes(w.toLowerCase()));
  if (words.length >= 2 && trimmed.length > 10) {
    return words.map((w) => w[0].toUpperCase()).join("");
  }
  return trimmed;
}

const ROMAN_YEAR_MAP: Record<string, string> = {
  "1": "I Year",
  "1st": "I Year",
  "1st year": "I Year",
  "i": "I Year",
  "i year": "I Year",
  "first year": "I Year",
  "2": "II Year",
  "2nd": "II Year",
  "2nd year": "II Year",
  "ii": "II Year",
  "ii year": "II Year",
  "second year": "II Year",
  "3": "III Year",
  "3rd": "III Year",
  "3rd year": "III Year",
  "iii": "III Year",
  "iii year": "III Year",
  "third year": "III Year",
  "4": "IV Year",
  "4th": "IV Year",
  "4th year": "IV Year",
  "iv": "IV Year",
  "iv year": "IV Year",
  "fourth year": "IV Year",
  "final year": "IV Year",
  "pg": "PG",
  "postgraduate": "PG",
};

/** Normalizes year values such as "3rd Year" or "3" into Roman format ("III Year"). */
export function toRomanYear(year?: string | null): string {
  if (!year) return "III Year";
  const trimmed = year.trim();
  if (!trimmed) return "III Year";
  return ROMAN_YEAR_MAP[trimmed.toLowerCase()] || trimmed;
}

function parseDateUtc(v: Date | string): Date {
  if (v instanceof Date) {
    return new Date(Date.UTC(v.getUTCFullYear(), v.getUTCMonth(), v.getUTCDate()));
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v).trim());
  if (m) {
    return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  }
  const parsed = new Date(v);
  return Number.isNaN(parsed.getTime())
    ? parsed
    : new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));
}

function formatUtcYmd(dt: Date): string {
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

/**
 * Adds N working days (Mon-Fri, excluding Saturday and Sunday) starting inclusively from startDate.
 * Example: 15 working days from Tuesday Dec 8 skips Sat/Sun weekends and ends on Monday Dec 28.
 */
export function addInternshipWorkingDays(startDate: Date | string, workingDays: number): string {
  const s = parseDateUtc(startDate);
  if (Number.isNaN(s.getTime())) {
    return typeof startDate === "string" ? startDate : "";
  }
  const target = Number.isFinite(workingDays) && workingDays > 0 ? Math.round(workingDays) : 15;
  const cursor = new Date(s.getTime());
  let counted = 0;

  while (true) {
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) {
      counted++;
      if (counted >= target) break;
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return formatUtcYmd(cursor);
}

/** Date wrapper around addInternshipWorkingDays for server-side DB writes. */
export function addInternshipWorkingDaysDate(startDate: Date | string, workingDays: number): Date {
  return new Date(addInternshipWorkingDays(startDate, workingDays));
}

/** Computes inclusive working days (Mon-Fri, excluding Saturday & Sunday) between two dates. */
export function calculateInternshipDays(
  startDate?: Date | string | null,
  endDate?: Date | string | null,
  explicitDays?: number | null
): number {
  if (typeof explicitDays === "number" && Number.isFinite(explicitDays) && explicitDays > 0) {
    return Math.round(explicitDays);
  }
  if (!startDate || !endDate) return 15;
  const s = parseDateUtc(startDate);
  const e = parseDateUtc(endDate);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) return 15;

  let working = 0;
  const cursor = new Date(s.getTime());
  while (cursor <= e) {
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) {
      working++;
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return working > 0 ? working : 15;
}
