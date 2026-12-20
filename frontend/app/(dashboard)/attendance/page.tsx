"use client";
import { useState, useMemo, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import { useApp, useLiveSync } from "@/lib/store";
import { api } from "@/lib/api";
import {
  Calendar,
  CheckCircle2,
  XCircle,
  Search,
  LogIn,
  Scan,
  Trash2,
  AlertCircle,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";

interface ScanResult {
  id: number;
  student_id: string;
  student_name: string;
  regno: string;
  date: string;
  status: boolean;
  check_in: string | null;
  check_out: string | null;
  is_night_stay: boolean;
  is_half_day: boolean;
}

export default function AttendancePage() {
  const { state, getAttendanceForDate, loadStudents, loadAttendanceForDate, saveAttendance } = useApp();
  const { students } = state;

  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  const [selectedDate, setSelectedDate] = useState(today);
  const activeStudents = useMemo(
    () =>
      students.filter((s) => {
        if (s.status !== "Pending" && s.status !== "Assigned" && s.status !== "Studying") return false;
        const start = (s.startDate || "").slice(0, 10);
        const end = (s.endDate || "").slice(0, 10);
        if (start && selectedDate < start) return false;
        if (end && selectedDate > end) return false;
        return true;
      }),
    [students, selectedDate]
  );

  const sortedStudents = useMemo(
    () =>
      [...activeStudents].sort((a, b) =>
        a.fullName.localeCompare(b.fullName)
      ),
    [activeStudents]
  );


  const existingLogs = getAttendanceForDate(selectedDate);

  const [attendance, setAttendance] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    sortedStudents.forEach((s) => {
      const log = existingLogs.find((l) => l.studentId === s.id);
      map[s.id] = log ? log.isPresent : false;
    });
    return map;
  });
  const [scanHalfDay, setScanHalfDay] = useState(false);
  const [scanInput, setScanInput] = useState("");
  const [processing, setProcessing] = useState(false);
  const [scanResults, setScanResults] = useState<ScanResult[]>([]);
  const [notFound, setNotFound] = useState<string[]>([]);
  const [notEligibleList, setNotEligibleList] = useState<string[]>([]);
  const [updatingHalfDayId, setUpdatingHalfDayId] = useState<string | null>(null);
  const [savingAttendanceId, setSavingAttendanceId] = useState<string | null>(null);
  const [markingUnmarkedAbsent, setMarkingUnmarkedAbsent] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const scanInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void loadStudents();
    void loadAttendanceForDate(selectedDate);
  }, [selectedDate, loadStudents, loadAttendanceForDate]);

  useLiveSync(() => loadAttendanceForDate(selectedDate), true, { pollMs: 0 });

  useEffect(() => {
    const logs = getAttendanceForDate(selectedDate);
    const map: Record<string, boolean> = {};
    sortedStudents.forEach((s) => {
      const log = logs.find((l) => l.studentId === s.id);
      map[s.id] = log ? log.isPresent : false;
    });
    setAttendance(map);
  }, [state.attendanceLogs, selectedDate, sortedStudents]);

  // Build attendance map: studentId -> log
  const attendanceMap = useMemo(
    () => new Map(existingLogs.map((l) => [l.studentId, l])),
    [existingLogs]
  );

  // Headcount of students marked present today (whole person count for top summary cards).
  const totalAssigned = sortedStudents.length;
  const presentCount = sortedStudents.filter((s) => {
    const log = attendanceMap.get(s.id);
    return Boolean(log ? log.isPresent : attendance[s.id]);
  }).length;
  const totalCount = sortedStudents.length;
  const clearFeedback = useCallback(() => {
    setTimeout(() => setFeedbackMsg(null), 5000);
  }, []);

  // Handle barcode scan — triggered when user presses Enter or comma is detected
  const handleScanKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      await processScan();
    }
  };

  // Auto-detect comma appended by scanner and process after a short delay
  const handleScanInputChange = (value: string) => {
    setScanInput(value.toUpperCase());
  };

  const handleToggleHalfDay = async (logId: string, nextHalfDay: boolean) => {
    setUpdatingHalfDayId(logId);
    try {
      await api.updateHalfDay(logId, nextHalfDay);
      await loadAttendanceForDate(selectedDate);
    } catch (err) {
      setFeedbackMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to update half day",
      });
      clearFeedback();
    } finally {
      setUpdatingHalfDayId(null);
    }
  };

  const handleMarkStatus = async (studentId: string, isPresent: boolean) => {
    setSavingAttendanceId(studentId);
    try {
      const existing = attendanceMap.get(studentId);
      await saveAttendance([
        {
          studentId,
          date: selectedDate,
          isPresent,
          isNightStay: existing?.isNightStay ?? false,
          isHalfDay: isPresent ? (existing?.isHalfDay ?? false) : false,
        },
      ]);
      setFeedbackMsg({
        type: "success",
        text: isPresent
          ? "Marked student present."
          : "Marked student absent and queued notification email.",
      });
      clearFeedback();
    } catch (err) {
      setFeedbackMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to save attendance",
      });
      clearFeedback();
    } finally {
      setSavingAttendanceId(null);
    }
  };

  const unmarkedStudents = useMemo(
    () => sortedStudents.filter((s) => !attendanceMap.has(s.id)),
    [sortedStudents, attendanceMap]
  );

  const handleMarkUnmarkedAbsent = async () => {
    if (unmarkedStudents.length === 0) return;
    setMarkingUnmarkedAbsent(true);
    try {
      await saveAttendance(
        unmarkedStudents.map((s) => ({
          studentId: s.id,
          date: selectedDate,
          isPresent: false,
          isNightStay: false,
          isHalfDay: false,
        }))
      );
      setFeedbackMsg({
        type: "success",
        text: `Marked ${unmarkedStudents.length} unmarked student${unmarkedStudents.length !== 1 ? "s" : ""} absent and queued email alerts.`,
      });
      clearFeedback();
    } catch (err) {
      setFeedbackMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to mark absent",
      });
      clearFeedback();
    } finally {
      setMarkingUnmarkedAbsent(false);
    }
  };

  const processScan = async () => {
    const raw = scanInput.trim().replace(/,+$/, ""); // trim trailing commas
    if (!raw) return;

    // Split by comma for bulk scan
    const regnos = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    if (regnos.length === 0) return;

    setProcessing(true);
    setNotFound([]);
    setNotEligibleList([]);
    try {
      const result = await api.batchScanAttendance(regnos, "checkin", selectedDate, scanHalfDay);
      setScanResults(result.results);
      setNotFound(result.not_found);
      const notEligible = result.not_eligible ?? [];
      const alreadyMarked = result.already_marked ?? [];
      setNotEligibleList(notEligible);
      setScanInput("");

      if (result.marked === 0 && (result.not_found.length > 0 || notEligible.length > 0 || alreadyMarked.length > 0)) {
        const msgParts: string[] = [];
        if (alreadyMarked.length > 0) msgParts.push(`Already noted for today: ${alreadyMarked.join(", ")}`);
        if (notEligible.length > 0) msgParts.push(`${notEligible.length} completed or past end date`);
        if (result.not_found.length > 0) msgParts.push(`${result.not_found.length} not found`);
        setFeedbackMsg({
          type: "error",
          text: msgParts.join(" · "),
        });
      } else if (result.not_found.length > 0 || notEligible.length > 0 || alreadyMarked.length > 0) {
        const parts: string[] = [];
        if (alreadyMarked.length > 0) parts.push(`Already noted for today: ${alreadyMarked.join(", ")}`);
        if (result.not_found.length > 0) parts.push(`${result.not_found.length} not found`);
        if (notEligible.length > 0) parts.push(`${notEligible.length} completed/expired`);
        setFeedbackMsg({
          type: "success",
          text: `Checked in ${result.marked} student${result.marked !== 1 ? "s" : ""}. ${parts.join(" · ")}.`,
        });
      } else {
        setFeedbackMsg({
          type: "success",
          text: `Checked in ${result.marked} student${result.marked !== 1 ? "s" : ""} successfully`,
        });
      }
      clearFeedback();

      // Refresh attendance data
      await loadAttendanceForDate(selectedDate);
    } catch (err) {
      setFeedbackMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to process scan",
      });
      clearFeedback();
    } finally {
      setProcessing(false);
      scanInputRef.current?.focus();
    }
  };

  const isWeekend = () => {
    const day = new Date(`${selectedDate}T00:00:00`).getDay();
    return day === 0 || day === 6;
  };

  const scannedIds = scanInput
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <div>
      {/* Header */}
      <div className="mb-5 animate-fade-in">
        <h1
          className="text-xl lg:text-2xl font-bold text-text-primary"
          style={{ fontFamily: "Sora, sans-serif" }}
        >
          Attendance
        </h1>
        <p className="text-text-secondary text-[13px] mt-0.5">
          Scan barcodes to mark check-in / check-out
        </p>
      </div>

      {/* Top Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
        <div className="card p-4 animate-fade-in stagger-1" style={{ opacity: 0 }}>
          <div className="flex items-center gap-2 mb-2">
            <Calendar size={14} className="text-primary" />
            <label
              className="text-[11px] font-bold text-text-muted uppercase tracking-wider"
              style={{ fontFamily: "Sora, sans-serif" }}
            >
              Date
            </label>
          </div>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            max={today}
            className="input-field text-[13px]"
          />
          {isWeekend() && (
            <p className="text-[10px] text-warning mt-1.5 font-semibold">⚠ Weekend</p>
          )}
        </div>

        <div className="card p-4 animate-fade-in stagger-2" style={{ opacity: 0 }}>
          <div className="flex items-center gap-1.5 mb-1">
            <UserCheck size={14} className="text-success" />
            <span
              className="text-[11px] font-bold text-text-muted uppercase tracking-wider"
              style={{ fontFamily: "Sora, sans-serif" }}
            >
              Present
            </span>
          </div>
          <p className="text-2xl font-bold text-success" style={{ fontFamily: "Sora, sans-serif" }}>
            {presentCount}
            <span className="text-[12px] text-text-muted font-normal">/{totalAssigned}</span>
          </p>
        </div>

        <div className="card p-4 animate-fade-in stagger-3" style={{ opacity: 0 }}>
          <div className="flex items-center gap-1.5 mb-1">
            <UserX size={14} className="text-danger" />
            <span
              className="text-[11px] font-bold text-text-muted uppercase tracking-wider"
              style={{ fontFamily: "Sora, sans-serif" }}
            >
              Absent
            </span>
          </div>
          <p className="text-2xl font-bold text-danger" style={{ fontFamily: "Sora, sans-serif" }}>
            {Math.max(0, totalAssigned - presentCount)}
            <span className="text-[12px] text-text-muted font-normal">/{totalAssigned}</span>
          </p>
        </div>
      </div>

      {/* Scanner Section — only for today, not past dates */}
      {selectedDate >= today && (
      <div className="card p-5 mb-5 animate-fade-in stagger-4" style={{ opacity: 0 }}>
        {/* Mode + Half Day - Minimalist */}
        <div className="flex items-center gap-3 mb-4">
          <div className="inline-flex items-center gap-1 p-1 bg-background rounded-lg">
            <button
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-semibold border-0 bg-success text-white"
              style={{ fontFamily: "Sora, sans-serif" }}
              disabled
            >
              <LogIn size={13} /> Check-in
            </button>
          </div>
          <label className="flex items-center gap-1.5 text-[12px] font-medium text-text-secondary cursor-pointer select-none">
            <input
              type="checkbox"
              checked={scanHalfDay}
              onChange={(e) => setScanHalfDay(e.target.checked)}
              className="w-3.5 h-3.5 accent-amber-500 cursor-pointer"
            />
            Half Day
          </label>
        </div>

        {/* Scan Input - Clean & Minimal */}
        <div className="flex items-center gap-3 p-3 bg-background rounded-xl border border-border-light focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/10 transition-all">
          <Scan size={16} className="text-text-muted flex-shrink-0" />
          <input
            ref={scanInputRef}
            type="text"
            value={scanInput}
            onChange={(e) => handleScanInputChange(e.target.value)}
            onKeyDown={handleScanKeyDown}
            placeholder={`Scan or type ID (e.g. SEC24IT032)`}
            className="flex-1 bg-transparent border-0 outline-none text-[13px] font-mono text-text-primary placeholder:text-text-muted"
            autoFocus
          />
          {scanInput.trim() && (
            <button
              onClick={processScan}
              disabled={processing}
              className="px-4 py-1.5 rounded-lg text-[11px] font-semibold border-0 cursor-pointer transition-all flex-shrink-0 disabled:opacity-50 bg-success text-white hover:bg-success/90"
              style={{ fontFamily: "Sora, sans-serif" }}
            >
              {processing ? (
                <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                "Check-in"
              )}
            </button>
          )}
        </div>

        {/* Scanned IDs Preview (live as user types / scanner appends) */}
        {scannedIds.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {scannedIds.map((id, idx) => (
              <span
                key={idx}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-primary-light text-primary text-[11px] font-bold font-mono"
                style={{ fontFamily: "Sora, sans-serif" }}
              >
                {id}
              </span>
            ))}
            <button
              onClick={() => setScanInput("")}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-danger-light text-danger text-[10px] font-semibold border-0 cursor-pointer hover:bg-danger/15 transition-colors"
              style={{ fontFamily: "Sora, sans-serif" }}
            >
              <Trash2 size={10} /> Clear
            </button>
          </div>
        )}

        {/* Feedback */}
        {feedbackMsg && (
          <div
            className={`mt-3 px-3 py-2 rounded-lg text-[12px] font-medium flex items-center gap-2 ${
              feedbackMsg.type === "success"
                ? "bg-success-light text-success"
                : "bg-danger-light text-danger"
            }`}
          >
            {feedbackMsg.type === "success" ? (
              <CheckCircle2 size={14} />
            ) : (
              <AlertCircle size={14} />
            )}
            {feedbackMsg.text}
          </div>
        )}

        {/* Not eligible (completed or expired) IDs */}
        {notEligibleList.length > 0 && (
          <div className="mt-3 px-3 py-2 rounded-lg bg-danger-light text-danger text-[12px] font-medium flex items-start gap-2">
            <AlertCircle size={14} className="mt-0.5 flex-shrink-0" />
            <div>
              <span className="font-bold">Rejected (Completed / After End Date):</span>{" "}
              {notEligibleList.map((id, idx) => (
                <span key={idx} className="font-mono">
                  {id}
                  {idx < notEligibleList.length - 1 ? ", " : ""}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Not found IDs */}
        {notFound.length > 0 && (
          <div className="mt-3 px-3 py-2 rounded-lg bg-warning-light text-warning text-[12px] font-medium flex items-start gap-2">
            <AlertCircle size={14} className="mt-0.5 flex-shrink-0" />
            <div>
              <span className="font-bold">Not found:</span>{" "}
              {notFound.map((id, idx) => (
                <span key={idx} className="font-mono">
                  {id}
                  {idx < notFound.length - 1 ? ", " : ""}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Last Scan Results */}
        {scanResults.length > 0 && (
          <div className="mt-4">
            <h3
              className="text-[11px] font-bold text-text-muted uppercase tracking-wider mb-2"
              style={{ fontFamily: "Sora, sans-serif" }}
            >
              Last Scan Results
            </h3>
            <div className="space-y-1.5">
              {scanResults.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between p-2.5 rounded-lg bg-surface-secondary/50 border border-border-light"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-full bg-primary-light flex items-center justify-center">
                      <span
                        className="text-[10px] font-bold text-primary"
                        style={{ fontFamily: "Sora, sans-serif" }}
                      >
                        {r.student_name
                          .split(" ")
                          .map((n) => n[0])
                          .join("")
                          .slice(0, 2)}
                      </span>
                    </div>
                    <div>
                      <p className="text-[12px] font-medium text-text-primary">
                        {r.student_name}
                      </p>
                      <p className="text-[10px] text-text-muted font-mono">{r.regno}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    {r.check_in && (
                      <span className="text-[10px] text-success font-medium">
                        In: {new Date(r.check_in).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    )}
                    {r.check_out && (
                      <span className="text-[10px] text-blue-600 font-medium">
                        Out: {new Date(r.check_out).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    )}
                    <CheckCircle2 size={14} className="text-success" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      )}

      {/* Today's Attendance List */}
      <div className="card animate-fade-in stagger-5" style={{ opacity: 0 }}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 border-b border-border-light">
          <h2
            className="text-[13px] font-semibold text-text-primary"
            style={{ fontFamily: "Sora, sans-serif" }}
          >
            {new Date(`${selectedDate}T00:00:00`).toLocaleDateString("en-IN", {
              weekday: "long",
              day: "2-digit",
              month: "long",
              year: "numeric",
            })}{" "}
            — {presentCount} Present
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {unmarkedStudents.length > 0 && (
              <button
                type="button"
                onClick={handleMarkUnmarkedAbsent}
                disabled={markingUnmarkedAbsent}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-danger-light text-danger hover:bg-danger/15 text-[11px] font-semibold border border-danger/20 cursor-pointer transition-colors disabled:opacity-50 whitespace-nowrap"
                style={{ fontFamily: "Sora, sans-serif" }}
                title="Mark all currently unmarked eligible students as Absent and send absence email alerts"
              >
                <UserX size={13} />
                {markingUnmarkedAbsent
                  ? "Saving..."
                  : `Mark ${unmarkedStudents.length} Unmarked Absent`}
              </button>
            )}
            <div className="flex items-center justify-center bg-primary-light rounded-lg px-2.5 py-2 flex-shrink-0">
              <Search size={14} className="text-primary" />
            </div>
            <input
              type="text"
              placeholder="Search..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="input-field text-[12px] w-full sm:w-56"
            />
          </div>
        </div>

        {sortedStudents.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-text-muted">
            <Users size={32} strokeWidth={1.2} className="mb-2 opacity-40" />
            <p
              className="text-[13px] font-medium"
              style={{ fontFamily: "Sora, sans-serif" }}
            > 
              {presentCount === 0
                ? "No attendance recorded yet. Start scanning!"
                : "No matching students"}
            </p>
          </div>
        ) : (
          <div className="p-3 lg:p-4">
            
            {/* Mobile Card List */}
            <div className="lg:hidden space-y-2">
              
              {sortedStudents.filter((s) => {
                if (!searchQuery) return true;
                const q = searchQuery.toLowerCase();
                return s.fullName.toLowerCase().includes(q) || s.enrollmentId.toLowerCase().includes(q);
              }).map((s, index) => {
                const log = existingLogs.find((l) => l.studentId === s.id);
                const isPresent = log ? log.isPresent : (attendance[s.id] ?? false);
                const isHalfDay = Boolean(isPresent && log?.isHalfDay);

                return (
                  <div
                    key={s.id}
                    className="p-3 rounded-lg border border-border-light bg-surface"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="text-[10px] font-bold text-text-muted w-5 text-center"
                          style={{ fontFamily: "Sora, sans-serif" }}
                        >
                          {index + 1}
                        </span>
                        <div className="w-8 h-8 rounded-full bg-primary-light flex items-center justify-center">
                          <span
                            className="text-[10px] font-bold text-primary"
                            style={{ fontFamily: "Sora, sans-serif" }}
                          >
                            {s.fullName
                              .split(" ")
                              .map((n) => n[0])
                              .join("")
                              .slice(0, 2)}
                          </span>
                        </div>
                        <div>
                          <p className="text-[12px] font-semibold text-text-primary">
                            {s.fullName}
                          </p>
                          <p className="text-[10px] text-text-muted font-mono">
                            {s.enrollmentId}
                          </p>
                        </div>
                      </div>
                      {isHalfDay ? (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold text-amber-900 border border-amber-400/50"
                          style={{ background: "linear-gradient(90deg, rgba(16, 185, 129, 0.28) 50%, rgba(245, 158, 11, 0.34) 50%)" }}
                        >
                          Half Day (0.5)
                        </span>
                      ) : isPresent ? (
                        <CheckCircle2 size={14} className="text-success" />
                      ) : log && !log.isPresent ? (
                        <XCircle size={14} className="text-danger" />
                      ) : (
                        <span className="text-[10px] text-text-muted">Not marked</span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 mt-2 pt-2 border-t border-border-light text-[10px] text-text-muted">
                      {log?.checkIn ? (
                        <span className="text-success font-medium">
                          In: {new Date(log.checkIn).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                        </span>
                      ) : (
                        <span>Status: {s.status}</span>
                      )}
                      {log && isPresent ? (
                        <button
                          type="button"
                          onClick={() => handleToggleHalfDay(log.id, !log.isHalfDay)}
                          disabled={updatingHalfDayId === log.id}
                          className={`px-2 py-0.5 rounded font-semibold border cursor-pointer text-[10px] ${
                            log.isHalfDay
                              ? "border-amber-400 text-amber-900"
                              : "border-border text-text-secondary bg-surface"
                          }`}
                          style={
                            log.isHalfDay
                              ? { background: "linear-gradient(90deg, rgba(16, 185, 129, 0.24) 50%, rgba(245, 158, 11, 0.3) 50%)" }
                              : undefined
                          }
                        >
                          {log.isHalfDay ? "Half Day (0.5)" : "Full Day (1.0)"}
                        </button>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleMarkStatus(s.id, true)}
                            disabled={savingAttendanceId === s.id}
                            className="px-2 py-0.5 rounded font-semibold border border-success/30 bg-success-light/40 text-success cursor-pointer text-[10px] disabled:opacity-50"
                          >
                            Present
                          </button>
                          {(!log || log.isPresent) && (
                            <button
                              type="button"
                              onClick={() => handleMarkStatus(s.id, false)}
                              disabled={savingAttendanceId === s.id}
                              className="px-2 py-0.5 rounded font-semibold border border-danger/30 bg-danger-light text-danger cursor-pointer text-[10px] disabled:opacity-50"
                            >
                              Absent
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <table className="w-full hidden lg:table">
              <thead>
                <tr className="border-b border-border-light">
                  {["Student", "Department", "Check-in", "Status / Day Type", ""].map(
                    (h) => (
                      <th
                        key={h}
                        className="text-left text-[10px] font-bold text-text-muted uppercase tracking-wider pb-2.5 pr-4"
                        style={{ fontFamily: "Sora, sans-serif" }}
                      >
                        {h}
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody>
                {sortedStudents.filter((s) => {
                  if (!searchQuery) return true;
                  const q = searchQuery.toLowerCase();
                  return s.fullName.toLowerCase().includes(q) || s.enrollmentId.toLowerCase().includes(q);
                }).map((s) => {
  const log = existingLogs.find((l) => l.studentId === s.id);
  const isPresent = log ? log.isPresent : (attendance[s.id] ?? false);

  return (
    <tr
      key={s.id}
      className="table-row border-b border-border-light last:border-0"
    >
      <td className="py-2.5 pr-4">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-full bg-primary-light flex items-center justify-center">
            <span
              className="text-[10px] font-bold text-primary"
              style={{ fontFamily: "Sora, sans-serif" }}
            >
              {s.fullName
                .split(" ")
                .map((n) => n[0])
                .join("")
                .slice(0, 2)}
            </span>
          </div>
          <div>
            <p className="text-[12px] font-medium text-text-primary">
              {s.fullName}
            </p>
            <p className="text-[10px] text-text-muted font-mono">
              {s.enrollmentId}
            </p>
          </div>
        </div>
      </td>

      <td className="py-2.5 pr-4 text-[12px] text-text-secondary">
        {s.department || "—"}
      </td>

      <td className="py-2.5 pr-4">
        <div className="flex items-center gap-2">
          {log?.checkIn ? (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-success-light text-success text-[11px] font-medium">
              <LogIn size={11} />
              {new Date(log.checkIn).toLocaleTimeString("en-IN", {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          ) : (
            <span className="text-[11px] text-text-muted">—</span>
          )}
        </div>
      </td>

      <td className="py-2.5 pr-4 text-[11px] text-text-secondary">
        {log && isPresent ? (
          <button
            type="button"
            onClick={() => handleToggleHalfDay(log.id, !log.isHalfDay)}
            disabled={updatingHalfDayId === log.id}
            title="Click to switch between Full Day (1.0) and Half Day (0.5)"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-semibold border cursor-pointer transition-all text-[11px] ${
              log.isHalfDay
                ? "border-amber-400/70 text-amber-900"
                : "border-success/30 bg-success-light/40 text-success hover:bg-success-light"
            }`}
            style={
              log.isHalfDay
                ? { background: "linear-gradient(90deg, rgba(16, 185, 129, 0.25) 50%, rgba(245, 158, 11, 0.35) 50%)" }
                : undefined
            }
          >
            {log.isHalfDay ? "Half Day (0.5)" : "Full Day (1.0)"}
          </button>
        ) : (
          <div className="flex items-center gap-1.5">
            {log && !log.isPresent && (
              <span className="inline-flex px-2 py-0.5 rounded bg-danger-light text-danger text-[10px] font-semibold mr-1">
                Absent
              </span>
            )}
            <button
              type="button"
              onClick={() => handleMarkStatus(s.id, true)}
              disabled={savingAttendanceId === s.id}
              className="px-2 py-1 rounded-md font-semibold border border-success/30 bg-success-light/40 text-success hover:bg-success-light cursor-pointer text-[10px] disabled:opacity-50"
            >
              Present
            </button>
            {!log && (
              <button
                type="button"
                onClick={() => handleMarkStatus(s.id, false)}
                disabled={savingAttendanceId === s.id}
                className="px-2 py-1 rounded-md font-semibold border border-danger/30 bg-danger-light text-danger hover:bg-danger/15 cursor-pointer text-[10px] disabled:opacity-50"
              >
                Absent
              </button>
            )}
          </div>
        )}
      </td>

      <td
        className="py-2.5"
        onClick={(e) => e.stopPropagation()}
      >
        <Link
          href={`/attendance/${s.id}`}
          className="p-1.5 rounded text-text-muted hover:text-primary hover:bg-primary-50 transition-all no-underline inline-flex"
          title="View history"
        >
          View
        </Link>
      </td>
    </tr>
  );
})}
              </tbody>
            </table>
          </div>
        )}

        {sortedStudents.length > 0 && (
          <div className="px-4 py-3 border-t border-border-light flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-text-muted">
              {presentCount} of {totalCount} marked present
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
