"use client";

import React, { createContext, useContext, useReducer, useEffect, useCallback, useRef, type ReactNode } from "react";
import { Student, AttendanceLog } from "./types";
import { api, clearClientSessionCache, DB_UPDATED_EVENT, isTokenUnexpiredLocally, peekCachedGet } from "./api";

interface AppState {
  isAuthenticated: boolean;
  students: Student[];
  attendanceLogs: AttendanceLog[];
  loading: boolean;
  error: string | null;
}

type Action =
  | { type: "LOGIN" }
  | { type: "LOGOUT" }
  | { type: "SET_STUDENTS"; payload: Student[] }
  | { type: "ADD_STUDENT"; payload: Student }
  | { type: "UPDATE_STUDENT"; payload: Student }
  | { type: "DELETE_STUDENT"; payload: string }
  | { type: "SET_ATTENDANCE"; payload: AttendanceLog[] }
  | { type: "SET_LOADING"; payload: boolean }
  | { type: "SET_ERROR"; payload: string | null }
  | { type: "LOAD_STATE"; payload: AppState };

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case "LOGIN":
      return { ...state, isAuthenticated: true };
    case "LOGOUT":
      clearClientSessionCache();
      localStorage.removeItem("token");
      localStorage.removeItem("studentToken");
      localStorage.removeItem("role");
      localStorage.removeItem("studentName");
      localStorage.removeItem("user");
      return { ...state, isAuthenticated: false, students: [], attendanceLogs: [] };
    case "SET_STUDENTS":
      return { ...state, students: action.payload };
    case "ADD_STUDENT":
      return { ...state, students: [...state.students, action.payload] };
    case "UPDATE_STUDENT":
      return {
        ...state,
        students: state.students.map((s) => (s.id === action.payload.id ? action.payload : s)),
      };
    case "DELETE_STUDENT":
      return {
        ...state,
        students: state.students.filter((s) => s.id !== action.payload),
        attendanceLogs: state.attendanceLogs.filter((a) => a.studentId !== action.payload),
      };
    case "SET_ATTENDANCE": {
      const newLogMap = new Map(action.payload.map((l) => [`${l.studentId}-${l.date}`, l]));
      const existing = state.attendanceLogs.filter(
        (l) => !newLogMap.has(`${l.studentId}-${l.date}`)
      );
      return { ...state, attendanceLogs: [...existing, ...action.payload] };
    }
    case "SET_LOADING":
      return { ...state, loading: action.payload };
    case "SET_ERROR":
      return { ...state, error: action.payload };
    case "LOAD_STATE":
      return { ...action.payload, loading: false, error: null };
    default:
      return state;
  }
}

const initialState: AppState = {
  isAuthenticated: false,
  students: [],
  attendanceLogs: [],
  loading: false,
  error: null,
};

interface AppContextType {
  state: AppState;
  dispatch: React.Dispatch<Action>;
  getStudentAttendance: (studentId: string) => AttendanceLog[];
  getAttendanceForDate: (date: string) => AttendanceLog[];
  loadStudents: (silent?: boolean) => Promise<void>;
  loadAttendanceForDate: (date: string) => Promise<void>;
  saveAttendance: (attendance: { studentId: string; date: string; isPresent: boolean; isNightStay?: boolean; isHalfDay?: boolean }[]) => Promise<void>;
}

