"use client";
import { useRouter } from "next/navigation";
import { useApp, useLiveSync } from "@/lib/store";
import Link from "next/link";
import {
  Users,
  ClipboardCheck,
  ArrowRight,
  Clock,
  AlertCircle,
  TrendingUp,
  TrendingDown,
  Building2,
  Activity,
  Target,
  BarChart3,
  AlertTriangle,
  CheckCircle2,
  Info,
  Calendar,
  Zap,
  X,
  ChevronRight,
  Award,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";

export default function DashboardPage() {
  
  const router = useRouter();
  const { state, loadStudents, loadAttendanceForDate } = useApp();

  const { students, attendanceLogs, loading } = state;

  const [selectedDepartment, setSelectedDepartment] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  useEffect(() => {
    void loadStudents();
    void loadAttendanceForDate(today);
  }, [today, loadStudents, loadAttendanceForDate]);

  useLiveSync(() => loadAttendanceForDate(today));

  const activeStudents = students.filter((s) => s.status === "Assigned");
  const pendingStudents = students.filter((s) => s.status === "Pending");
  const completedStudents = students.filter((s) => s.status === "NIL" && s.completedAt);
  const studyingStudents = students.filter((s) => s.status === "Studying");

  const todayLogs = attendanceLogs.filter((l) => l.date === today);
  const todayPresent = todayLogs.filter((l) => l.isPresent).length;

  const totalFootprint = students.filter((s) => (s.status !== "NIL" || s.completedAt) && s.status !== "Studying").length;
  const activeFootprint = activeStudents.length;

  const recentStudents = [...students]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5);

  const last7DaysAttendance = useMemo(() => {
    const trends = [];
    for (let i = 6; i >= 0; i--) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      const dateStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
      const dayLogs = attendanceLogs.filter((l) => l.date === dateStr);
      const present = dayLogs.filter((l) => l.isPresent).length;
      trends.push({
        date: dateStr,
        day: date.toLocaleDateString("en-US", { weekday: "short" }),
        present,
        absent: activeStudents.length - present,
        rate: activeStudents.length > 0 ? Math.round((present / activeStudents.length) * 100) : 0,
      });
    }
    return trends;
  }, [attendanceLogs, activeStudents.length]);

  const attendanceTrend = useMemo(() => {
    if (last7DaysAttendance.length < 2) return 0;
    return last7DaysAttendance[6].rate - last7DaysAttendance[5].rate;
  }, [last7DaysAttendance]);

  const completionRate = totalFootprint > 0 ? Math.round((completedStudents.length / totalFootprint) * 100) : 0;

  const avgAttendanceRate = useMemo(() => {
    if (activeStudents.length === 0) return 0;
    let totalRate = 0;
    let count = 0;
    activeStudents.forEach((s) => {
      const logs = attendanceLogs.filter((l) => l.studentId === s.id);
      const present = logs.filter((l) => l.isPresent).length;
      const total = logs.length;
      if (total > 0) { totalRate += (present / total) * 100; count++; }
    });
    return count > 0 ? Math.round(totalRate / count) : 0;
  }, [activeStudents, attendanceLogs]);

  const criticalAlerts = useMemo(() => {
    const alerts: Array<{ type: "high" | "medium" | "low"; message: string; action: string; href: string }> = [];
    const endingSoon = activeStudents.filter((s) => {
      const daysLeft = Math.ceil((new Date(s.endDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
      return daysLeft <= 7 && daysLeft >= 0;
    });
    if (endingSoon.length > 0) alerts.push({ type: "high", message: `${endingSoon.length} internship${endingSoon.length > 1 ? "s" : ""} ending in 7 days`, action: "Review", href: "/students" });
    const lowAttendanceStudents = activeStudents.filter((s) => {
      const logs = attendanceLogs.filter((l) => l.studentId === s.id);
      const present = logs.filter((l) => l.isPresent).length;
      const total = logs.length;
      return total > 5 && present / total < 0.7;
    });
    if (lowAttendanceStudents.length > 0) alerts.push({ type: "medium", message: `${lowAttendanceStudents.length} student${lowAttendanceStudents.length > 1 ? "s" : ""} with low attendance`, action: "View", href: "/students" });
    if (attendanceTrend < -10) alerts.push({ type: "high", message: `Attendance dropped ${Math.abs(attendanceTrend)}% from yesterday`, action: "Trends", href: "/attendance" });
    if (pendingStudents.length > 0) alerts.push({ type: "low", message: `${pendingStudents.length} student${pendingStudents.length > 1 ? "s" : ""} awaiting activation`, action: "Activate", href: "/students" });
    return alerts;
  }, [activeStudents, attendanceLogs, pendingStudents, attendanceTrend]);

  const studentsNeedingAttention = useMemo(() => {
    return activeStudents.filter((s) => {
      const daysLeft = Math.ceil((new Date(s.endDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
      if (daysLeft <= 15 && daysLeft >= 0) return true;
      const logs = attendanceLogs.filter((l) => l.studentId === s.id);
      const present = logs.filter((l) => l.isPresent).length;
      const total = logs.length;
      if (total > 5 && present / total < 0.75) return true;
      return false;
    }).slice(0, 5);
  }, [activeStudents, attendanceLogs]);

  const departmentStats = useMemo(() => {
    const deptMap = new Map<string, { total: number; active: number; completed: number; attendance: number }>();
    students.forEach((s) => {
      const dept = s.department || "Unknown";
      if (!deptMap.has(dept)) deptMap.set(dept, { total: 0, active: 0, completed: 0, attendance: 0 });
      const stat = deptMap.get(dept)!;
      if ((s.status !== "NIL" || s.completedAt) && s.status !== "Studying") {
        stat.total++;
        if (s.status === "Assigned") {
          stat.active++;
          const logs = attendanceLogs.filter((l) => l.studentId === s.id);
          const present = logs.filter((l) => l.isPresent).length;
          const total = logs.length;
          if (total > 0) stat.attendance += (present / total) * 100;
        }
        if (s.status === "NIL" && s.completedAt) stat.completed++;
      }
    });
    return Array.from(deptMap.entries())
      .map(([dept, stats]) => ({
        dept,
        ...stats,
        avgAttendance: stats.active > 0 ? Math.round(stats.attendance / stats.active) : 0,
        utilization: stats.total > 0 ? Math.round((stats.active / stats.total) * 100) : 0,
      }))
      .sort((a, b) => b.active - a.active);
  }, [students, attendanceLogs]);

  const topPerformers = useMemo(() => {
    return activeStudents
      .map((s) => {
        const logs = attendanceLogs.filter((l) => l.studentId === s.id);
        const present = logs.filter((l) => l.isPresent).length;
        const total = logs.length;
        return { ...s, attendanceRate: total > 0 ? (present / total) * 100 : 0, presentDays: present, totalDays: total };
      })
      .filter((s) => s.totalDays > 5)
      .sort((a, b) => b.attendanceRate - a.attendanceRate)
      .slice(0, 5);
  }, [activeStudents, attendanceLogs]);

  const selectedDepartmentData = useMemo(() => {
    if (!selectedDepartment) return null;
    const deptStudents = students.filter((s) => s.department === selectedDepartment);
    const deptActive = deptStudents.filter((s) => s.status === "Assigned");
    const deptPending = deptStudents.filter((s) => s.status === "Pending");
    const deptCompleted = deptStudents.filter((s) => s.status === "NIL" && s.completedAt);
    const deptStudying = deptStudents.filter((s) => s.status === "Studying");
    const deptNil = deptStudents.filter((s) => s.status === "NIL" && !s.completedAt);
    const studentsWithAttendance = deptActive.map((s) => {
      const logs = attendanceLogs.filter((l) => l.studentId === s.id);
      const present = logs.filter((l) => l.isPresent).length;
      const total = logs.length;
      return { ...s, presentDays: present, totalDays: total, attendanceRate: total > 0 ? (present / total) * 100 : 0 };
    }).sort((a, b) => b.attendanceRate - a.attendanceRate);
    let avgAttendance = 0;
    if (deptActive.length > 0) {
      avgAttendance = Math.round(studentsWithAttendance.reduce((sum, s) => sum + s.attendanceRate, 0) / deptActive.length);
    }
    const totalInterns = deptStudents.filter((s) => s.status !== "NIL" && s.status !== "Studying").length;
    return {
      name: selectedDepartment,
      totalStudents: deptStudents.length,
      totalInterns,
      active: deptActive.length,
      pending: deptPending.length,
      completed: deptCompleted.length,
      studying: deptStudying.length,
      nil: deptNil.length,
      avgAttendance,
      utilization: totalInterns > 0 ? Math.round((deptActive.length / totalInterns) * 100) : 0,
      completionRate: totalInterns > 0 ? Math.round((deptCompleted.length / totalInterns) * 100) : 0,
      students: studentsWithAttendance,
      projects: [],
    };
  }, [selectedDepartment, students, attendanceLogs]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-6 h-6 border-2 border-primary/20 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  const todayRate = activeStudents.length > 0 ? Math.round((todayPresent / activeStudents.length) * 100) : 0;
  const maxBar = Math.max(...last7DaysAttendance.map((d) => d.present), 1);
  const endingSoonCount = activeStudents.filter((s) => {
    const daysLeft = Math.ceil((new Date(s.endDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    return daysLeft <= 7 && daysLeft >= 0;
  }).length;

  const RING_R = 40;
  const RING_C = 2 * Math.PI * RING_R;

  return (
    <div className="space-y-4">
      {/* ── Header ────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[10px] font-bold text-accent uppercase tracking-widest mb-0.5" style={{ fontFamily: "Sora, sans-serif" }}>
            Overview
          </p>
          <h1 className="text-xl font-bold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
            Dashboard
          </h1>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-text-muted bg-surface border border-border-light px-3 py-1.5 rounded-full">
          <Calendar size={11} />
          <span>{now.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
          <span className="w-px h-3 bg-border-light" />
          <Clock size={11} />
          <span>{now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}</span>
        </div>
      </div>

      {/* ── KPI Strip (5 metrics) ─────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5">
        {[
          { label: "Total Students", value: students.length, icon: Users, color: "#0D47A1", bg: "#E3F2FD" },
          { label: "Active Interns", value: activeFootprint, icon: Activity, color: "#059669", bg: "#ECFDF5", badge: totalFootprint > 0 ? `${Math.round((activeFootprint / totalFootprint) * 100)}%` : null },
          { label: "Today Present", value: `${todayPresent}/${activeStudents.length}`, icon: ClipboardCheck, color: "#7C3AED", bg: "#F5F3FF", badge: `${todayRate}%` },
          { label: "Avg Attendance", value: `${avgAttendanceRate}%`, icon: BarChart3, color: "#DB2777", bg: "#FCE7F3", badge: avgAttendanceRate >= 80 ? "Good" : avgAttendanceRate >= 70 ? "Fair" : "Low" },
          { label: "Ending Soon", value: endingSoonCount, icon: Calendar, color: "#D97706", bg: "#FEF3C7", badge: endingSoonCount > 0 ? "!" : null },
        ].map((item, i) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className={`card p-3 flex items-center gap-2.5 animate-fade-in stagger-${i + 1}`} style={{ opacity: 0 }}>
              <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: item.bg }}>
                <Icon size={15} style={{ color: item.color }} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[18px] font-bold text-text-primary leading-none" style={{ fontFamily: "Sora, sans-serif" }}>{item.value}</p>
                <p className="text-[10px] text-text-muted mt-0.5 truncate">{item.label}</p>
              </div>
              {item.badge && (
                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full flex-shrink-0" style={{ color: item.color, background: item.bg }}>
                  {item.badge}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* ── Main Row: Attendance | Status + Alerts ────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">

        {/* Attendance Overview — 7 cols */}
        <div className="lg:col-span-7 card p-4 animate-fade-in stagger-6" style={{ opacity: 0 }}>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Activity size={14} className="text-primary" />
              <h2 className="text-[13px] font-semibold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
                Attendance Overview
              </h2>
            </div>
            <Link href="/attendance" className="text-[11px] text-primary font-semibold flex items-center gap-0.5 no-underline hover:gap-1.5 transition-all">
              Details <ArrowRight size={11} />
            </Link>
          </div>

          <div className="flex items-center gap-5">
            {/* Ring Chart */}
            <div className="flex-shrink-0 relative">
              <svg width="100" height="100" viewBox="0 0 100 100">
                <circle cx="50" cy="50" r={RING_R} fill="none" stroke="#F1F5F9" strokeWidth="7" />
                <circle
                  cx="50" cy="50" r={RING_R}
                  fill="none"
                  stroke={todayRate >= 75 ? "#059669" : todayRate >= 50 ? "#D97706" : "#DC2626"}
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={RING_C}
                  strokeDashoffset={RING_C * (1 - todayRate / 100)}
                  transform="rotate(-90 50 50)"
                  className="transition-all duration-1000"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[20px] font-bold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>{todayRate}%</span>
                <span className="text-[9px] text-text-muted">Today</span>
              </div>
            </div>

            {/* 7-Day Bars */}
            <div className="flex-1 min-w-0">
              <div className="flex items-end gap-1.5 h-[52px]">
                {last7DaysAttendance.map((day, idx) => {
                  const isToday = idx === 6;
                  const barH = maxBar > 0 ? Math.max((day.present / maxBar) * 100, day.present > 0 ? 8 : 0) : 0;
                  return (
                    <div key={day.date} className="flex-1 flex flex-col items-center gap-0.5">
                      <span className="text-[8px] font-bold text-text-muted">{day.rate}%</span>
                      <div className="w-full flex items-end" style={{ height: "32px" }}>
                        <div
                          className={`w-full rounded-md transition-all duration-500 ${isToday ? "bg-primary" : "bg-primary/20"}`}
                          style={{ height: `${barH}%` }}
                        />
                      </div>
                      <span className={`text-[8px] font-medium ${isToday ? "text-primary font-bold" : "text-text-muted"}`}>{day.day}</span>
                    </div>
                  );
                })}
              </div>

              {/* Inline stats */}
              <div className="flex items-center gap-3 mt-3 pt-2.5 border-t border-border-light">
                <div>
                  <p className="text-[9px] text-text-muted">Avg/day</p>
                  <p className="text-[13px] font-bold text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
                    {Math.round(last7DaysAttendance.reduce((s, d) => s + d.present, 0) / 7)}
                  </p>
                </div>
                <div className="w-px h-5 bg-border-light" />
                <div>
                  <p className="text-[9px] text-text-muted">Peak</p>
                  <p className="text-[13px] font-bold text-green-600" style={{ fontFamily: "Sora, sans-serif" }}>
                    {Math.max(...last7DaysAttendance.map((d) => d.rate))}%
                  </p>
                </div>
                <div className="w-px h-5 bg-border-light" />
                <div>
                  <p className="text-[9px] text-text-muted">7d Avg</p>
                  <p className="text-[13px] font-bold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
                    {Math.round(last7DaysAttendance.reduce((s, d) => s + d.rate, 0) / 7)}%
                  </p>
                </div>
                {attendanceTrend !== 0 && (
                  <>
                    <div className="w-px h-5 bg-border-light" />
                    <div className={`flex items-center gap-0.5 text-[11px] font-bold ${attendanceTrend > 0 ? "text-green-600" : "text-red-500"}`}>
                      {attendanceTrend > 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                      {Math.abs(attendanceTrend)}%
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Status + Alerts — 5 cols */}
        <div className="lg:col-span-5 flex flex-col gap-3">

          {/* Status Distribution */}
          <div className="card p-4 animate-fade-in stagger-7" style={{ opacity: 0 }}>
            <div className="flex items-center gap-2 mb-3">
              <BarChart3 size={14} className="text-primary" />
              <h2 className="text-[13px] font-semibold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
                Student Status
              </h2>
              <span className="ml-auto text-[15px] font-bold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>{students.length}</span>
            </div>

            {/* Horizontal Stacked Bar */}
            <div className="flex h-2.5 rounded-full overflow-hidden mb-3">
              {[
                { count: activeStudents.length, color: "#059669" },
                { count: pendingStudents.length, color: "#D97706" },
                { count: completedStudents.length, color: "#0D47A1" },
                { count: studyingStudents.length, color: "#7C3AED" },
              ].map((seg, i) => {
                const pct = students.length > 0 ? (seg.count / students.length) * 100 : 0;
                return pct > 0 ? (
                  <div key={i} className="transition-all duration-700" style={{ width: `${pct}%`, background: seg.color }} />
                ) : null;
              })}
            </div>

            {/* Legend Grid */}
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
              {[
                { label: "Active", count: activeStudents.length, color: "#059669" },
                { label: "Pending", count: pendingStudents.length, color: "#D97706" },
                { label: "Completed", count: completedStudents.length, color: "#0D47A1" },
                { label: "Studying", count: studyingStudents.length, color: "#7C3AED" },
              ].map((item) => (
                <div key={item.label} className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-sm flex-shrink-0" style={{ background: item.color }} />
                  <span className="text-[11px] text-text-secondary flex-1">{item.label}</span>
                  <span className="text-[12px] font-bold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>{item.count}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Alerts */}
          <div className="card p-4 flex-1 animate-fade-in stagger-8" style={{ opacity: 0 }}>
            <div className="flex items-center gap-2 mb-2.5">
              <Zap size={14} className="text-accent" />
              <h2 className="text-[13px] font-semibold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
                Alerts
              </h2>
              {criticalAlerts.length > 0 && (
                <span className="ml-auto text-[9px] font-bold bg-red-500 text-white px-1.5 py-0.5 rounded-full">
                  {criticalAlerts.length}
                </span>
              )}
            </div>

            {criticalAlerts.length > 0 ? (
              <div className="space-y-1.5">
                {criticalAlerts.slice(0, 4).map((alert, idx) => {
                  const cfg = {
                    high: { dot: "bg-red-500", text: "text-red-600", bg: "bg-red-50 border-red-100" },
                    medium: { dot: "bg-amber-500", text: "text-amber-600", bg: "bg-amber-50 border-amber-100" },
                    low: { dot: "bg-blue-400", text: "text-blue-600", bg: "bg-blue-50 border-blue-100" },
                  }[alert.type];
                  return (
                    <Link key={idx} href={alert.href} className={`flex items-center gap-2 p-2 rounded-lg border ${cfg.bg} no-underline group hover:shadow-sm transition-shadow`}>
                      <div className={`w-1.5 h-1.5 rounded-full ${cfg.dot} flex-shrink-0`} />
                      <p className="text-[11px] text-text-primary flex-1 leading-snug">{alert.message}</p>
                      <span className={`text-[10px] font-bold ${cfg.text} flex-shrink-0`}>{alert.action} &rarr;</span>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <div className="flex items-center gap-2 justify-center py-3">
                <CheckCircle2 size={16} className="text-green-500" />
                <p className="text-[11px] text-text-muted">All clear — no alerts</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Departments Table (full width) ────────────────── */}
      <div className="card overflow-hidden animate-fade-in stagger-9" style={{ opacity: 0 }}>
        <div className="px-4 py-3 border-b border-border-light flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Building2 size={14} className="text-primary" />
            <h2 className="text-[13px] font-semibold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
              All Departments
            </h2>
            <span className="text-[10px] text-text-muted bg-border-light px-2 py-0.5 rounded-full">{departmentStats.length}</span>
          </div>
          <span className="text-[9px] text-text-muted">click row for details</span>
        </div>

        {/* Table Header */}
        <div className="hidden lg:flex items-center gap-3 px-4 py-2 bg-background text-[9px] font-semibold text-text-muted uppercase tracking-wider border-b border-border-light">
          <span className="w-5">#</span>
          <span className="flex-1">Department</span>
          <span className="w-20 text-center">Active / Total</span>
          <span className="w-36">Attendance</span>
          <span className="w-20 text-center">Utilization</span>
          <span className="w-20 text-center">Completed</span>
          <span className="w-4" />
        </div>

        {/* Table Body */}
        {departmentStats.length > 0 ? (
          <div className="divide-y divide-border-light max-h-[300px] overflow-y-auto">
            {departmentStats.map((dept, idx) => (
              <button
                key={dept.dept}
                onClick={() => setSelectedDepartment(dept.dept)}
                className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-primary/5 transition-colors group cursor-pointer bg-transparent border-0 text-left"
              >
                <span className="text-[10px] text-text-muted w-5 text-right flex-shrink-0">{idx + 1}</span>
                <span className="text-[12px] font-medium text-text-primary group-hover:text-primary transition-colors truncate flex-1 text-left">{dept.dept}</span>
                <div className="w-20 flex items-center justify-center gap-0.5 flex-shrink-0">
                  <span className="text-[12px] font-bold text-green-600">{dept.active}</span>
                  <span className="text-[10px] text-text-muted">/ {dept.total}</span>
                </div>
                <div className="w-36 hidden lg:flex items-center gap-2 flex-shrink-0">
                  <div className="flex-1 h-1.5 bg-border-light rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${dept.avgAttendance}%`,
                        background: dept.avgAttendance >= 80 ? "#059669" : dept.avgAttendance >= 60 ? "#D97706" : "#DC2626",
                      }}
                    />
                  </div>
                  <span className="text-[10px] font-bold text-text-secondary w-8 text-right">{dept.avgAttendance}%</span>
                </div>
                <div className="w-20 hidden lg:flex justify-center flex-shrink-0">
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    dept.utilization >= 70 ? "text-green-700 bg-green-50" :
                    dept.utilization >= 40 ? "text-amber-700 bg-amber-50" :
                    "text-red-700 bg-red-50"
                  }`}>
                    {dept.utilization}%
                  </span>
                </div>
                <div className="w-20 hidden lg:flex justify-center flex-shrink-0">
                  <span className="text-[10px] text-text-muted">
                    <span className="font-bold text-primary">{dept.completed}</span> done
                  </span>
                </div>
                <ChevronRight size={11} className="text-text-muted group-hover:text-primary group-hover:translate-x-0.5 transition-all flex-shrink-0 w-4" />
              </button>
            ))}
          </div>
        ) : (
          <p className="text-[11px] text-text-muted text-center py-8">No department data</p>
        )}

        {/* Footer Legend */}
        <div className="px-4 py-2 border-t border-border-light bg-background flex items-center gap-4">
          <div className="flex items-center gap-1"><div className="w-2 h-1.5 rounded-sm bg-green-500" /><span className="text-[9px] text-text-muted">&ge;80%</span></div>
          <div className="flex items-center gap-1"><div className="w-2 h-1.5 rounded-sm bg-amber-500" /><span className="text-[9px] text-text-muted">60-79%</span></div>
          <div className="flex items-center gap-1"><div className="w-2 h-1.5 rounded-sm bg-red-500" /><span className="text-[9px] text-text-muted">&lt;60%</span></div>
          <span className="text-[9px] text-text-muted ml-auto">Attendance color coding</span>
        </div>
      </div>

      {/* ── Bottom Row: Attention + Top Performers ────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">

        {/* Needs Attention */}
        <div className="card p-4 animate-fade-in stagger-10" style={{ opacity: 0 }}>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <AlertCircle size={14} className="text-warning" />
              <h2 className="text-[13px] font-semibold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
                Needs Attention
              </h2>
            </div>
            <Link href="/students" className="text-[11px] text-primary font-semibold flex items-center gap-0.5 no-underline hover:gap-1.5 transition-all">
              All <ArrowRight size={11} />
            </Link>
          </div>

          {studentsNeedingAttention.length > 0 ? (
            <div className="space-y-1.5">
              {studentsNeedingAttention.map((s) => {
                const daysLeft = Math.ceil((new Date(s.endDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
                const logs = attendanceLogs.filter((l) => l.studentId === s.id);
                const present = logs.filter((l) => l.isPresent).length;
                const total = logs.length;
                const attRate = total > 0 ? Math.round((present / total) * 100) : 0;
                const tags: Array<{ text: string; color: string }> = [];
                if (daysLeft <= 15 && daysLeft >= 0) tags.push({ text: `${daysLeft}d left`, color: "text-amber-600 bg-amber-50" });
                if (attRate < 75 && total > 5) tags.push({ text: `${attRate}%`, color: "text-red-600 bg-red-50" });

                return (
                  <Link key={s.id} href={`/students/${s.id}`} className="flex items-center gap-2.5 p-2 rounded-lg border border-border-light hover:border-warning/40 hover:bg-warning/5 transition-all no-underline group">
                    <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                      <span className="text-[10px] font-bold text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
                        {s.fullName.split(" ").map((n) => n[0]).join("").slice(0, 2)}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[12px] font-medium text-text-primary truncate group-hover:text-primary transition-colors">{s.fullName}</p>
                      <div className="flex items-center gap-1 mt-0.5">
                        {tags.map((tag, i) => (
                          <span key={i} className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${tag.color}`}>{tag.text}</span>
                        ))}
                      </div>
                    </div>
                    <ChevronRight size={12} className="text-text-muted group-hover:text-primary transition-colors flex-shrink-0" />
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="flex items-center gap-2 justify-center py-4">
              <CheckCircle2 size={16} className="text-green-500" />
              <p className="text-[11px] text-text-muted">No students need attention</p>
            </div>
          )}
        </div>

        {/* Top Performers */}
        <div className="card p-4 animate-fade-in stagger-11" style={{ opacity: 0 }}>
          <div className="flex items-center gap-2 mb-3">
            <Award size={14} className="text-accent" />
            <h2 className="text-[13px] font-semibold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
              Top Performers
            </h2>
            <span className="ml-auto text-[9px] text-text-muted">min 5 days tracked</span>
          </div>

          {topPerformers.length > 0 ? (
            <div className="space-y-1.5">
              {topPerformers.map((student, idx) => {
                const medals = ["\u{1F947}", "\u{1F948}", "\u{1F949}"];
                const attColor = student.attendanceRate >= 90 ? "text-green-700 bg-green-50" : student.attendanceRate >= 75 ? "text-blue-700 bg-blue-50" : "text-amber-700 bg-amber-50";
                return (
                  <Link key={student.id} href={`/students/${student.id}`} className="flex items-center gap-2.5 p-2 rounded-lg border border-border-light hover:border-accent/30 hover:bg-accent/5 transition-all no-underline group">
                    <span className="text-sm w-6 text-center flex-shrink-0">{idx < 3 ? medals[idx] : `#${idx + 1}`}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-[12px] font-medium text-text-primary truncate group-hover:text-accent transition-colors">{student.fullName}</p>
                      <p className="text-[9px] text-text-muted">{student.presentDays}/{student.totalDays} days &middot; {student.department}</p>
                    </div>
                    <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full flex-shrink-0 ${attColor}`} style={{ fontFamily: "Sora, sans-serif" }}>
                      {Math.round(student.attendanceRate)}%
                    </span>
                  </Link>
                );
              })}
            </div>
          ) : (
            <p className="text-[11px] text-text-muted text-center py-6">No data yet (min 5 days required)</p>
          )}
        </div>
      </div>

      {/* ── Department Detail Modal ───────────────────────── */}
      {selectedDepartment && selectedDepartmentData && mounted && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in"
          style={{ backgroundColor: "rgba(0, 0, 0, 0.5)" }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setSelectedDepartment(null);
            }
          }}
        >
          <div
            className="bg-surface rounded-2xl shadow-2xl max-w-3xl w-full max-h-[88vh] overflow-hidden animate-scale-up border border-border"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-border-light">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-primary/10 rounded-xl">
                  <Building2 size={20} className="text-primary" />
                </div>
                <div>
                  <h2 className="text-[16px] font-bold text-text-primary m-0" style={{ fontFamily: "Sora, sans-serif" }}>
                    {selectedDepartmentData.name}
                  </h2>
                  <p className="text-[11px] text-text-muted mt-0.5">
                    Department Performance & Statistics
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDepartment(null)}
                className="p-1.5 rounded-lg hover:bg-border-light text-text-muted hover:text-text-primary transition-colors border-0 bg-transparent cursor-pointer flex items-center justify-center"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto max-h-[calc(88vh-80px)] space-y-4">
              {/* Quick Stats Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 bg-surface-elevated rounded-xl border border-border-light">
                  <p className="text-[10px] text-text-muted font-medium uppercase tracking-wide">Total Students</p>
                  <p className="text-xl font-bold text-text-primary mt-1" style={{ fontFamily: "Sora, sans-serif" }}>
                    {selectedDepartmentData.totalInterns}
                  </p>
                  <p className="text-[10px] text-text-secondary mt-0.5">{selectedDepartmentData.active} currently active</p>
                </div>

                <div className="p-3 bg-surface-elevated rounded-xl border border-border-light">
                  <p className="text-[10px] text-text-muted font-medium uppercase tracking-wide">Avg Attendance</p>
                  <p className="text-xl font-bold text-primary mt-1" style={{ fontFamily: "Sora, sans-serif" }}>
                    {selectedDepartmentData.avgAttendance}%
                  </p>
                  <p className="text-[10px] text-text-secondary mt-0.5">Across active students</p>
                </div>

                <div className="p-3 bg-surface-elevated rounded-xl border border-border-light">
                  <p className="text-[10px] text-text-muted font-medium uppercase tracking-wide">Completed</p>
                  <p className="text-xl font-bold text-green-600 mt-1" style={{ fontFamily: "Sora, sans-serif" }}>
                    {selectedDepartmentData.completed}
                  </p>
                  <p className="text-[10px] text-text-secondary mt-0.5">{selectedDepartmentData.completionRate}% completion rate</p>
                </div>

                <div className="p-3 bg-surface-elevated rounded-xl border border-border-light">
                  <p className="text-[10px] text-text-muted font-medium uppercase tracking-wide">Pending</p>
                  <p className="text-xl font-bold text-amber-600 mt-1" style={{ fontFamily: "Sora, sans-serif" }}>
                    {selectedDepartmentData.pending}
                  </p>
                  <p className="text-[10px] text-text-secondary mt-0.5">Awaiting start</p>
                </div>
              </div>

              {/* Projects List */}
              {selectedDepartmentData.projects.length > 0 && (
                <div>
                  <h3 className="text-[12px] font-semibold text-text-secondary mb-2 uppercase tracking-wide" style={{ fontFamily: "Sora, sans-serif" }}>
                    Active Projects
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedDepartmentData.projects.map((project, idx) => (
                      <span key={idx} className="px-2.5 py-1 bg-accent/10 text-accent rounded-full text-[11px] font-medium border border-accent/20">
                        {project}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Students List */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-[12px] font-semibold text-text-secondary uppercase tracking-wide" style={{ fontFamily: "Sora, sans-serif" }}>
                    Active Students ({selectedDepartmentData.students.length})
                  </h3>
                  <span className="text-[9px] text-text-muted">sorted by attendance</span>
                </div>

                {selectedDepartmentData.students.length > 0 ? (
                  <div className="space-y-1.5 max-h-64 overflow-y-auto">
                    {selectedDepartmentData.students.map((student) => {
                      const attColor = student.attendanceRate >= 90 ? "text-green-700 bg-green-50" : student.attendanceRate >= 75 ? "text-blue-700 bg-blue-50" : student.attendanceRate >= 60 ? "text-amber-700 bg-amber-50" : "text-red-700 bg-red-50";
                      return (
                        <Link key={student.id} href={`/students/${student.id}`} className="flex items-center gap-2.5 p-2.5 rounded-lg border border-border-light hover:border-primary/30 hover:bg-primary/5 transition-all no-underline group">
                          <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                            <span className="text-[10px] font-bold text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
                              {student.fullName.split(" ").map((n) => n[0]).join("").slice(0, 2)}
                            </span>
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-[12px] font-medium text-text-primary truncate group-hover:text-primary transition-colors">{student.fullName}</p>
                            <p className="text-[9px] text-text-muted">{student.totalDays > 0 ? `${student.presentDays}/${student.totalDays} days` : "No attendance yet"}</p>
                          </div>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${attColor}`} style={{ fontFamily: "Sora, sans-serif" }}>
                            {Math.round(student.attendanceRate)}%
                          </span>
                          <ChevronRight size={12} className="text-text-muted group-hover:text-primary transition-colors flex-shrink-0" />
                        </Link>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <Users size={28} className="text-text-muted mx-auto mb-2 opacity-40" />
                    <p className="text-[11px] text-text-muted">No active students</p>
                  </div>
                )}
              </div>

              {/* Summary */}
              <div className="p-4 bg-green-50 rounded-xl border border-green-100">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 size={16} className="text-green-600 flex-shrink-0 mt-0.5" />
                  <p className="text-[11px] text-text-secondary leading-relaxed">
                    <strong>{selectedDepartmentData.name}</strong> has <strong>{selectedDepartmentData.totalInterns}</strong> intern-track students.{" "}
                    <strong>{selectedDepartmentData.active}</strong> are currently active with <strong>{selectedDepartmentData.avgAttendance}%</strong> avg attendance.{" "}
                    <strong>{selectedDepartmentData.completed}</strong> completed ({selectedDepartmentData.completionRate}% rate).
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
