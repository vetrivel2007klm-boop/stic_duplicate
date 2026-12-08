"use client";

import { use, useMemo, useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useApp, useLiveSync } from "@/lib/store";
import { api } from "@/lib/api";
import { AttendanceLog } from "@/lib/types";
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Calendar,
  TrendingUp,
  BarChart3,
  Download,
  Moon,
  Clock,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

export default function StudentAttendancePage({
  params,
}: {
  params: Promise<{ studentId: string }>;
}) {
  const { studentId } = use(params);
  const { state, loadStudents } = useApp();
  const [attendance, setAttendance] = useState<AttendanceLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [backHref, setBackHref] = useState("/attendance");
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth(), 1);
  });

  const student = state.students.find((s) => s.id === studentId);

  const loadAttendance = useCallback(async () => {
    try {
      const logs = await api.getAttendanceByStudent(studentId);
      setAttendance(logs);
      if (logs.length > 0) {
        const latestLog = [...logs].sort((a, b) => b.date.localeCompare(a.date))[0];
        const [year, month] = latestLog.date.slice(0, 10).split("-").map(Number);
        setCalendarMonth(new Date(year, month - 1, 1));
      }
    } catch (err) {
      console.error("Failed to load attendance:", err);
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("from") === "student") {
      const page = Number.parseInt(params.get("page") || sessionStorage.getItem("students_current_page") || "1", 10);
      const query = new URLSearchParams();
      if (Number.isFinite(page) && page > 1) query.set("page", String(page));
      if (params.get("edit") === "1") query.set("edit", "1");
      const qs = query.toString();
      setBackHref(qs ? `/students/${studentId}?${qs}` : `/students/${studentId}`);
    } else {
      setBackHref("/attendance");
    }
    void loadStudents();
    void loadAttendance();
  }, [loadStudents, loadAttendance, studentId]);

  useLiveSync(() => Promise.all([loadStudents(), loadAttendance()]));

  // Only recorded attendance is shown. Empty dates are not assumed to be absent.
  const fullAttendance = useMemo(() => {
    return [...attendance].sort((a, b) => a.date.localeCompare(b.date));
  }, [attendance]);

  const stats = useMemo(() => {
    const total = fullAttendance.length;
    const halfDays = fullAttendance.filter((a) => a.isPresent && a.isHalfDay).length;
    const fullDays = fullAttendance.filter((a) => a.isPresent && !a.isHalfDay).length;
    const present = Math.round((fullDays + halfDays * 0.5) * 10) / 10;
    const absent = fullAttendance.filter((a) => !a.isPresent).length;
    const rate = total > 0 ? Math.round((present / total) * 1000) / 10 : 0;
    const nightStays = fullAttendance.filter((a) => a.isNightStay).length;

    const monthlyData: Record<string, { present: number; absent: number; total: number }> = {};
    fullAttendance.forEach((a) => {
      const month = a.date.substring(0, 7);
      if (!monthlyData[month]) monthlyData[month] = { present: 0, absent: 0, total: 0 };
      monthlyData[month].total++;
      if (a.isPresent) monthlyData[month].present += a.isHalfDay ? 0.5 : 1;
      else monthlyData[month].absent++;
    });
    for (const m of Object.keys(monthlyData)) {
      monthlyData[m].present = Math.round(monthlyData[m].present * 10) / 10;
    }

    return { total, present, absent, rate, nightStays, halfDays, monthlyData };
  }, [fullAttendance]);

  const attendanceByDate = useMemo(
    () => new Map(fullAttendance.map((log) => [log.date.slice(0, 10), log])),
    [fullAttendance]
  );
  const calendarDays = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDayOffset = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPreviousMonth = new Date(year, month, 0).getDate();

    return Array.from({ length: 42 }, (_, index) => {
      const dayNumber = index - firstDayOffset + 1;
      if (dayNumber < 1) return { date: new Date(year, month - 1, daysInPreviousMonth + dayNumber), isCurrentMonth: false };
      if (dayNumber > daysInMonth) return { date: new Date(year, month + 1, dayNumber - daysInMonth), isCurrentMonth: false };
      return { date: new Date(year, month, dayNumber), isCurrentMonth: true };
    });
  }, [calendarMonth]);

  const formatDateKey = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const downloadCSV = () => {
    if (!student) return;
    const header = ["Date", "Day", "Status", "Check In", "Check Out", "Night Stay", "Half Day"];
    const rows = [...fullAttendance]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((log) => {
        const d = new Date(log.date);
        const checkIn = log.checkIn ? new Date(log.checkIn).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "-";
        const checkOut = log.checkOut ? new Date(log.checkOut).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "-";
        return [
          log.date,
          d.toLocaleDateString("en-IN", { weekday: "long" }),
          log.isPresent ? "Present" : "Absent",
          checkIn,
          checkOut,
          log.isNightStay ? "Yes" : "No",
          log.isHalfDay ? "Yes" : "No",
        ];
      });

    const csv = [header, ...rows].map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const d = new Date();
    a.download = `${student.fullName.replace(/\s+/g, "_")}_Attendance_${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (!student) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-text-muted">
        <p className="text-[14px] font-medium" style={{ fontFamily: "Sora, sans-serif" }}>
          Student not found
        </p>
        <Link href="/attendance" className="btn-primary mt-4 no-underline">
          Back to Attendance
        </Link>
      </div>
    );
  }

  const initials = student.fullName.split(" ").map((n) => n[0]).join("").slice(0, 2);

  return (
    <div className="max-w-[820px] mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-5 animate-fade-in">
        <div className="flex items-center gap-3">
          <Link
            href={backHref}
            className="p-2 rounded-lg border border-border hover:bg-surface transition-all no-underline text-text-secondary"
          >
            <ArrowLeft size={16} />
          </Link>
          <div>
            <h1
              className="text-xl font-bold text-text-primary"
              style={{ fontFamily: "Sora, sans-serif" }}
            >
              Attendance History
            </h1>
            <p className="text-text-secondary text-[12px] mt-0.5">{student.fullName}</p>
          </div>
        </div>
        <button
          onClick={downloadCSV}
          disabled={fullAttendance.length === 0}
          className="btn-secondary flex items-center gap-2 text-[12px] py-2 px-3 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Download size={14} />
          Export CSV
        </button>
      </div>

      {/* Student Info */}
      <div className="card p-4 mb-4 animate-fade-in stagger-1" style={{ opacity: 0 }}>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-light flex items-center justify-center flex-shrink-0">
            <span className="text-[13px] font-bold text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
              {initials}
            </span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[14px] font-semibold text-text-primary truncate" style={{ fontFamily: "Sora, sans-serif" }}>
              {student.fullName}
            </p>
            <p className="text-[11px] text-text-muted truncate">
              {student.enrollmentId}
              {student.internship ? ` · ${student.internship}` : ""}
              {student.college ? ` · ${student.college}` : ""}
            </p>
          </div>
          <Link href={`/students/${student.id}`} className="btn-secondary py-1.5 px-2.5 text-[11px] no-underline flex-shrink-0">
            Profile
          </Link>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 mb-4">
        {[
          { label: "Total Days", value: stats.total, icon: Calendar, color: "text-primary", bg: "bg-primary-light" },
          { label: "Present", value: stats.present, icon: CheckCircle2, color: "text-success", bg: "bg-success-light" },
          { label: "Absent", value: stats.absent, icon: XCircle, color: "text-danger", bg: "bg-danger-light" },
          { label: "Rate", value: `${stats.rate}%`, icon: TrendingUp, color: stats.rate >= 80 ? "text-success" : stats.rate >= 60 ? "text-warning" : "text-danger", bg: stats.rate >= 80 ? "bg-success-light" : stats.rate >= 60 ? "bg-warning-light" : "bg-danger-light" },
          { label: "Night Stays", value: stats.nightStays, icon: Moon, color: "text-indigo-600", bg: "bg-indigo-50" },
          { label: "Half Days", value: stats.halfDays, icon: Clock, color: "text-amber-600", bg: "bg-amber-50" },
        ].map((s, i) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className={`card p-3 lg:p-4 animate-fade-in stagger-${i + 2}`} style={{ opacity: 0 }}>
              <div className={`w-7 h-7 rounded-lg ${s.bg} flex items-center justify-center mb-2`}>
                <Icon size={14} className={s.color} />
              </div>
              <p className="text-xl font-bold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
                {s.value}
              </p>
              <p className="text-[10px] text-text-muted">{s.label}</p>
            </div>
          );
        })}
      </div>

      {/* Monthly Breakdown */}
      {Object.keys(stats.monthlyData).length > 0 && (
        <div className="card p-4 mb-4 animate-fade-in stagger-4" style={{ opacity: 0 }}>
          <div className="flex items-center gap-2 mb-3">
            <BarChart3 size={14} className="text-primary" />
            <h2 className="text-[13px] font-semibold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
              Monthly Breakdown
            </h2>
          </div>
          <div className="space-y-3">
            {Object.entries(stats.monthlyData)
              .sort(([a], [b]) => b.localeCompare(a))
              .map(([month, data]) => {
                const rate = Math.round((data.present / data.total) * 100);
                const monthLabel = new Date(month + "-01").toLocaleDateString("en-IN", { month: "long", year: "numeric" });
                const barColor = rate >= 80 ? "#059669" : rate >= 60 ? "#D97706" : "#DC2626";
                return (
                  <div key={month}>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[12px] text-text-secondary font-medium">{monthLabel}</span>
                      <div className="flex items-center gap-3 text-[11px]">
                        <span className="text-success font-medium">{data.present}P</span>
                        <span className="text-danger font-medium">{data.absent}A</span>
                        <span className="text-text-muted">{rate}%</span>
                      </div>
                    </div>
                    <div className="h-2 bg-border-light rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${rate}%`, background: barColor }}
                      />
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* Attendance Calendar */}
      <div className="card animate-fade-in stagger-5" style={{ opacity: 0 }}>
        <div className="flex flex-col gap-4 border-b border-border-light p-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-[13px] font-semibold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
            Attendance Calendar
          </h2>
          <div className="flex items-center gap-2 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1 rounded-full bg-success-light px-2.5 py-1 text-success"><CheckCircle2 size={12} /> {stats.present} Present</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-danger-light px-2.5 py-1 text-danger"><XCircle size={12} /> {stats.absent} Absent</span>
          </div>
        </div>

        {fullAttendance.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-text-muted">
            <Calendar size={28} strokeWidth={1.2} className="mb-2 opacity-40" />
            <p className="text-[13px] font-medium" style={{ fontFamily: "Sora, sans-serif" }}>
              No attendance records found
            </p>
          </div>
        ) : (
          <div className="p-4 sm:p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h3 className="text-lg font-bold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
                {calendarMonth.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
              </h3>
              <div className="flex items-center gap-2">
                <button onClick={() => setCalendarMonth((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))} className="rounded-lg border border-border-light p-2 text-text-muted hover:bg-surface hover:text-primary" aria-label="Previous month">
                  <ChevronLeft size={16} />
                </button>
                <button onClick={() => setCalendarMonth((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))} className="rounded-lg border border-border-light p-2 text-text-muted hover:bg-surface hover:text-primary" aria-label="Next month">
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-2">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
                <div key={day} className="py-2 text-center text-[10px] font-bold uppercase tracking-wider text-text-muted sm:text-xs">{day}</div>
              ))}
              {calendarDays.map(({ date, isCurrentMonth }) => {
                const log = attendanceByDate.get(formatDateKey(date));
                const isWeekend = date.getDay() === 0 || date.getDay() === 6;
                const isHalfDay = Boolean(log?.isPresent && log.isHalfDay);
                const cellClass = log
                  ? isHalfDay
                    ? "border-amber-400/60 text-amber-900"
                    : log.isPresent
                    ? "border-success/30 bg-success-light/30 text-success"
                    : "border-danger/30 bg-danger-light/30 text-danger"
                  : isWeekend
                  ? "border-border-light bg-surface/40 text-text-muted"
                  : "border-border-light bg-white text-text-primary";

                return (
                  <div
                    key={formatDateKey(date)}
                    style={
                      isHalfDay
                        ? { background: "linear-gradient(135deg, rgba(16, 185, 129, 0.24) 50%, rgba(245, 158, 11, 0.28) 50%)" }
                        : undefined
                    }
                    className={`min-h-20 rounded-xl border p-2 sm:min-h-28 sm:p-3 ${cellClass} ${!isCurrentMonth ? 'opacity-35' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-1">
                      <span className="text-xs font-bold sm:text-sm">{date.getDate()}</span>
                      {log && (log.isPresent ? <CheckCircle2 size={15} className={isHalfDay ? "text-amber-700" : undefined} /> : <XCircle size={15} />)}
                    </div>
                    {log ? (
                      <div className="mt-3 space-y-1">
                        <span
                          className={`inline-flex rounded-md px-1.5 py-0.5 text-[9px] font-bold sm:text-[10px] ${
                            isHalfDay
                              ? "text-amber-950 border border-amber-400/50"
                              : log.isPresent
                              ? "bg-success/15"
                              : "bg-danger/15"
                          }`}
                          style={
                            isHalfDay
                              ? { background: "linear-gradient(90deg, rgba(16, 185, 129, 0.3) 50%, rgba(245, 158, 11, 0.35) 50%)" }
                              : undefined
                          }
                        >
                          {isHalfDay ? "Half Day (0.5)" : log.isPresent ? "Present" : "Absent"}
                        </span>
                        {log.isNightStay && <span className="block text-[9px] font-medium text-indigo-700">Night stay</span>}
                      </div>
                    ) : isCurrentMonth && isWeekend ? <span className="mt-3 block text-[9px] text-text-muted">Weekend</span> : null}
                  </div>
                );
              })}
            </div>
            <p className="mt-4 text-xs text-text-muted">
              Green = Full Day · Half Green/Amber = Half Day (0.5) · Red = Absent.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
