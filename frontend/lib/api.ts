import { Student, AttendanceLog, Project, ProjectStudent, InternshipRecord, StudentSearchResult } from "./types";

import { Mentor } from "@/lib/types";
import { API_BASE, apiUrl } from "@/lib/apiConfig";
const API_REQUEST_TIMEOUT_MS = 45_000;
const nativeFetch = globalThis.fetch.bind(globalThis);

export const DB_UPDATED_EVENT = "stic-db-updated";
const SWR_STORAGE_PREFIX = "stic_swr:";
const getResponseCache = new Map<string, { expiresAt: number; data: unknown }>();
const inFlightGetRequests = new Map<string, Promise<unknown>>();
let verifiedTokenCache: { token: string; expiresAt: number } | null = null;
let inFlightVerifyToken: { token: string; promise: Promise<boolean> } | null = null;

export function isTokenUnexpiredLocally(): boolean {
  if (typeof window === "undefined") return false;
  const token = localStorage.getItem("token");
  if (!token) return false;
  try {
    const part = token.split(".")[1];
    if (!part) return false;
    const decoded = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/"))) as { exp?: number };
    if (typeof decoded.exp === "number" && decoded.exp * 1000 <= Date.now()) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function clearClientSessionCache() {
  getResponseCache.clear();
  inFlightGetRequests.clear();
  verifiedTokenCache = null;
  inFlightVerifyToken = null;
  if (typeof window !== "undefined") {
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < sessionStorage.length; i++) {
        const key = sessionStorage.key(i);
        if (key && key.startsWith(SWR_STORAGE_PREFIX)) toRemove.push(key);
      }
      toRemove.forEach((k) => sessionStorage.removeItem(k));
    } catch {
      // Ignore storage errors in restricted contexts.
    }
  }
}

function cacheScopeKey(key: string): string {
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
  return `${token ? token.slice(-12) : "anon"}:${key}`;
}