const AppContext = createContext<AppContextType | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const studentsRequestRef = useRef<Promise<void> | null>(null);
  const lastStudentsLoadedAtRef = useRef<number>(0);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token && isTokenUnexpiredLocally()) {
      const role = localStorage.getItem("role");
      if (role === "ADMIN" || role === "MENTOR") {
        const snap = peekCachedGet<Student[]>(role === "MENTOR" ? "mentor:students" : "students:active");
        if (snap && snap.length > 0) {
          dispatch({ type: "SET_STUDENTS", payload: snap });
        }
      }
      dispatch({ type: "LOGIN" });
    } else if (token) {
      dispatch({ type: "LOGOUT" });
    }
  }, []);

  const loadStudents = useCallback(async (silent = false) => {
    if (studentsRequestRef.current) {
      return studentsRequestRef.current;
    }
    if (typeof window !== "undefined" && /^\/(login|student-login)(\/|$)/.test(window.location.pathname)) {
      return;
    }
    if (silent && lastStudentsLoadedAtRef.current > 0 && Date.now() - lastStudentsLoadedAtRef.current < 15_000) {
      return;
    }

    const request = (async () => {
      const role = localStorage.getItem('role');
      const token = localStorage.getItem('token');
      if (!token || !isTokenUnexpiredLocally() || (role !== 'ADMIN' && role !== 'MENTOR')) {
        if (token && !isTokenUnexpiredLocally()) {
          dispatch({ type: "LOGOUT" });
        }
        return;
      }
      if (!silent) dispatch({ type: "SET_LOADING", payload: true });
      try {
        const students = role === 'MENTOR' ? await api.getMentorStudents() : await api.getStudents();
        lastStudentsLoadedAtRef.current = Date.now();
        dispatch({ type: "SET_STUDENTS", payload: students });
        dispatch({ type: "SET_ERROR", payload: null });
      } catch (err) {
        if (!localStorage.getItem('token')) {
          dispatch({ type: "LOGOUT" });
          return;
        }
        dispatch({ type: "SET_ERROR", payload: err instanceof Error ? err.message : "Failed to load students" });
      } finally {
        if (!silent) dispatch({ type: "SET_LOADING", payload: false });
      }
    })();

    studentsRequestRef.current = request;
    try {
      await request;
    } finally {
      studentsRequestRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (state.isAuthenticated) {
      void loadStudents();
    }
  }, [state.isAuthenticated, loadStudents]);

  // Re-sync students when a DB mutation occurs or after returning to the tab after 15s+
  useEffect(() => {
    if (!state.isAuthenticated) return;

    let lastMutationSyncAt = 0;
    let lastFocusSyncAt = 0;
    const syncOnMutation = (event?: Event) => {
      const custom = event as CustomEvent<{ skipStudents?: boolean }> | undefined;
      if (custom?.detail?.skipStudents) {
        lastStudentsLoadedAtRef.current = Date.now();
        return;
      }
      const now = Date.now();
      if (now - lastMutationSyncAt < 350) return;
      lastMutationSyncAt = now;
      lastStudentsLoadedAtRef.current = 0;
      void loadStudents(true);
    };

    const syncOnFocus = () => {
      const now = Date.now();
      if (now - lastFocusSyncAt < 15_000) return;
      lastFocusSyncAt = now;
      void loadStudents(true);
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") syncOnFocus();
    };

    const pollTimer = window.setInterval(() => {
      if (document.visibilityState === "visible") syncOnFocus();
    }, 30000);

    window.addEventListener(DB_UPDATED_EVENT, syncOnMutation);
    window.addEventListener("focus", syncOnFocus);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.clearInterval(pollTimer);
      window.removeEventListener(DB_UPDATED_EVENT, syncOnMutation);
      window.removeEventListener("focus", syncOnFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [state.isAuthenticated, loadStudents]);

  const loadAttendanceForDate = useCallback(async (date: string) => {
    try {
      const logs = await api.getAttendanceByDate(date);
      dispatch({ type: "SET_ATTENDANCE", payload: logs });
    } catch (err) {
      console.error("Failed to load attendance:", err);
    }
  }, []);

  const saveAttendance = async (attendance: { studentId: string; date: string; isPresent: boolean; isNightStay?: boolean; isHalfDay?: boolean }[]) => {
    await api.saveAttendance(attendance);
    if (attendance.length > 0) {
      await loadAttendanceForDate(attendance[0].date);
    }
  };

  const getStudentAttendance = (studentId: string) =>
    state.attendanceLogs
      .filter((l) => l.studentId === studentId)
      .sort((a, b) => b.date.localeCompare(a.date));

  const getAttendanceForDate = (date: string) =>
    state.attendanceLogs.filter((l) => l.date === date);

  return (
    <AppContext.Provider
      value={{
        state,
        dispatch,
        getStudentAttendance,
        getAttendanceForDate,
        loadStudents,
        loadAttendanceForDate,
        saveAttendance,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}

/**
 * Keeps page-local DB queries in sync when mutations happen anywhere in the app
 * or when returning from an external DB tool like Prisma Studio.
 */
export function useLiveSync(
  onRefresh: () => unknown,
  enabled = true,
  options?: { pollMs?: number }
) {
  const refreshRef = useRef(onRefresh);
  useEffect(() => {
    refreshRef.current = onRefresh;
  }, [onRefresh]);
  const pollMs = options?.pollMs ?? 30000;

  useEffect(() => {
    if (!enabled) return;

    let inFlight = false;
    let lastRunAt = 0;
    let lastFocusRunAt = 0;

    const trigger = (isFocusEvent = false) => {
      const now = Date.now();
      if (inFlight || now - lastRunAt < 400) return;
      if (isFocusEvent && now - lastFocusRunAt < 15_000) return;
      lastRunAt = now;
      if (isFocusEvent) lastFocusRunAt = now;
      inFlight = true;
      Promise.resolve(refreshRef.current()).finally(() => {
        inFlight = false;
      });
    };

    const handleMutation = () => trigger(false);
    const handleFocus = () => trigger(true);
    const handleVisibility = () => {
      if (document.visibilityState === "visible") trigger(true);
    };

    const pollTimer =
      pollMs > 0
        ? window.setInterval(() => {
            if (document.visibilityState === "visible") trigger(true);
          }, pollMs)
        : null;

    window.addEventListener(DB_UPDATED_EVENT, handleMutation);
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      if (pollTimer !== null) window.clearInterval(pollTimer);
      window.removeEventListener(DB_UPDATED_EVENT, handleMutation);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [enabled, pollMs]);
}
