export type ValidationResult<T = string> =
  | { valid: true; value: T }
  | { valid: false; error: string };

/** Strips non-digits and clamps phone inputs to at most 10 characters. */
export function sanitizePhoneInput(value: string): string {
  return value.replace(/\D/g, "").slice(0, 10);
}

export function validateName(raw: string | null | undefined, label = "Full Name"): ValidationResult<string> {
  const value = (raw ?? "").trim();
  if (!value) return { valid: false, error: `${label} is required.` };
  if (value.length < 2 || value.length > 80) {
    return { valid: false, error: `${label} must be between 2 and 80 characters.` };
  }
  if (!/^[A-Za-z][A-Za-z\s.'-]{1,79}$/.test(value)) {
    return {
      valid: false,
      error: `${label} must start with a letter and contain only letters, spaces, dots, apostrophes, or hyphens.`,
    };
  }
  return { valid: true, value };
}

export function validatePhone(
  raw: string | null | undefined,
  options?: { required?: boolean; label?: string }
): ValidationResult<string | null> {
  const label = options?.label || "Phone number";
  const value = (raw ?? "").trim();
  if (!value) {
    if (options?.required) return { valid: false, error: `${label} is required.` };
    return { valid: true, value: null };
  }
  if (!/^\d{10}$/.test(value)) {
    return { valid: false, error: `${label} must be exactly 10 digits (numbers only).` };
  }
  return { valid: true, value };
}

export function validateEmail(raw: string | null | undefined, label = "Email address"): ValidationResult<string> {
  const value = (raw ?? "").trim().toLowerCase();
  if (!value) return { valid: false, error: `${label} is required.` };
  if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(value)) {
    return { valid: false, error: `Please enter a valid ${label.toLowerCase()}.` };
  }
  return { valid: true, value };
}

export function suggestMentorEmail(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/^(dr|mr|mrs|ms|prof)\.?\s+/i, "")
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "");
  return cleaned ? `${cleaned}@sairam.edu.in` : "";
}

export function validateMentorEmail(raw: string | null | undefined, label = "Mentor email"): ValidationResult<string> {
  const base = validateEmail(raw, label);
  if (!base.valid) return base;
  if (!/^[a-z0-9._-]+@sairam\.edu\.in$/.test(base.value)) {
    return { valid: false, error: "Mentor email must be in the format name@sairam.edu.in." };
  }
  return base;
}

export function validatePassword(raw: string | null | undefined, label = "Password"): ValidationResult<string> {
  const value = raw ?? "";
  if (!value) return { valid: false, error: `${label} is required.` };
  if (value.length < 8 || value.length > 64) {
    return { valid: false, error: `${label} must be between 8 and 64 characters.` };
  }
  if (/\s/.test(value)) {
    return { valid: false, error: `${label} cannot contain spaces.` };
  }
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) {
    return { valid: false, error: `${label} must include at least one letter and one number.` };
  }
  return { valid: true, value };
}

export function validateRegNo(raw: string | null | undefined, label = "Student ID"): ValidationResult<string> {
  const value = (raw ?? "").trim().toUpperCase();
  if (!value) return { valid: false, error: `${label} is required.` };
  if (!/^(SEC|SIT)\d{2}[A-Za-z]{2}\d{3}$/.test(value)) {
    return {
      valid: false,
      error: "Invalid ID",
    };
  }
  return { valid: true, value };
}

export function validateStudentIdForCollege(
  regNo: string,
  collegeName: string | null | undefined
): ValidationResult<string> {
  const value = regNo.trim().toUpperCase();
  const college = (collegeName ?? "").trim().toLowerCase();
  if (!college) return { valid: true, value };

  const requiresSit = college.includes("institute of technology") || /\bsit\b/.test(college);
  const requiresSec = college.includes("engineering college") || /\bsec\b/.test(college);

  if (requiresSit && !value.startsWith("SIT")) {
    return { valid: false, error: "Invalid ID for selected college." };
  }
  if (requiresSec && !value.startsWith("SEC")) {
    return { valid: false, error: "Invalid ID for selected college." };
  }
  return { valid: true, value };
}

export function validateUniversityRollNo(
  raw: string | null | undefined,
  options?: { required?: boolean }
): ValidationResult<string | null> {
  const value = (raw ?? "").trim();
  if (!value) {
    if (options?.required) return { valid: false, error: "University Register Number is required." };
    return { valid: true, value: null };
  }
  if (!/^\d{16}$/.test(value)) {
    return { valid: false, error: "University Register Number must be exactly 16 digits." };
  }
  return { valid: true, value };
}

export interface StudentUniqueComparable {
  id: string;
  regno?: string | null;
  enrollmentId?: string | null;
  universityRollNo?: string | null;
  email?: string | null;
  phone?: string | null;
}

export function findStudentDuplicateError(
  existingStudents: StudentUniqueComparable[],
  candidate: {
    regNo?: string | null;
    universityRollNo?: string | null;
    email?: string | null;
    phone?: string | null;
  },
  excludeStudentId?: string
): string | null {
  const normReg = (candidate.regNo ?? "").trim().toLowerCase();
  const normRoll = (candidate.universityRollNo ?? "").trim();
  const normEmail = (candidate.email ?? "").trim().toLowerCase();
  const normPhone = (candidate.phone ?? "").trim();

  for (const s of existingStudents) {
    if (excludeStudentId && s.id === excludeStudentId) continue;
    const sReg = (s.regno || s.enrollmentId || "").trim().toLowerCase();
    if (normReg && sReg === normReg) {
      return "A student with this Student ID already exists.";
    }
    if (normRoll && (s.universityRollNo ?? "").trim() === normRoll) {
      return "A student with this University Register Number already exists.";
    }
    if (normEmail && (s.email ?? "").trim().toLowerCase() === normEmail) {
      return "A student with this Email address already exists.";
    }
    if (normPhone && (s.phone ?? "").trim() === normPhone) {
      return "A student with this Phone number already exists.";
    }
  }
  return null;
}