export function peekCachedGet<T>(key: string): T | null {
  const scoped = cacheScopeKey(key);
  const mem = getResponseCache.get(scoped);
  if (mem) return mem.data as T;
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(`${SWR_STORAGE_PREFIX}${scoped}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { expiresAt: number; data: T };
    if (parsed && "data" in parsed) {
      getResponseCache.set(scoped, { expiresAt: parsed.expiresAt || 0, data: parsed.data });
      return parsed.data;
    }
  } catch {
    // Ignore corrupt snapshot.
  }
  return null;
}

export function setCachedGet<T>(key: string, data: T, ttlMs = 30_000): void {
  const scoped = cacheScopeKey(key);
  const entry = { expiresAt: Date.now() + ttlMs, data };
  getResponseCache.set(scoped, entry);
  if (typeof window !== "undefined") {
    try {
      sessionStorage.setItem(`${SWR_STORAGE_PREFIX}${scoped}`, JSON.stringify(entry));
    } catch {
      // Ignore storage quota issues.
    }
  }
}

function invalidateCachePrefixes(prefixes?: string[]) {
  if (!prefixes || prefixes.length === 0) {
    getResponseCache.clear();
    return;
  }
  for (const scoped of Array.from(getResponseCache.keys())) {
    const idx = scoped.indexOf(":");
    const rawKey = idx >= 0 ? scoped.slice(idx + 1) : scoped;
    if (prefixes.some((p) => rawKey.startsWith(p))) {
      getResponseCache.delete(scoped);
    }
  }
  if (typeof window !== "undefined") {
    try {
      for (let i = sessionStorage.length - 1; i >= 0; i--) {
        const storageKey = sessionStorage.key(i);
        if (!storageKey || !storageKey.startsWith(SWR_STORAGE_PREFIX)) continue;
        const scoped = storageKey.slice(SWR_STORAGE_PREFIX.length);
        const idx = scoped.indexOf(":");
        const rawKey = idx >= 0 ? scoped.slice(idx + 1) : scoped;
        if (prefixes.some((p) => rawKey.startsWith(p))) {
          sessionStorage.removeItem(storageKey);
        }
      }
    } catch {
      // Ignore storage errors.
    }
  }
}

async function cachedGet<T>(key: string, ttlMs: number, fetcher: () => Promise<T>): Promise<T> {
  const scoped = cacheScopeKey(key);
  const now = Date.now();
  const cached = getResponseCache.get(scoped) ?? (() => {
    const snap = peekCachedGet<T>(key);
    return snap !== null ? getResponseCache.get(scoped) : undefined;
  })();
  if (cached && cached.expiresAt > now) {
    return cached.data as T;
  }
  const existingFlight = inFlightGetRequests.get(scoped);
  if (existingFlight) {
    return existingFlight as Promise<T>;
  }
  const promise = fetcher()
    .then((data) => {
      setCachedGet(key, data, ttlMs);
      return data;
    })
    .finally(() => {
      inFlightGetRequests.delete(scoped);
    });
  inFlightGetRequests.set(scoped, promise);
  return promise;
}

function cachePrefixesForMutationUrl(url: string): string[] | undefined {
  if (/\/api\/mentors/i.test(url)) return ["mentors", "mentor:me", "mentor:students", "students:active"];
  if (/\/api\/projects/i.test(url)) return ["projects", "internships:all", "students:active"];
  if (/\/api\/attendance/i.test(url)) return ["attendance:", "students:", "internships:all", "student:portal:", "mentor:students"];
  if (/\/api\/internships/i.test(url)) return ["internships:all", "students:", "projects", "mentors", "mentor:students", "student:portal:"];
  if (/\/api\/student\/portal/i.test(url)) return ["student:portal:", "students:", "internships:all"];
  if (/\/api\/students/i.test(url)) return ["students:", "mentor:students", "internships:all", "mentors", "projects"];
  return undefined;
}

export function notifyDbUpdated(detail?: { skipStudents?: boolean; prefixes?: string[] }) {
  invalidateCachePrefixes(detail?.prefixes);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(DB_UPDATED_EVENT, { detail }));
  }
}

async function apiFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
  timeoutMs = API_REQUEST_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  const method = (init?.method || "GET").toUpperCase();
  const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  const isBackendApi = url.startsWith(API_BASE);

  try {
    const response = await nativeFetch(input, {
      ...init,
      cache: init?.cache ?? (isBackendApi ? "no-store" : undefined),
      signal: controller.signal,
    });

    if (
      response.ok &&
      isBackendApi &&
      method !== "GET" &&
      method !== "HEAD" &&
      !url.includes("/login") &&
      !url.includes("/auth/verify")
    ) {
      const isDirectStudentMutation =
        (method === "DELETE" && /\/api\/students\/[^/]+$/.test(url)) ||
        (method === "POST" && /\/api\/students$/.test(url)) ||
        (method === "PUT" && /\/api\/students\/[^/]+\/with-internship$/.test(url));
      const prefixes = cachePrefixesForMutationUrl(url)?.filter(
        (prefix) => !(isDirectStudentMutation && prefix === "students:")
      );
      notifyDbUpdated({
        ...(isDirectStudentMutation ? { skipStudents: true } : {}),
        prefixes,
      });
    }

    return response;
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error("The request timed out. Check that the server is running, then try again.");
    }
    throw error;
  } finally {
    globalThis.clearTimeout(timeoutId);
  }
}

// Use the timeout-enabled request function for every API call in this module.
const fetch = apiFetch;

function getAuthHeaders(): HeadersInit {
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function getResponseError(response: Response, fallback: string): Promise<Error> {
  const payload: unknown = await response.json().catch(() => null);
  const detail =
    typeof payload === 'object' &&
    payload !== null &&
    'detail' in payload &&
    typeof payload.detail === 'string'
      ? payload.detail
      : fallback;

  if (response.status === 401) {
    clearClientSessionCache();
    if (typeof window !== 'undefined') {
      localStorage.removeItem('token');
      localStorage.removeItem('role');
    }
    return new Error('Your session has expired. Please sign in again.');
  }

  return new Error(`${detail} (HTTP ${response.status})`);
}

interface BackendStudent {
  id: string;  // UUID
  name: string;
  regno: string;
  idno: string;
  university_roll_no?: string | null;
  domain?: string | null;
  year?: string | null;
  passout_year?: number | null;
  email: string;
  phone?: string | null;
  department: string | null;
  deptid?: string | null;
  college: string | null;
  collegename?: string | null;
  internship_id: string | null;
  intern_name: string | null;
  project_id: string | null;
  stipend: boolean | null;
  internship_status: boolean | null;
  start_date: string | null;
  end_date: string | null;
  duration_days?: number | null;

  attendance_percentage?: number;
  all_days_present?: boolean;
  state: 'pending' | 'assigned' | 'studying' | 'Nil' | null;
  completed_at: string | null;
  offer_letter_url: string | null;
  signed_offer_url: string | null;
  signed_offer_status?: string | null;
  signed_offer_rejection_reason?: string | null;
  od_letter_url: string | null;
  comp_cert_url?: string | null;
  project_document_url?: string | null;
  mentor_id?: string | null;
  mentor_name?: string | null;
}

interface BackendAttendance {
  id: string;
  student: string;  // UUID reference
  date: string;
  status: boolean;
  check_in: string | null;
  check_out: string | null;
  is_night_stay: boolean;
  is_half_day: boolean;
  student_name?: string;
}

function transformStudent(backend: BackendStudent): Student {
  // Map backend state to display status
  // assigned = currently in internship, Nil = completed/not enrolled, pending = waiting admin action
  let status: "Pending" | "Assigned" | "Studying" | "NIL" = "NIL";

  if (backend.state === 'assigned') {
    status = "Assigned";
  } else if (backend.state === 'Nil') {
    status = "NIL";
  } else if (backend.state === 'studying') {
    status = "Studying";
  } else if (backend.state === 'pending') {
    status = "Pending";
  } else {
    status = "NIL"; // no internship
  }

  return {
    id: backend.id,  // Already a UUID string
    fullName: backend.name,
    email: backend.email,
    phone: backend.phone || "",
    college: backend.college || "Unknown",
    collegeId: backend.collegename || null,
    department: backend.department || "Unknown",
    deptId: backend.deptid || null,
    enrollmentId: backend.regno,
    internship: backend.intern_name || null,
    projectId: backend.project_id || null,
    stipend: backend.stipend ?? null,
    status,
    startDate: backend.start_date || "",
    endDate: backend.end_date || "",
    offerLetterUrl: backend.offer_letter_url || null,
    completionLetterUrl: backend.comp_cert_url || null,
    profilePicture: null,
    createdAt: backend.start_date || new Date().toISOString(),
    internshipState: backend.state || null,
    signedOfferUrl: backend.signed_offer_url || null,
    signedOfferStatus: backend.signed_offer_status || null,
    signedOfferRejectionReason: backend.signed_offer_rejection_reason || null,
    internshipId: backend.internship_id || null,
    completedAt: backend.completed_at || null,
    odLetterUrl: backend.od_letter_url || null,
    projectDocumentUrl: backend.project_document_url || null,
    mentorId: backend.mentor_id || null,
    mentorName: backend.mentor_name || null,
    regno:backend.regno,
    universityRollNo: backend.university_roll_no || null,
    domain: backend.domain || null,
    year: backend.year || (backend.passout_year ? `${backend.passout_year}` : "III Year"),
    passoutYear: backend.passout_year || null,
    durationDays: backend.duration_days ?? null,
    attendance_percentage: backend.attendance_percentage ?? 0,
    allDaysPresent: Boolean(backend.all_days_present),
  };
  
}

function transformAttendance(backend: BackendAttendance): AttendanceLog {
  return {
    id: backend.id,
    studentId: backend.student,  // Already a UUID string
    date: backend.date,
    isPresent: backend.status,
    checkIn: backend.check_in || null,
    checkOut: backend.check_out || null,
    isNightStay: backend.is_night_stay ?? false,
    isHalfDay: backend.is_half_day ?? false,
  };
}

export const api = {
  async verifyToken(): Promise<boolean> {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (!token) return false;
    if (verifiedTokenCache && verifiedTokenCache.token === token && verifiedTokenCache.expiresAt > Date.now()) {
      return true;
    }
    if (inFlightVerifyToken && inFlightVerifyToken.token === token) {
      return inFlightVerifyToken.promise;
    }
    const promise = (async () => {
      try {
        const res = await apiFetch(`${API_BASE}/auth/verify`, {
          headers: getAuthHeaders(),
        });
        if (res.ok) {
          verifiedTokenCache = { token, expiresAt: Date.now() + 120_000 };
          return true;
        }
        verifiedTokenCache = null;
        return false;
      } catch {
        return false;
      } finally {
        if (inFlightVerifyToken?.token === token) {
          inFlightVerifyToken = null;
        }
      }
    })();
    inFlightVerifyToken = { token, promise };
    return promise;
  },

  async login(identifier: string, password: string): Promise<{ 
    access_token: string; 
    token_type: string;
    role: string;
    first_login?: boolean;
    student_name?: string;
    user?: {
      id: string;
      email: string;
      role: string;
      is_first_login: boolean;
      name: string;
      regno?: string | null;
    }
  }> {
    const res = await fetch(`${API_BASE}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier, password }),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Login failed" }));
      throw new Error(error.detail || "Invalid credentials");
    }
    const payload = await res.json();
    if (payload?.access_token) {
      verifiedTokenCache = { token: payload.access_token, expiresAt: Date.now() + 120_000 };
    }
    return payload;
  },

  // ── PROJECTS ──────────────────────────────────────────────

  async getProjects(): Promise<Project[]> {
    return cachedGet("projects", 15_000, async () => {
      const res = await fetch(`${API_BASE}/projects`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw await getResponseError(res, "Failed to fetch projects");
      return res.json();
    });
  },

  async createProject(data: { project_name: string; project_status: boolean }): Promise<Project> {
    const res = await fetch(`${API_BASE}/projects`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to create project" }));
      throw new Error(error.detail);
    }
    return res.json();
  },

  async updateProject(projectId: string | number, data: { project_name: string; project_status: boolean }): Promise<Project> {
    const res = await fetch(`${API_BASE}/projects/${projectId}`, {
      method: "PUT",
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to update project" }));
      throw new Error(error.detail);
    }
    return res.json();
  },

  async deleteProject(projectId: string | number): Promise<void> {
    const res = await fetch(`${API_BASE}/projects/${projectId}`, {
      method: "DELETE",
      headers: getAuthHeaders(),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to delete project" }));
      throw new Error(error.detail);
    }
  },

  async getProjectStudents(projectId: string | number): Promise<ProjectStudent[]> {
    return cachedGet(`projects:${projectId}:students`, 20_000, async () => {
      const res = await fetch(`${API_BASE}/projects/${projectId}/students`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw await getResponseError(res, "Failed to fetch project students");
      return res.json();
    });
  },
  
  //INCUBATION MENTORS
  async getMentors(): Promise<Mentor[]> {
    return cachedGet("mentors", 15_000, async () => {
      const res = await fetch(`${API_BASE}/mentors`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw await getResponseError(res, "Failed to fetch mentors");
      return await res.json();
    });
  },

  async getMentorMe(): Promise<Mentor> {
    return cachedGet("mentor:me", 60_000, async () => {
      const res = await fetch(`${API_BASE}/mentors/me`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw await getResponseError(res, "Failed to fetch mentor profile");
      return await res.json();
    });
  },

  async changeMentorPassword(oldPassword: string, newPassword: string): Promise<{ message: string; access_token?: string }> {
    const res = await fetch(`${API_BASE}/mentors/me/change-password`, {
      method: "PUT",
      headers: getAuthHeaders(),
      body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to change password" }));
      throw new Error(error.detail);
    }
    const payload: { message: string; access_token?: string } = await res.json();
    if (typeof window !== "undefined" && payload.access_token) {
      localStorage.setItem("token", payload.access_token);
    }
    return payload;
  },

  async createMentor(data: { name: string; email: string; phone?: string }): Promise<Mentor> {
    const res = await fetch(`${API_BASE}/mentors`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to create mentor" }));
      throw new Error(error.detail);
    }
    return res.json();
  },

  async updateMentor(id: string, data: { name?: string; email?: string; phone?: string }): Promise<Mentor> {
    const res = await fetch(`${API_BASE}/mentors/${id}`, {
      method: "PUT",
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to update mentor" }));
      throw new Error(error.detail);
    }
    return res.json();
  },

  async deleteMentor(id: string): Promise<void> {
    const res = await fetch(`${API_BASE}/mentors/${id}`, {
      method: "DELETE",
      headers: getAuthHeaders(),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to delete mentor" }));
      throw new Error(error.detail);
    }
  },

  async resetMentorPassword(id: string, newPassword?: string): Promise<{ message: string }> {
    const res = await fetch(`${API_BASE}/mentors/${id}/reset-password`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ new_password: newPassword }),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to reset mentor password" }));
      throw new Error(error.detail);
    }
    return res.json();
  },

  // ── STUDENTS ──────────────────────────────────────────────

  async getStudents(): Promise<Student[]> {
    return cachedGet("students:active", 15_000, async () => {
      const res = await apiFetch(`${API_BASE}/students/active/internships`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw await getResponseError(res, "Failed to fetch students");
      const data: BackendStudent[] = await res.json();
      return data.map(transformStudent);
    });
  },

  async getMentorStudents(): Promise<Student[]> {
    return cachedGet("mentor:students", 15_000, async () => {
      const res = await fetch(`${API_BASE}/mentor/students`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw await getResponseError(res, 'Failed to fetch assigned students');
      const data: BackendStudent[] = await res.json();
      return data.map(transformStudent);
    });
  },

  async assignStudentMentor(studentId: string, mentorId: string | null): Promise<Student> {
    const res = await fetch(`${API_BASE}/students/${studentId}/assign-mentor`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ mentorId }),
    });
    if (!res.ok) throw await getResponseError(res, 'Failed to assign mentor');
    const data: { student: BackendStudent } = await res.json();
    return transformStudent(data.student);
  },

  async getStudent(id: string): Promise<Student | null> {
    const res = await fetch(`${API_BASE}/students/${id}/with-internship`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) return null;
    const data: BackendStudent = await res.json();
    return transformStudent(data);
    
  },

  async searchStudents(query: string): Promise<StudentSearchResult[]> {
    if (query.length < 2) return [];
    const res = await fetch(`${API_BASE}/students/search?q=${encodeURIComponent(query)}`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) return [];
    return res.json();
  },

  async createStudent(student: {
    name: string;
    idno: string;
    email: string;
    phone?: string;
    deptid: string | number;
    collegename: string | number;
    regno?: string;
    university_roll_no?: string;
    domain?: string;
    year?: string;
    passoutyear?: number;
    mentor_id?: string;
    mentorId?: string;
    project_id?: string | number;
    projectId?: string | number;
    start_date?: string;
    startDate?: string;
    end_date?: string;
    endDate?: string;
    duration_days?: number;
    number_of_days?: number;
    stipend?: boolean;
    status?: string;
  }): Promise<Student> {
    const res = await fetch(`${API_BASE}/students`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify(student),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to create student" }));
      throw new Error(error.detail);
    }
    const data: BackendStudent = await res.json();
    return transformStudent(data);
  },

  async createStudentWithInternship(data: {
    name: string;
    regno: string;
    idno: string;
    email: string;
    passoutyear?: number;
    deptid: string;
    collegename: string;
    intern_name?: string;
    project_id?: number;
    stipend: boolean;
    internship_status: boolean;
    start_date: string;
    end_date: string;
  }): Promise<Student> {
    const res = await fetch(`${API_BASE}/students/with-internship`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to create student with internship" }));
      throw new Error(error.detail);
    }
    const backendData: BackendStudent = await res.json();
    return transformStudent(backendData);
  },

  async bulkCreateStudents(students: {
    name: string;
    regno: string;
    idno: string;
    email: string;
    passoutyear?: number;
    deptid: number;
    collegename: number;
  }[]): Promise<{ count: number; message: string }> {
    const res = await fetch(`${API_BASE}/students/bulk`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ students }),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to bulk create students" }));
      throw new Error(error.detail);
    }
    return res.json();
  },

  async bulkUploadCSV(file: File): Promise<{ count: number; warnings: string[] }> {
    const formData = new FormData();
    formData.append('file', file);

    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    const headers: HeadersInit = {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };

    const res = await fetch(`${API_BASE}/students/bulk-upload-csv`, {
      method: "POST",
      headers,
      body: formData,
    });

    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to upload CSV" }));
      throw new Error(error.detail);
    }
    return res.json();
  },

  async deleteStudent(studentId: string): Promise<void> {
    const res = await fetch(`${API_BASE}/students/${studentId}`, {
      method: "DELETE",
      headers: getAuthHeaders(),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to delete student" }));
      throw new Error(error.detail);
    }
  },

  async updateStudentWithInternship(
    studentId: string,
    data: {
      name: string;
      regno: string;
      idno?: string;
      university_roll_no?: string;
      domain?: string;
      email: string;
      phone?: string;
      year?: string;
      passoutyear?: number;
      deptid?: string;
      collegename?: string;
      mentor_id?: string | null;
      intern_name?: string;
      project_id?: string;
      stipend?: boolean;
      internship_status?: boolean;
      start_date?: string;
      end_date?: string;
      duration_days?: number;
      number_of_days?: number;
    }
  ): Promise<Student> {
    const res = await fetch(`${API_BASE}/students/${studentId}/with-internship`, {
      method: "PUT",
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to update student" }));
      throw new Error(error.detail);
    }
    
    const backendData: BackendStudent = await res.json();
    return transformStudent(backendData);
  },

  async getAllInternships(): Promise<InternshipRecord[]> {
    return cachedGet("internships:all", 10_000, async () => {
      const res = await fetch(`${API_BASE}/internships`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw await getResponseError(res, 'Failed to fetch internships');
      return res.json();
    });
  },

  async createInternship(internship: {
    project_id: string | number | null;
    stipend: boolean;
    status?: string | boolean;
    start_date: string;
    end_date: string;
    student: string;  // UUID
    state?: 'pending' | 'assigned' | 'studying' | 'Nil';
  }): Promise<InternshipRecord> {
    const res = await fetch(`${API_BASE}/internships`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ ...internship, state: internship.state || 'pending' }),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to create internship" }));
      throw new Error(error.detail);
    }
    return res.json();
  },

  async updateInternship(
    id: string | number,
    data: {
      project_id?: string | number | null;
      stipend?: boolean;
      start_date?: string;
      end_date?: string;
      status?: string;
      state?: string;
    }
  ): Promise<InternshipRecord> {
    const res = await fetch(`${API_BASE}/internships/${id}`, {
      method: "PUT",
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to update internship" }));
      throw new Error(error.detail);
    }
    return res.json();
  },

  async deleteInternship(id: string | number): Promise<void> {
    const res = await fetch(`${API_BASE}/internships/${id}`, {
      method: "DELETE",
      headers: getAuthHeaders(),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to delete internship" }));
      throw new Error(error.detail);
    }
  },

  async uploadCompletionCert(internshipId: string | number, file: File | Blob): Promise<{ message: string; comp_cert_url: string }> {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    const formData = new FormData();
    formData.append("file", file);

    const res = await fetch(`${API_BASE}/internships/${internshipId}/completion-cert`, {
      method: "POST",
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: formData,
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to upload completion certificate" }));
      throw new Error(error.detail);
    }
    return res.json();
  },

  async uploadProjectDocument(internshipId: string | number, file: File): Promise<{ message: string; project_document_url: string; certificate_approval_required: boolean }> {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    const formData = new FormData();
    formData.append("file", file);

    const res = await fetch(`${API_BASE}/internships/${internshipId}/project-document`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to upload project document" }));
      throw new Error(error.detail);
    }
    return res.json();
  },

  async generateCompletionCertificate(internshipId: string | number, file?: File | Blob): Promise<{ message: string; comp_cert_url: string }> {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    let body: BodyInit | undefined;
    const headers: Record<string, string> = {};

    if (token) headers["Authorization"] = `Bearer ${token}`;

    if (file) {
      const formData = new FormData();
      formData.append("file", file);
      body = formData;
    }

    const res = await fetch(`${API_BASE}/internships/${internshipId}/generate-completion-certificate`, {
      method: "POST",
      headers,
      body,
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to generate completion certificate" }));
      throw new Error(error.detail);
    }
    return res.json();
  },

  async getInternshipsByStudent(studentId: string): Promise<InternshipRecord[]> {
    return cachedGet(`students:${studentId}:internships`, 10_000, async () => {
      const res = await fetch(`${API_BASE}/students/${studentId}/internships`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) return [];
      return res.json();
    });
  },

  async generateOfferLetter(internshipId: number | string, file: Blob): Promise<{ message: string; offer_letter_url: string; internship_id: number | string }> {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    const formData = new FormData();
    formData.append("file", file, `offer-letter-${internshipId}.pdf`);

    const res = await fetch(`${API_BASE}/internships/${internshipId}/offer-letter`, {
      method: "POST",
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: formData,
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to generate offer letter" }));
      throw new Error(error.detail);
    }
    return res.json();
  },

  async downloadOfferLetter(url: string): Promise<Blob> {
    const res = await fetch(apiUrl(url));
    if (!res.ok) throw new Error("Failed to download offer letter");
    return res.blob();
  },

  async uploadSignedOffer(internshipId: number | string, file: File): Promise<{ message: string; signed_offer_url: string; internship_id: number | string }> {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    const formData = new FormData();
    formData.append("file", file);

    const res = await fetch(`${API_BASE}/internships/${internshipId}/signed-offer`, {
      method: "POST",
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: formData,
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to upload signed offer" }));
      throw new Error(error.detail);
    }
    return res.json();
  },

  async activateInternship(internshipId: number | string): Promise<{ message: string; internship_id: number | string; state: string; activated_at: string }> {
    const res = await fetch(`${API_BASE}/internships/${internshipId}/activate`, {
      method: "PATCH",
      headers: getAuthHeaders(),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to activate internship" }));
      throw new Error(error.detail);
    }
    return res.json();
  },

  async verifySignedOffer(
    internshipId: number | string,
    action: "VERIFY" | "REJECT",
    reason?: string
  ): Promise<InternshipRecord> {
    const res = await fetch(`${API_BASE}/internships/${internshipId}/verify-signed-offer`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ action, reason }),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to verify signed offer letter" }));
      throw new Error(error.detail);
    }
    return res.json();
  },

  async completeInternship(internshipId: number | string): Promise<{ message: string; internship_id: number | string; state: string }> {
    const res = await fetch(`${API_BASE}/internships/${internshipId}/complete`, {
      method: "PATCH",
      headers: getAuthHeaders(),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to complete internship" }));
      throw new Error(error.detail);
    }
    return res.json();
  },

  async extendInternship(internshipId: number | string, endDate: string): Promise<InternshipRecord> {
    const res = await fetch(`${API_BASE}/internships/${internshipId}/extend`, {
      method: "PUT",
      headers: getAuthHeaders(),
      body: JSON.stringify({ end_date: endDate }),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to extend internship" }));
      throw new Error(error.detail);
    }
    return res.json();
  },

  async updateInternshipState(internshipId: number | string, state: 'pending' | 'assigned' | 'studying' | 'Nil'): Promise<InternshipRecord> {
    const res = await fetch(`${API_BASE}/internships/${internshipId}/state`, {
      method: "PUT",
      headers: getAuthHeaders(),
      body: JSON.stringify({ state }),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to update internship state" }));
      throw new Error(error.detail);
    }
    return res.json();
  },

  async getInternshipDocuments(internshipId: number | string): Promise<{
    internship_id: number | string;
    offer_letter_url: string | null;
    signed_offer_url: string | null;
    offer_generated_at: string | null;
    signed_uploaded_at: string | null;
  }> {
    const res = await fetch(`${API_BASE}/internships/${internshipId}/documents`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to get internship documents" }));
      throw new Error(error.detail);
    }
    return res.json();
  },

  // ── ATTENDANCE ─────────────────────────────────────────────

  async getAttendanceByDate(date: string): Promise<AttendanceLog[]> {
    return cachedGet(`attendance:date:${date}`, 15_000, async () => {
      const res = await fetch(`${API_BASE}/attendance/date/${date}`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw await getResponseError(res, 'Failed to fetch attendance');
      const data = await res.json();
      const records: BackendAttendance[] = data.attendance || data;
      return records.map(transformAttendance);
    });
  },

  async getAttendanceByStudent(studentId: string): Promise<AttendanceLog[]> {
    return cachedGet(`students:${studentId}:attendance`, 10_000, async () => {
      const res = await fetch(`${API_BASE}/students/${studentId}/attendance`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error("Failed to fetch attendance");
      const data = await res.json();
      const records: BackendAttendance[] = data.attendance || data;
      return records.map(transformAttendance);
    });
  },

  async saveAttendance(
    attendance: { studentId: string; date: string; isPresent: boolean; isNightStay?: boolean; isHalfDay?: boolean }[]
  ): Promise<void> {
    const payload = {
      attendance: attendance.map((a) => ({
        student_id: a.studentId,
        date: a.date,
        status: a.isPresent,
        is_night_stay: a.isNightStay ?? false,
        is_half_day: a.isHalfDay ?? false,
      })),
    };
    const res = await fetch(`${API_BASE}/attendance/bulk`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw await getResponseError(res, "Failed to save attendance");
  },

  async updateNightStay(attendanceId: number, isNightStay: boolean): Promise<AttendanceLog> {
    const res = await fetch(`${API_BASE}/attendance/${attendanceId}/night-stay`, {
      method: "PUT",
      headers: getAuthHeaders(),
      body: JSON.stringify({ is_night_stay: isNightStay }),
    });
    if (!res.ok) throw new Error("Failed to update night stay");
    const data: BackendAttendance = await res.json();
    return transformAttendance(data);
  },

  async updateHalfDay(attendanceId: number | string, isHalfDay: boolean, checkOut?: string): Promise<AttendanceLog> {
    const res = await fetch(`${API_BASE}/attendance/${attendanceId}/half-day`, {
      method: "PUT",
      headers: getAuthHeaders(),
      body: JSON.stringify({ is_half_day: isHalfDay, check_out: checkOut || null }),
    });
    if (!res.ok) throw new Error("Failed to update half day");
    const data: BackendAttendance = await res.json();
    return transformAttendance(data);
  },

  async batchScanAttendance(
    regnos: string[],
    mode: "checkin" | "checkout",
    date?: string,
    isHalfDay?: boolean
  ): Promise<{
    message: string;
    mode: string;
    marked: number;
    results: {
      id: number;
      student_id: string;  // UUID
      student_name: string;
      regno: string;
      date: string;
      status: boolean;
      check_in: string | null;
      check_out: string | null;
      is_night_stay: boolean;
      is_half_day: boolean;
    }[];
    not_found: string[];
    not_eligible: string[];
    already_marked?: string[];
  }> {
    const payload: { students: string[]; mode: string; date?: string; is_half_day?: boolean } = {
      students: regnos,
      mode,
    };
    if (date) payload.date = date;
    if (typeof isHalfDay === "boolean") payload.is_half_day = isHalfDay;
    const res = await fetch(`${API_BASE}/attendance/batch-scan`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to scan attendance" }));
      throw new Error(error.detail);
    }
    return res.json();
  },

  // ── DEPARTMENTS & ORGANIZATIONS ───────────────────────────

  async getDepartments(): Promise<{ id: string; deptname: string }[]> {
    return cachedGet("departments", 60_000, async () => {
      const res = await fetch(`${API_BASE}/departments`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error("Failed to fetch departments");
      return res.json();
    });
  },

  async getOrganizations(): Promise<{ id: string; collegename: string }[]> {
    return cachedGet("organizations", 60_000, async () => {
      const res = await fetch(`${API_BASE}/organizations`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error("Failed to fetch organizations");
      return res.json();
    });
  },

  async getAutofillData(enrollmentId: string): Promise<{
    email: string | null;
    passoutyear: number | null;
    organization: string | null;
    organization_id: number | null;
    department: string | null;
    department_id: number | null;
    idno: string | null;
  }> {
    const res = await fetch(`${API_BASE}/students/autofill/${encodeURIComponent(enrollmentId)}`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to get autofill data" }));
      throw new Error(error.detail);
    }
    return res.json();
  },

  // ── STUDENT PORTAL ────────────────────────────────────────

  async studentLogin(regno: string, password: string): Promise<{ access_token: string; token_type: string; student_name: string }> {
    const res = await fetch(`${API_BASE}/student/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ regno, password }),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Login failed" }));
      throw new Error(error.detail || "Invalid credentials");
    }
    const payload = await res.json();
    if (payload?.access_token) {
      verifiedTokenCache = { token: payload.access_token, expiresAt: Date.now() + 120_000 };
    }
    return payload;
  },

  async getStudentProfile(): Promise<{
    id: string;  // UUID
    name: string;
    regno: string;
    idno: string;
    university_roll_no?: string | null;
    domain?: string | null;
    email: string;
    is_first_login?: boolean;
    phone: string | null;
    department: string | null;
    college: string | null;
    internship_id: string | null;
    project_name: string | null;
    start_date: string | null;
    end_date: string | null;
    duration_days?: number | null;
    year?: string | null;
    state: 'pending' | 'assigned' | 'studying' | 'Nil' | null;
    completed_at: string | null;
    od_letter_url: string | null;
    offer_letter_url: string | null;
    signed_offer_url: string | null;
    signed_offer_status?: string | null;
    signed_offer_rejection_reason?: string | null;
    comp_cert_url: string | null;
    project_document_url?: string | null;
    attendance_percentage?: number;
    all_days_present?: boolean;
  }> {
    return cachedGet("student:portal:profile", 20_000, async () => {
      const res = await fetch(`${API_BASE}/student/portal`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) {
        const error = await res.json().catch(() => ({ detail: "Failed to fetch student profile" }));
        throw new Error(error.detail);
      }
      return res.json();
    });
  },

  async getStudentAttendance(): Promise<{
    id: string;
    date: string;
    check_in: string | null;
    check_out: string | null;
    is_night_stay: boolean;
    is_half_day: boolean;
    status: boolean;
  }[]> {
    return cachedGet("student:portal:attendance", 20_000, async () => {
      const res = await fetch(`${API_BASE}/student/portal/attendance`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) {
        const error = await res.json().catch(() => ({ detail: "Failed to fetch attendance" }));
        throw new Error(error.detail);
      }
      const data = await res.json();
      if (Array.isArray(data)) return data;
      return data.attendance || [];
    });
  },

  async updateStudentPhone(phone: string): Promise<{ message: string; phone: string }> {
    const res = await fetch(`${API_BASE}/student/portal/phone`, {
      method: "PUT",
      headers: getAuthHeaders(),
      body: JSON.stringify({ phone }),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to update phone number" }));
      throw new Error(error.detail);
    }
    return res.json();
  },

  async uploadStudentSignedOffer(internshipId: string | number, file: File): Promise<{ message: string; signed_offer_url: string }> {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    const formData = new FormData();
    formData.append("file", file);

    const res = await fetch(`${API_BASE}/student/portal/signed-offer/${internshipId}`, {
      method: "POST",
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: formData,
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to upload signed offer" }));
      throw new Error(error.detail);
    }
    return res.json();
  },

  async changeStudentPassword(oldPassword: string, newPassword: string): Promise<{ message: string; access_token?: string }> {
    const res = await fetch(`${API_BASE}/student/portal/change-password`, {
      method: "PUT",
      headers: getAuthHeaders(),
      body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to change password" }));
      throw new Error(error.detail);
    }
    const payload: { message: string; access_token?: string } = await res.json();
    if (typeof window !== "undefined" && payload.access_token) {
      localStorage.setItem("token", payload.access_token);
      localStorage.setItem("studentToken", payload.access_token);
    }
    return payload;
  },

  // ── ADMIN: RESET STUDENT PASSWORD ────────────────────────────

  async resetStudentPassword(studentId: string): Promise<{ message: string }> {
    const res = await fetch(`${API_BASE}/students/${studentId}/reset-password`, {
      method: "POST",
      headers: getAuthHeaders(),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to reset password" }));
      throw new Error(error.detail);
    }
    return res.json();
  },

  // ── STUDENT: OD LETTER UPLOAD ────────────────────────────────

  async uploadODLetter(file: File): Promise<{ message: string; od_letter_url: string }> {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    const formData = new FormData();
    formData.append("file", file);

    const res = await fetch(`${API_BASE}/student/portal/upload-od-letter`, {
      method: "POST",
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: formData,
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to upload OD letter" }));
      throw new Error(error.detail);
    }
    return res.json();
  },

  // ── ADMIN: APPROVE STUDYING STUDENT ──────────────────────────

  async approveStudyingStudent(studentId: string): Promise<{ message: string; student_id: string; state: string }> {
    const res = await fetch(`${API_BASE}/students/${studentId}/approve-studying`, {
      method: "POST",
      headers: getAuthHeaders(),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Failed to approve studying student" }));
      throw new Error(error.detail);
    }
    return res.json();
  },
};

export default api;
