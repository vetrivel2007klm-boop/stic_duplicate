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
  "electronics & instrumentation engineering": "EIE",
  "electronics and instrumentation engineering": "EIE",
  "eie": "EIE",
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
  "big data analytics (m.e.)": "BDA (M.E.)",
  "cad/cam engineering (m.e.)": "CAD/CAM (M.E.)",
  "communication systems (m.e.)": "COMM (M.E.)",
  "computer science and engineering (m.e.)": "CSE (M.E.)",
  "power electronics and drives (m.e.)": "PED (M.E.)",
  "industrial safety engineering (m.e.)": "ISE (M.E.)",
  "embedded system technologies (m.e.)": "EST (M.E.)",
  "computer science and engineering with specialization in networks (m.e.)": "CSE-NW (M.E.)",
  "defence technology (m.e.)": "DEF (M.E.)",
  "master of business administration (mba)": "MBA",
  "computer science and engineering (5 years integrated)": "CSE (Int.)",
  "integrated & postgraduate programs (m.e. / m.tech)": "PG",
  "foundational engineering department": "FED",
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

/** Computes inclusive calendar days between two dates (defaults to 15 when dates are missing). */
export function calculateInternshipDays(
  startDate?: Date | string | null,
  endDate?: Date | string | null,
  explicitDays?: number | null
): number {
  if (typeof explicitDays === "number" && Number.isFinite(explicitDays) && explicitDays > 0) {
    return Math.round(explicitDays);
  }
  if (!startDate || !endDate) return 15;
  const parse = (v: Date | string) => {
    if (v instanceof Date) return new Date(v.getFullYear(), v.getMonth(), v.getDate());
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v).trim());
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(v);
  };
  const s = parse(startDate);
  const e = parse(endDate);
  if (isNaN(s.getTime()) || isNaN(e.getTime())) return 15;
  const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  return diff > 0 ? diff : 15;
}
