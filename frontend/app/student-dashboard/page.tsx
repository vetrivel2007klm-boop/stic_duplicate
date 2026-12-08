"use client";

import { Suspense, useState, useEffect, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { InternshipRecord } from "@/lib/types";
import { api, clearClientSessionCache, peekCachedGet } from "@/lib/api";
import { validatePassword } from "@/lib/validation";
import { useLiveSync } from "@/lib/store";
import {
  User,
  Mail,
  Phone,
  Building2,
  GraduationCap,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  XCircle,
  LogOut,
  Save,
  X,
  Upload,
  FileCheck,
  AlertCircle,
  Lock,
  Eye,
  EyeOff,
  FileText,
  Briefcase,
  Award,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
} from "lucide-react";
import AlertModal from "@/components/AlertModal";

interface StudentProfile {
  id: number | string;
  name: string;
  regno: string;
  idno: string;
  university_roll_no?: string | null;
  domain?: string | null;
  year?: string | null;
  duration_days?: number | null;
  email: string;
  is_first_login?: boolean;
  phone: string | null;
  department: string | null;
  college: string | null;
  internship_id: string | null;
  project_name: string | null;
  start_date: string | null;
  end_date: string | null;
  state: 'pending' | 'assigned' | 'studying' | 'Nil' | null;
  completed_at: string | null;
  od_letter_url: string | null;
  offer_letter_url?: string | null;
  signed_offer_url?: string | null;
  signed_offer_status?: string | null;
  signed_offer_rejection_reason?: string | null;
  project_document_url?: string | null;
  comp_cert_url?: string | null;
  all_days_present?: boolean;
  passoutyear?:number
  attendance_percentage?:number,
}

interface AttendanceRecord {
  id: string;
  date: string;
  check_in: string | null;
  check_out: string | null;
  is_night_stay: boolean;
  is_half_day: boolean;
  status: boolean;
}

function StudentDashboardContent() {
  const router = useRouter();
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [allInternships, setAllInternships] = useState<InternshipRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth(), 1);
  });
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadingODLetter, setUploadingODLetter] = useState(false);
  const [uploadingProjectDocument, setUploadingProjectDocument] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [alertModal, setAlertModal] = useState<{
    isOpen: boolean;
    message: string;
    type: "success" | "error" | "warning" | "info";
  }>({ isOpen: false, message: "", type: "info" });
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showOldPassword, setShowOldPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const cachedProfile = peekCachedGet<StudentProfile>("student:portal:profile");
    const cachedAttendance = peekCachedGet<AttendanceRecord[]>("student:portal:attendance");
    if (cachedProfile) {
      setProfile(cachedProfile);
      if (cachedAttendance) setAttendance(cachedAttendance);
      const cachedInternships = peekCachedGet<InternshipRecord[]>(`students:${cachedProfile.id}:internships`);
      if (cachedInternships) setAllInternships(cachedInternships);
      setLoading(false);
    }
  }, []);

  const loadData = useCallback(async () => {
    try {
      const studentToken = localStorage.getItem("studentToken");
      if (!studentToken) {
        router.replace("/student-login");
        return;
      }

      let storedUserId: string | null = null;
      try {
        const rawUser = localStorage.getItem("user");
        const parsed = rawUser ? (JSON.parse(rawUser) as { id?: string }) : null;
        storedUserId = parsed?.id ? String(parsed.id) : null;
      } catch {
        storedUserId = null;
      }

      // Fetch profile, attendance, and internships concurrently instead of sequentially.
      const [profileData, attendanceData, preloadedInternships] = await Promise.all([
        api.getStudentProfile(),
        api.getStudentAttendance().catch(() => null),
        storedUserId ? api.getInternshipsByStudent(storedUserId).catch(() => null) : Promise.resolve(null),
      ]);

      setProfile(profileData);
      if (attendanceData) setAttendance(attendanceData);

      // Enforce mandatory first-login password change directly from backend DB state.
      if (profileData?.is_first_login) {
        setShowPasswordModal(true);
        return;
      }

      if (attendanceData && attendanceData.length > 0) {
        const latestRecord = [...attendanceData].sort((a, b) => b.date.localeCompare(a.date))[0];
        const [year, month] = latestRecord.date.split("-").map(Number);
        setCalendarMonth(new Date(year, month - 1, 1));
      }

      if (preloadedInternships) {
        setAllInternships(preloadedInternships);
      } else if (profileData?.id) {
        const internshipsList = await api.getInternshipsByStudent(String(profileData.id));
        setAllInternships(internshipsList);
      }
    } catch (error) {
      console.error("Failed to load data:", error);
      localStorage.removeItem("studentToken");
      localStorage.removeItem("token");
      router.replace("/student-login");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadData();
    const interval = setInterval(() => {
      const studentToken = localStorage.getItem("studentToken");
      if (!studentToken) {
        router.replace("/student-login");
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [router, loadData]);

  useLiveSync(loadData);

  const handleLogout = () => {
    clearClientSessionCache();
    localStorage.removeItem("studentToken");
    localStorage.removeItem("token");
    localStorage.removeItem("role");
    localStorage.removeItem("studentName");
    localStorage.removeItem("user");
    router.replace("/login");
  };

  const handleUploadSignedOffer = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isPdfOrImage = file.type === "application/pdf" || file.type.startsWith("image/");
    if (!isPdfOrImage) {
      setAlertModal({ isOpen: true, message: "Please upload a PDF or image file (PNG, JPG, WEBP)", type: "error" });
      return;
    }

    if (!profile?.internship_id) {
      setAlertModal({ isOpen: true, message: "No active internship found", type: "error" });
      return;
    }

    setUploadingFile(true);
    try {
      await api.uploadStudentSignedOffer(profile.internship_id, file);
      setAlertModal({ isOpen: true, message: "Signed offer uploaded successfully! Waiting for admin verification.", type: "success" });
      // Reload profile to get updated data
      await loadData();
    } catch (error) {
      setAlertModal({ isOpen: true, message: error instanceof Error ? error.message : "Failed to upload file", type: "error" });
    } finally {
      setUploadingFile(false);
      e.target.value = ""; // Reset file input
    }
  };

  const handleUploadODLetter = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type !== "application/pdf") {
      setAlertModal({ isOpen: true, message: "Please upload a PDF file", type: "error" });
      return;
    }

    setUploadingODLetter(true);
    try {
      await api.uploadODLetter(file);
      setAlertModal({ isOpen: true, message: "OD letter uploaded successfully! Pending admin approval.", type: "success" });
      // Reload profile to get updated data
      await loadData();
    } catch (error) {
      setAlertModal({ isOpen: true, message: error instanceof Error ? error.message : "Failed to upload OD letter", type: "error" });
    } finally {
      setUploadingODLetter(false);
      e.target.value = ""; // Reset file input
    }
  };

  const handleUploadProjectDocument = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!profile?.internship_id) {
      setAlertModal({ isOpen: true, message: "No active internship found", type: "error" });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setAlertModal({ isOpen: true, message: "Project documents must be 10 MB or smaller", type: "error" });
      return;
    }

    setUploadingProjectDocument(true);
    try {
      await api.uploadProjectDocument(profile.internship_id, file);
      setAlertModal({ isOpen: true, message: "Project document submitted for mentor approval", type: "success" });
      await loadData();
    } catch (error) {
      setAlertModal({ isOpen: true, message: error instanceof Error ? error.message : "Failed to upload project document", type: "error" });
    } finally {
      setUploadingProjectDocument(false);
      e.target.value = "";
    }
  };

  const showMessage = (type: "success" | "error", text: string) => {
    setAlertModal({ isOpen: true, message: text, type });
  };

  const handleChangePassword = async () => {
    if (!oldPassword || !newPassword || !confirmPassword) {
      showMessage("error", "Please fill in all fields");
      return;
    }

    if (newPassword !== confirmPassword) {
      showMessage("error", "New passwords do not match");
      return;
    }

    const pwdCheck = validatePassword(newPassword, "New password");
    if (!pwdCheck.valid) {
      showMessage("error", pwdCheck.error);
      return;
    }

    if (newPassword === oldPassword) {
      showMessage("error", "New password must be different from your current password");
      return;
    }

    setChangingPassword(true);
    try {
      await api.changeStudentPassword(oldPassword, newPassword);
      // Clear password fields, unlock dashboard immediately, and stay on /student-dashboard.
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setShowPasswordModal(false);
      setProfile((prev) => (prev ? { ...prev, is_first_login: false } : prev));
      await loadData();
      showMessage("success", "Password updated successfully! Welcome to your dashboard.");
    } catch (error) {
      showMessage("error", error instanceof Error ? error.message : "Failed to change password");
    } finally {
      setChangingPassword(false);
    }
  };

  const getStatusBadge = (state: string | null, completedAt?: string | null) => {
    const statusConfig = {
      assigned: { label: "Active", color: "bg-green-100 text-green-700 border-green-200" },
      pending: { label: "Pending", color: "bg-yellow-100 text-yellow-700 border-yellow-200" },
      studying: { label: "Studying", color: "bg-purple-100 text-purple-700 border-purple-200" },
      Nil: completedAt
        ? { label: "Completed", color: "bg-blue-100 text-blue-700 border-blue-200" }
        : { label: "Not Enrolled", color: "bg-gray-100 text-gray-600 border-gray-200" },
    };

    const config = statusConfig[state as keyof typeof statusConfig] || statusConfig.Nil;
    return (
      <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${config.color}`}>
        {config.label}
      </span>
    );
  };

  const attendanceByDate = useMemo(
    () => new Map(attendance.map((record) => [record.date.slice(0, 10), record])),
    [attendance]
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

  if (loading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-background">
        <div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (!profile) {
    return null;
  }

  if (profile.is_first_login) {
    return (
      <div className="min-h-dvh bg-background flex flex-col pb-[env(safe-area-inset-bottom)]">
        <header className="bg-white border-b border-border-light sticky top-0 z-50 shadow-sm pt-[env(safe-area-inset-top)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-purple-700 flex items-center justify-center shadow-lg shrink-0">
                <GraduationCap size={20} className="text-white" />
              </div>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-bold text-text-primary truncate" style={{ fontFamily: "Sora, sans-serif" }}>
                  Student Portal
                </h1>
                <p className="text-xs text-text-muted truncate">Welcome, {profile.name}</p>
              </div>
            </div>
            <button
              onClick={handleLogout}
              aria-label="Logout"
              className="flex items-center gap-2 px-3 sm:px-4 py-2 rounded-lg text-sm font-semibold text-danger hover:bg-danger-light border border-danger/20 transition-all shrink-0 cursor-pointer bg-transparent"
              style={{ fontFamily: "Sora, sans-serif" }}
            >
              <LogOut size={16} />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4">
          <div className="bg-surface rounded-xl shadow-2xl w-full max-w-md border border-border overflow-hidden">
            <div className="flex items-center gap-2 p-5 border-b border-border">
              <Lock size={20} className="text-primary" />
              <h2 className="text-base font-bold text-text-primary m-0" style={{ fontFamily: "Sora, sans-serif" }}>
                Change Default Password Required
              </h2>
            </div>

            <div className="p-5 space-y-4">
              <div className="p-3 bg-warning-light rounded-lg border border-warning/30">
                <p className="text-sm text-text-primary font-semibold mb-1">First Time Login Detected</p>
                <p className="text-xs text-text-secondary">
                  Please change your password from the default Student ID to access the Student Portal.
                </p>
              </div>

              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-2 block">
                  Current Password
                </label>
                <div className="relative flex items-center">
                  <input
                    type={showOldPassword ? "text" : "password"}
                    value={oldPassword}
                    onChange={(e) => setOldPassword(e.target.value)}
                    placeholder="Enter your current password"
                    className="input-field !pr-10 text-sm"
                    disabled={changingPassword}
                  />
                  <button
                    type="button"
                    onClick={() => setShowOldPassword(!showOldPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                  >
                    {showOldPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-2 block">
                  New Password
                </label>
                <div className="relative flex items-center">
                  <input
                    type={showNewPassword ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 8 chars (letters & numbers)"
                    className="input-field !pr-10 text-sm"
                    disabled={changingPassword}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                  >
                    {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-2 block">
                  Confirm New Password
                </label>
                <div className="relative flex items-center">
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="input-field !pr-10 text-sm"
                    disabled={changingPassword}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                  >
                    {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <button
                onClick={handleChangePassword}
                className="btn-primary w-full justify-center py-2.5"
                disabled={changingPassword}
              >
                {changingPassword ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Changing...</span>
                  </>
                ) : (
                  <>
                    <Save size={16} />
                    <span>Change Password</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </main>

        <AlertModal
          isOpen={alertModal.isOpen}
          message={alertModal.message}
          type={alertModal.type}
          onClose={() => setAlertModal({ isOpen: false, message: "", type: "info" })}
        />
      </div>
    );
  }

  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const canUploadProjectDoc = Boolean(profile.end_date && todayStr >= String(profile.end_date).slice(0, 10));
  const fullPresentDays = attendance.filter((a) => a.status && !a.is_half_day).length;
  const halfPresentDays = attendance.filter((a) => a.status && a.is_half_day).length;
  const presentCount = Math.round((fullPresentDays + halfPresentDays * 0.5) * 10) / 10;
  const absentCount = attendance.filter((a) => !a.status).length;
  const totalDays = attendance.length;
  const attendancePercentage = profile.attendance_percentage ?? (totalDays > 0 ? Math.round((presentCount / totalDays) * 1000) / 10 : 0);
  const isStudyingFlow = !profile.project_name && !profile.domain && !profile.internship_id;
  const formatDateKey = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };
  const changeCalendarMonth = (offset: number) => {
    setCalendarMonth((current) => new Date(current.getFullYear(), current.getMonth() + offset, 1));
  };

  return (
    <div className="min-h-dvh bg-background relative pb-[env(safe-area-inset-bottom)]">
      <div className="portal-blue-bg" aria-hidden="true">
        <div className="portal-blue-orb-1" />
        <div className="portal-blue-orb-2" />
      </div>
      <div className="relative z-10">
      {/* Header */}
      <header className="bg-white border-b border-border-light sticky top-0 z-50 shadow-sm pt-[env(safe-area-inset-top)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-purple-700 flex items-center justify-center shadow-lg shrink-0">
                <GraduationCap size={20} className="text-white" />
              </div>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-bold text-text-primary truncate" style={{ fontFamily: "Sora, sans-serif" }}>
                  Student Portal
                </h1>
                <p className="text-xs text-text-muted truncate">Welcome, {profile.name}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => setShowPasswordModal(true)}
                aria-label="Change Password"
                className="flex items-center gap-2 px-3 sm:px-4 py-2 rounded-lg text-sm font-semibold text-primary hover:bg-primary-light border border-primary/20 transition-all cursor-pointer bg-transparent"
                style={{ fontFamily: "Sora, sans-serif" }}
              >
                <Lock size={16} />
                <span className="hidden sm:inline">Change Password</span>
              </button>
              <button
                onClick={handleLogout}
                aria-label="Logout"
                className="flex items-center gap-2 px-3 sm:px-4 py-2 rounded-lg text-sm font-semibold text-danger hover:bg-danger-light border border-danger/20 transition-all cursor-pointer bg-transparent"
                style={{ fontFamily: "Sora, sans-serif" }}
              >
                <LogOut size={16} />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Message Alert */}
      {message && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-4">
          <div
            className={`p-4 rounded-lg border flex items-center gap-2 ${
              message.type === "success"
                ? "bg-success-light border-success/20 text-success"
                : "bg-danger-light border-danger/20 text-danger"
            }`}
          >
            <AlertCircle size={16} />
            <p className="text-sm font-medium">{message.text}</p>
          </div>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Profile Card */}
        <div className="card p-6">
          <div className="flex items-center gap-2 mb-6">
            <User size={20} className="text-primary" />
            <h2 className="text-base font-bold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
              My Profile
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1 block">
                  Full Name
                </label>
                <div className="flex items-center gap-2 text-sm text-text-primary font-medium">
                  <User size={14} className="text-text-muted" />
                  {profile.name}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1 block">
                  Student ID
                </label>
                <div className="flex items-center gap-2 text-sm text-text-primary font-medium font-mono">
                  <GraduationCap size={14} className="text-text-muted" />
                  {profile.regno}
                </div>
              </div>

              {profile.university_roll_no && (
                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1 block">
                    University Register Number
                  </label>
                  <div className="flex items-center gap-2 text-sm text-text-primary font-medium font-mono">
                    <GraduationCap size={14} className="text-text-muted" />
                    {profile.university_roll_no}
                  </div>
                </div>
              )}

              {profile.domain && (
                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1 block">
                    Domain
                  </label>
                  <div className="text-sm text-text-primary font-medium">
                    {profile.domain}
                  </div>
                </div>
              )}

              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1 block">
                  Email Address
                </label>
                <div className="flex items-center gap-2 text-sm text-text-primary">
                  <Mail size={14} className="text-text-muted" />
                  {profile.email}
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1 block">
                  College
                </label>
                <div className="flex items-center gap-2 text-sm text-text-primary font-medium">
                  <Building2 size={14} className="text-text-muted" />
                  {profile.college}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1 block">
                  Department
                </label>
                <div className="flex items-center gap-2 text-sm text-text-primary">
                  <GraduationCap size={14} className="text-text-muted" />
                  {profile.department}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1 block">
                  Phone Number
                </label>
                <div className="flex items-center gap-2 text-sm text-text-primary">
                  <Phone size={14} className="text-text-muted" />
                  {profile.phone || "Not set"}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Internship Details */}
        <div className="card p-6">
          <div className="flex items-center gap-2 mb-6">
            <Calendar size={20} className="text-primary" />
            <h2 className="text-base font-bold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
              Internship Details
            </h2>
          </div>

          {profile.start_date ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1 block">
                    Project / Domain
                  </label>
                  <div className="text-sm text-text-primary font-medium">
                    {profile.project_name || profile.domain || "Not Assigned"}
                  </div>
                  {profile.project_name && profile.domain && (
                    <div className="text-xs text-text-muted mt-0.5">Domain: {profile.domain}</div>
                  )}
                  {profile.duration_days && (
                    <div className="text-xs text-text-muted mt-0.5">Duration: {profile.duration_days} Days</div>
                  )}
                </div>

                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1 block">
                    Start Date
                  </label>
                  <div className="text-sm text-text-primary font-medium">
                    {new Date(profile.start_date).toLocaleDateString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1 block">
                    End Date
                  </label>
                  <div className="text-sm text-text-primary font-medium">
                    {profile.end_date
                      ? new Date(profile.end_date).toLocaleDateString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })
                      : "—"}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1 block">
                    Status
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    {getStatusBadge(profile.state, profile.completed_at)}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-2 block">
                    Offer Letter
                  </label>
                  {profile.offer_letter_url ? (
                    <a
                      href={profile.offer_letter_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold border border-primary/25 bg-primary-light/50 text-primary hover:bg-primary-light transition-all no-underline"
                    >
                      <FileText size={16} />
                      View Offer Letter
                    </a>
                  ) : (
                    <p className="text-xs text-text-muted py-2">
                      Offer letter not generated yet by admin
                    </p>
                  )}
                </div>

                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-2 block">
                    Upload Signed Offer Letter (PDF / Image)
                  </label>
                  <div className="relative space-y-2">
                    {profile.signed_offer_url && (
                      <div className="flex flex-wrap items-center gap-2">
                        {profile.signed_offer_status === "VERIFIED" ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-green-50 text-green-700 border border-green-200">
                            <CheckCircle2 size={13} /> Verified by Admin
                          </span>
                        ) : profile.signed_offer_status === "REJECTED" ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-red-50 text-red-700 border border-red-200">
                            <XCircle size={13} /> Rejected by Admin
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                            <AlertCircle size={13} /> Pending Admin Verification
                          </span>
                        )}
                        <a
                          href={profile.signed_offer_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-semibold text-primary hover:underline"
                        >
                          View Signed Offer
                        </a>
                      </div>
                    )}
                    {profile.signed_offer_status === "REJECTED" && (
                      <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                        <p className="font-semibold m-0">Rejected: {profile.signed_offer_rejection_reason || "Please check and re-upload."}</p>
                        <p className="mt-0.5 mb-0 text-[11px] text-red-700">Please re-upload a clear signed offer letter (PDF or image).</p>
                      </div>
                    )}
                    <input
                      type="file"
                      accept=".pdf,image/png,image/jpeg,image/webp,image/*"
                      onChange={handleUploadSignedOffer}
                      disabled={uploadingFile || isStudyingFlow}
                      className="hidden"
                      id="signed-offer-upload"
                    />
                    <label
                      htmlFor="signed-offer-upload"
                      className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold border transition-all cursor-pointer ${
                        uploadingFile || isStudyingFlow
                          ? "bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed"
                          : "bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100"
                      }`}
                    >
                      {uploadingFile ? (
                        <>
                          <div className="w-4 h-4 border-2 border-purple-300 border-t-purple-700 rounded-full animate-spin" />
                          Uploading...
                        </>
                      ) : (
                        <>
                          <Upload size={16} />
                          {isStudyingFlow
                            ? 'Not Required for Studying'
                            : profile.signed_offer_url
                            ? 'Re-upload Signed Offer'
                            : 'Upload Signed Offer'}
                        </>
                      )}
                    </label>
                    <p className="text-xs text-text-muted mt-1">
                      {isStudyingFlow
                        ? 'Studying flow uses OD letter upload below.'
                        : profile.signed_offer_status === "VERIFIED"
                        ? 'Verified by admin — your internship is Active.'
                        : profile.signed_offer_status === "REJECTED"
                        ? 'Re-upload a valid PDF or image for admin verification.'
                        : profile.signed_offer_url
                        ? 'Submitted and awaiting admin verification.'
                        : 'Download the offer letter, sign it, and upload as PDF or Image.'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-2 block">
                    Submit Project Document
                  </label>
                  <div className="relative space-y-2">
                    {profile.project_document_url && (
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                          <CheckCircle2 size={13} /> Submitted
                        </span>
                        <a
                          href={profile.project_document_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-semibold text-primary hover:underline"
                        >
                          View Project Document
                        </a>
                      </div>
                    )}
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.ppt,.pptx,.zip"
                      onChange={handleUploadProjectDocument}
                      disabled={uploadingProjectDocument || !canUploadProjectDoc}
                      className="hidden"
                      id="project-document-upload"
                    />
                    <label
                      htmlFor={canUploadProjectDoc ? "project-document-upload" : undefined}
                      className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold border transition-all ${
                        uploadingProjectDocument || !canUploadProjectDoc
                          ? "bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed"
                          : "bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100 cursor-pointer"
                      }`}
                    >
                      {uploadingProjectDocument ? (
                        <>
                          <div className="w-4 h-4 border-2 border-blue-300 border-t-blue-700 rounded-full animate-spin" />
                          Uploading...
                        </>
                      ) : (
                        <>
                          <Upload size={16} /> {profile.project_document_url ? "Re-upload Document" : "Upload Document"}
                        </>
                      )}
                    </label>
                    <p className="text-xs text-text-muted mt-1">
                      {!canUploadProjectDoc
                        ? `Project document upload is enabled only on or after the end date (${profile.end_date || "not set"}).`
                        : "PDF, Word, PowerPoint, or ZIP files up to 10 MB."}
                    </p>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-2 block">
                    Completion Certificate
                  </label>
                  {profile.comp_cert_url ? (
                    <a
                      href={profile.comp_cert_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold border border-green-200 bg-green-50 text-green-700 hover:bg-green-100 transition-all no-underline"
                    >
                      <Award size={16} />
                      View Completion Certificate
                    </a>
                  ) : (
                    <p className="text-xs text-text-muted py-2">
                      Available once 100% attendance and end date are reached and approved by admin.
                    </p>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-8 text-text-muted">
              <FileCheck size={32} className="mx-auto mb-2 opacity-40" strokeWidth={1.5} />
              <p className="text-sm">No active internship</p>
            </div>
          )}
        </div>

        {/* OD Letter Upload Section (for studying students) */}
        {profile.state === 'pending' && isStudyingFlow && (
          <div className="card p-6">
            <div className="flex items-center gap-2 mb-4">
              <FileText className="text-purple-600" size={20} />
              <h2 className="text-base font-bold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
                Studying Student Application
              </h2>
            </div>

            {profile.od_letter_url ? (
              <div className="space-y-4">
                <div className="flex items-center gap-3 p-4 bg-green-50 border border-green-200 rounded-lg">
                  <CheckCircle2 className="text-green-600 flex-shrink-0" size={24} />
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-green-900">OD Letter Uploaded</p>
                    <p className="text-xs text-green-700 mt-0.5">Pending admin approval</p>
                  </div>
                  <a
                    href={profile.od_letter_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-green-700 hover:text-green-900 underline"
                  >
                    View
                  </a>
                </div>
                <p className="text-xs text-text-muted">
                  Your OD (On Duty) letter has been submitted. Admin will review and approve your studying status.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center gap-3 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                  <AlertCircle className="text-yellow-600 flex-shrink-0" size={24} />
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-yellow-900">Action Required</p>
                    <p className="text-xs text-yellow-700 mt-0.5">Upload your OD letter to proceed</p>
                  </div>
                </div>
                
                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-2 block">
                    Upload OD (On Duty) Letter
                  </label>
                  <div className="relative">
                    <input
                      type="file"
                      accept=".pdf"
                      onChange={handleUploadODLetter}
                      disabled={uploadingODLetter}
                      className="hidden"
                      id="od-letter-upload"
                    />
                    <label
                      htmlFor="od-letter-upload"
                      className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold border transition-all cursor-pointer ${
                        uploadingODLetter
                          ? "bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed"
                          : "bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100"
                      }`}
                    >
                      {uploadingODLetter ? (
                        <>
                          <div className="w-4 h-4 border-2 border-purple-300 border-t-purple-700 rounded-full animate-spin" />
                          Uploading...
                        </>
                      ) : (
                        <>
                          <Upload size={16} />
                          Upload OD Letter PDF
                        </>
                      )}
                    </label>
                    <p className="text-xs text-text-muted mt-1">
                      Upload your OD letter from college for admin approval. Only PDF files are accepted.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Past Internships Section */}
        <div className="card p-6">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2">
              <Award size={20} className="text-primary" />
              <h2 className="text-base font-bold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
                Past Internships
              </h2>
            </div>
            <span className="text-xs text-text-muted font-medium">
              {allInternships.filter((i) => String(i.status) === 'COMPELETED' || i.state === 'Nil').length} Records
            </span>
          </div>

          {allInternships.filter((i) => String(i.status) === 'COMPELETED' || i.state === 'Nil').length === 0 ? (
            <div className="text-center py-8 text-text-muted">
              <Briefcase size={32} className="mx-auto mb-2 opacity-40" strokeWidth={1.5} />
              <p className="text-sm">No past completed internships found</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {allInternships
                .filter((i) => String(i.status) === 'COMPELETED' || i.state === 'Nil')
                .map((internship, index) => (
                  <div
                    key={internship.id || index}
                    className="p-5 rounded-xl border border-border-light hover:border-primary/20 bg-background/60 shadow-sm transition-all flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <div>
                          <h3 className="text-sm font-bold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
                            {internship.project_name || "Completed Internship"}
                          </h3>
                          <p className="text-xs text-text-muted mt-0.5">
                            {internship.start_date || "N/A"} → {internship.end_date || "N/A"}
                          </p>
                        </div>
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-green-100 text-green-700 border border-green-200">
                          Completed
                        </span>
                      </div>

                      <div className="text-xs text-text-secondary mb-4 space-y-1">
                        <p><span className="font-semibold text-text-muted">Stipend:</span> {internship.stipend ? "Yes" : "No"}</p>
                      </div>
                    </div>

                    {/* Download Docs Provided */}
                    <div className="pt-3 border-t border-border-light flex flex-wrap gap-2">
                      {(internship.ofr_ltr_url || internship.offer_letter_url) && (
                        <a
                          href={internship.ofr_ltr_url || internship.offer_letter_url || "#"}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-lg bg-primary-light/50 text-primary text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-primary-light transition-colors no-underline"
                        >
                          <FileText size={13} /> Offer Letter
                        </a>
                      )}
                      {internship.signed_offer_url && (
                        <a
                          href={internship.signed_offer_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-blue-100 transition-colors no-underline"
                        >
                          <FileCheck size={13} /> Signed Offer
                        </a>
                      )}
                      {internship.od_ltr_url && (
                        <a
                          href={internship.od_ltr_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-lg bg-purple-50 text-purple-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-purple-100 transition-colors no-underline"
                        >
                          <Eye size={13} /> OD Letter
                        </a>
                      )}
                      {internship.comp_cert_url && (
                        <a
                          href={internship.comp_cert_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-lg bg-green-50 text-green-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-green-100 transition-colors no-underline"
                        >
                          <Award size={13} /> Completion Cert
                        </a>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>

        {/* Attendance Summary */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="card p-4">
            <div className="flex items-center gap-2 mb-2">
              <CalendarCheck size={16} className="text-primary" />
              <span className="text-xs font-bold text-text-muted uppercase tracking-wider">Total Days</span>
            </div>
            <p className="text-2xl font-bold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
              {totalDays}
            </p>
          </div>

          <div className="card p-4">
            <div className="flex items-center gap-2 mb-2">
              <CheckCircle2 size={16} className="text-success" />
              <span className="text-xs font-bold text-text-muted uppercase tracking-wider">Present</span>
            </div>
            <p className="text-2xl font-bold text-success" style={{ fontFamily: "Sora, sans-serif" }}>
              {presentCount}
            </p>
          </div>

          <div className="card p-4">
            <div className="flex items-center gap-2 mb-2">
              <XCircle size={16} className="text-danger" />
              <span className="text-xs font-bold text-text-muted uppercase tracking-wider">Absent</span>
            </div>
            <p className="text-2xl font-bold text-danger" style={{ fontFamily: "Sora, sans-serif" }}>
              {absentCount}
            </p>
          </div>

          <div className="card p-4">
            <div className="flex items-center gap-2 mb-2">
              <TrendingUp size={16} className="text-purple-600" />
              <span className="text-xs font-bold text-text-muted uppercase tracking-wider">Attendance</span>
            </div>
            <p className="text-2xl font-bold text-purple-600" style={{ fontFamily: "Sora, sans-serif" }}>
              {attendancePercentage}%
            </p>
          </div>
        </div>

        {/* Attendance Calendar */}
        <div className="card">
          <div className="flex flex-col gap-4 p-6 border-b border-border-light sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Calendar size={20} className="text-primary" />
              <h2 className="text-base font-bold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
                Attendance History
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-success-light px-3 py-1.5 text-success">
                <CheckCircle2 size={13} /> {presentCount} Present
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-danger-light px-3 py-1.5 text-danger">
                <XCircle size={13} /> {totalDays - presentCount} Absent
              </span>
            </div>
          </div>

          <div className="p-4 sm:p-6">
            {attendance.length === 0 ? (
              <div className="text-center py-12 text-text-muted">
                <Calendar size={32} className="mx-auto mb-2 opacity-40" strokeWidth={1.5} />
                <p className="text-sm">No attendance records yet</p>
              </div>
            ) : (
              <div>
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-xl font-bold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
                    {calendarMonth.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
                  </h3>
                  <div className="flex items-center gap-2">
                    <button onClick={() => changeCalendarMonth(-1)} className="rounded-lg border border-border-light p-2 text-text-muted hover:bg-surface hover:text-primary" aria-label="Previous month">
                      <ChevronLeft size={16} />
                    </button>
                    <button onClick={() => changeCalendarMonth(1)} className="rounded-lg border border-border-light p-2 text-text-muted hover:bg-surface hover:text-primary" aria-label="Next month">
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-1 sm:gap-2">
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
                    <div key={day} className="py-2 text-center text-[10px] font-bold uppercase tracking-wider text-text-muted sm:text-xs">
                      {day}
                    </div>
                  ))}
                  {calendarDays.map(({ date, isCurrentMonth }) => {
                    const record = attendanceByDate.get(formatDateKey(date));
                    const isWeekend = date.getDay() === 0 || date.getDay() === 6;
                    const isHalfDay = Boolean(record?.status && record.is_half_day);
                    const dateLabel = date.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
                    const recordClass = record
                      ? isHalfDay
                        ? "border-amber-400/60 text-amber-900"
                        : record.status
                        ? "border-success/30 bg-success-light/30 text-success"
                        : "border-danger/30 bg-danger-light/30 text-danger"
                      : isWeekend
                      ? "border-border-light bg-surface/40 text-text-muted"
                      : "border-border-light bg-white text-text-primary";

                    return (
                      <div
                        key={formatDateKey(date)}
                        title={record ? `${dateLabel}: ${isHalfDay ? 'Half Day (0.5)' : record.status ? 'Present' : 'Absent'}` : dateLabel}
                        style={
                          isHalfDay
                            ? { background: "linear-gradient(135deg, rgba(16, 185, 129, 0.24) 50%, rgba(245, 158, 11, 0.28) 50%)" }
                            : undefined
                        }
                        className={`min-h-20 rounded-xl border p-2 sm:min-h-28 sm:p-3 ${recordClass} ${!isCurrentMonth ? 'opacity-35' : ''}`}
                      >
                        <div className="flex items-start justify-between gap-1">
                          <span className="text-xs font-bold sm:text-sm">{date.getDate()}</span>
                          {record && (record.status ? <CheckCircle2 size={15} className={isHalfDay ? "text-amber-700" : undefined} /> : <XCircle size={15} />)}
                        </div>
                        {record ? (
                          <div className="mt-3 space-y-1">
                            <span
                              className={`inline-flex rounded-md px-1.5 py-0.5 text-[9px] font-bold sm:text-[10px] ${
                                isHalfDay
                                  ? 'text-amber-950 border border-amber-400/50'
                                  : record.status
                                  ? 'bg-success/15'
                                  : 'bg-danger/15'
                              }`}
                              style={
                                isHalfDay
                                  ? { background: "linear-gradient(90deg, rgba(16, 185, 129, 0.3) 50%, rgba(245, 158, 11, 0.35) 50%)" }
                                  : undefined
                              }
                            >
                              {isHalfDay ? 'Half Day (0.5)' : record.status ? 'Present' : 'Absent'}
                            </span>
                            {record.is_night_stay && <span className="block text-[9px] font-medium text-indigo-700">Night stay</span>}
                          </div>
                        ) : isCurrentMonth && isWeekend ? (
                          <span className="mt-3 block text-[9px] text-text-muted">Weekend</span>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
                <p className="mt-4 text-xs text-text-muted">Use the arrows to view another month. Green = Full Day, Half Green/Amber = Half Day (0.5), Red = Absent.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Password Change Modal */}
      {showPasswordModal && mounted && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in"
          style={{ backgroundColor: "rgba(0, 0, 0, 0.5)" }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !profile.is_first_login && !changingPassword) {
              setShowPasswordModal(false);
              setOldPassword("");
              setNewPassword("");
              setConfirmPassword("");
            }
          }}
        >
          <div
            className="bg-surface rounded-xl shadow-2xl w-full max-w-md animate-scale-up border border-border overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-5 border-b border-border">
              <div className="flex items-center gap-2">
                <Lock size={20} className="text-primary" />
                <h2 className="text-base font-bold text-text-primary m-0" style={{ fontFamily: "Sora, sans-serif" }}>
                  Change Password
                </h2>
              </div>
              {!profile.is_first_login && (
                <button
                  type="button"
                  onClick={() => {
                    setShowPasswordModal(false);
                    setOldPassword("");
                    setNewPassword("");
                    setConfirmPassword("");
                  }}
                  className="p-1.5 rounded-lg hover:bg-border-light text-text-muted hover:text-text-primary transition-colors border-0 bg-transparent cursor-pointer flex items-center justify-center"
                  disabled={changingPassword}
                >
                  <X size={18} />
                </button>
              )}
            </div>

            <div className="p-5">
              {profile.is_first_login && (
                <div className="mb-4 p-3 bg-warning-light rounded-lg border border-warning/30">
                  <p className="text-sm text-text-primary font-semibold mb-1">First Time Login Detected</p>
                  <p className="text-xs text-text-secondary">
                    For security reasons, please change your password from the default (your registration number) to a new secure password.
                  </p>
                </div>
              )}

              <div className="space-y-4">
                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-2 block">
                    Current Password
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type={showOldPassword ? "text" : "password"}
                      value={oldPassword}
                      onChange={(e) => setOldPassword(e.target.value)}
                      placeholder="Enter your current password"
                      className="input-field !pr-10 text-sm"
                      disabled={changingPassword}
                    />
                    <button
                      type="button"
                      onClick={() => setShowOldPassword(!showOldPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                    >
                      {showOldPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-2 block">
                    New Password
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type={showNewPassword ? "text" : "password"}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Min 8 chars (letters & numbers)"
                      className="input-field !pr-10 text-sm"
                      disabled={changingPassword}
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                    >
                      {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-2 block">
                    Confirm New Password
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type={showConfirmPassword ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className="input-field !pr-10 text-sm"
                      disabled={changingPassword}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                    >
                      {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 mt-6">
                {!profile.is_first_login && (
                  <button
                    onClick={() => {
                      setShowPasswordModal(false);
                      setOldPassword("");
                      setNewPassword("");
                      setConfirmPassword("");
                    }}
                    className="btn-secondary flex-1 justify-center py-2.5"
                    disabled={changingPassword}
                  >
                    Cancel
                  </button>
                )}
                <button
                  onClick={handleChangePassword}
                  className="btn-primary flex-1 justify-center py-2.5"
                  disabled={changingPassword}
                >
                  {changingPassword ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Changing...</span>
                    </>
                  ) : (
                    <>
                      <Save size={16} />
                      <span>Change Password</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Alert Modal */}
      <AlertModal
        isOpen={alertModal.isOpen}
        message={alertModal.message}
        type={alertModal.type}
        onClose={() => setAlertModal({ isOpen: false, message: "", type: "info" })}
      />
      </div>
    </div>
  );
}

export default function StudentDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-background">
          <div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
        </div>
      }
    >
      <StudentDashboardContent />
    </Suspense>
  );
}
