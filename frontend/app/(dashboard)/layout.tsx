"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useApp } from "@/lib/store";
import { api } from "@/lib/api";
import Sidebar from "@/components/sidebar";
import { GraduationCap, LogOut, Lock, Eye, EyeOff, Save, Mail, Phone, User } from "lucide-react";
import { validatePassword } from "@/lib/validation";
import type { Mentor } from "@/lib/types";

import "react-circular-progressbar/dist/styles.css";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { dispatch, loadStudents } = useApp();
  const [authChecked, setAuthChecked] = useState(false);
  const [isValid, setIsValid] = useState(false);
  const [role, setRole] = useState("");
  const [userName, setUserName] = useState("");
  const [mentorProfile, setMentorProfile] = useState<Mentor | null>(null);
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showOldPassword, setShowOldPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [showMentorPwdModal, setShowMentorPwdModal] = useState(false);

  useEffect(() => {
    const parseJwtUnexpired = (token: string | null): boolean => {
      if (!token) return false;
      try {
        const payloadPart = token.split(".")[1];
        if (!payloadPart) return false;
        const decoded = JSON.parse(atob(payloadPart.replace(/-/g, "+").replace(/_/g, "/"))) as { exp?: number };
        if (typeof decoded.exp === "number" && decoded.exp * 1000 <= Date.now()) {
          return false;
        }
        return true;
      } catch {
        return false;
      }
    };

    const token = localStorage.getItem("token");
    const currentRole = localStorage.getItem("role") || "ADMIN";
    setRole(currentRole);
    setUserName(localStorage.getItem("studentName") || "");

    const hasOptimisticToken = parseJwtUnexpired(token);
    if (hasOptimisticToken) {
      // Unblock initial dashboard paint immediately instead of stalling on a round-trip spinner.
      setIsValid(true);
      setAuthChecked(true);
      dispatch({ type: "LOGIN" });
    }

    const verifyInBackground = async () => {
      const valid = await api.verifyToken();
      if (!valid) {
        setIsValid(false);
        setAuthChecked(true);
        localStorage.removeItem("token");
        router.replace("/login");
        return;
      }
      if (!hasOptimisticToken) {
        setIsValid(true);
        setAuthChecked(true);
        dispatch({ type: "LOGIN" });
      }
      if (currentRole === "MENTOR") {
        api.getMentorMe()
          .then((me) => {
            setMentorProfile(me);
            if (me.name) {
              setUserName(me.name);
              localStorage.setItem("studentName", me.name);
            }
          })
          .catch((err) => {
            console.error("Failed to fetch mentor profile:", err);
          });
      }
    };

    void verifyInBackground();
  }, [router, dispatch]);

  useEffect(() => {
    if (authChecked && isValid && role === "STUDENT") {
      router.replace("/student-dashboard");
      return;
    }
    if (authChecked && isValid && role === "MENTOR" && !pathname.startsWith("/students") && !pathname.startsWith("/attendance/")) {
      router.replace("/students");
    }
  }, [authChecked, isValid, pathname, role, router]);

  useEffect(() => {
    // The token-desk login is limited to the night-stay token module.
    if (authChecked && isValid && role === "TOKEN" && !pathname.startsWith("/food")) {
      router.replace("/food/dashboard");
    }
    // The shared counter login can only reach the counter screen.
    if (authChecked && isValid && role === "COUNTER" && pathname !== "/food/scan") {
      router.replace("/food/scan");
    }
  }, [authChecked, isValid, pathname, role, router]);

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (!isValid) return null;

  const handleLogout = () => {
    dispatch({ type: "LOGOUT" });
    router.replace("/login");
  };

  const handleMentorPasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError("");
    setPasswordSuccess("");
    if (!oldPassword || !newPassword || !confirmPassword) {
      setPasswordError("Please fill in all password fields.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match.");
      return;
    }
    const pwdCheck = validatePassword(newPassword, "New password");
    if (!pwdCheck.valid) {
      setPasswordError(pwdCheck.error);
      return;
    }
    if (newPassword === oldPassword) {
      setPasswordError("New password must be different from your current password.");
      return;
    }

    setChangingPassword(true);
    try {
      await api.changeMentorPassword(oldPassword, newPassword);
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setShowMentorPwdModal(false);
      setPasswordSuccess("Password updated successfully!");
      const refreshedMe = await api.getMentorMe().catch(() => null);
      setMentorProfile((prev) =>
        refreshedMe
          ? { ...refreshedMe, is_first_login: false }
          : prev
          ? { ...prev, is_first_login: false }
          : prev
      );
      await loadStudents();
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : "Failed to change password");
    } finally {
      setChangingPassword(false);
    }
  };

  if (role === "MENTOR") {
    if (mentorProfile?.is_first_login) {
      return (
        <div className="min-h-screen bg-background flex flex-col">
          <header className="border-b border-border-light bg-surface shadow-sm">
            <div className="mx-auto flex max-w-[1100px] items-center justify-between gap-4 px-5 py-4 lg:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <div className="rounded-xl bg-gradient-to-br from-primary to-primary-vivid p-2.5 text-white shadow-sm">
                  <GraduationCap size={22} />
                </div>
                <div className="min-w-0">
                  <h1 className="truncate text-[18px] font-bold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
                    Mentor Portal
                  </h1>
                  <p className="truncate text-[12px] text-text-muted">Welcome, {mentorProfile.name || userName || "Mentor"}</p>
                </div>
              </div>
              <button
                onClick={handleLogout}
                className="flex shrink-0 items-center gap-2 rounded-xl border border-danger/30 bg-transparent px-3 py-2 text-[13px] font-semibold text-danger transition-colors hover:bg-danger-light"
              >
                <LogOut size={16} />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          </header>
          <main className="flex-1 flex items-center justify-center p-4">
            <form
              onSubmit={handleMentorPasswordChange}
              className="bg-surface rounded-xl shadow-2xl w-full max-w-md border border-border overflow-hidden"
            >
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
                    Please change your default password (<span className="font-mono font-semibold">mentor123</span>) to access your Mentor Portal.
                  </p>
                </div>

                {passwordError && (
                  <div className="p-2.5 rounded-lg bg-danger-light text-danger text-xs font-medium">
                    {passwordError}
                  </div>
                )}

                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1.5 block">
                    Current Password
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type={showOldPassword ? "text" : "password"}
                      value={oldPassword}
                      onChange={(e) => setOldPassword(e.target.value)}
                      placeholder="Enter current password"
                      className="input-field !pr-10 text-sm"
                      disabled={changingPassword}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowOldPassword(!showOldPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary bg-transparent border-0 cursor-pointer"
                    >
                      {showOldPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1.5 block">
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
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary bg-transparent border-0 cursor-pointer"
                    >
                      {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1.5 block">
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
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary bg-transparent border-0 cursor-pointer"
                    >
                      {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  className="btn-primary w-full justify-center py-2.5"
                  disabled={changingPassword}
                >
                  {changingPassword ? "Saving..." : (
                    <>
                      <Save size={16} />
                      <span>Save Password & Continue</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </main>
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-background">
        <header className="border-b border-border-light bg-surface shadow-sm">
          <div className="mx-auto flex max-w-[1100px] flex-wrap items-center justify-between gap-4 px-5 py-4 lg:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <div className="rounded-xl bg-gradient-to-br from-primary to-primary-vivid p-2.5 text-white shadow-sm">
                <GraduationCap size={22} />
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-[18px] font-bold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
                  Mentor Portal
                </h1>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-text-muted">
                  <span className="inline-flex items-center gap-1 font-medium text-text-primary">
                    <User size={12} /> {mentorProfile?.name || userName || "Mentor"}
                  </span>
                  {mentorProfile?.email && (
                    <span className="inline-flex items-center gap-1">
                      <Mail size={12} /> {mentorProfile.email}
                    </span>
                  )}
                  {mentorProfile?.phone && (
                    <span className="inline-flex items-center gap-1">
                      <Phone size={12} /> {mentorProfile.phone}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setPasswordError("");
                  setPasswordSuccess("");
                  setShowMentorPwdModal(true);
                }}
                className="flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-[12px] font-semibold text-text-primary hover:border-primary/40 hover:text-primary transition-colors cursor-pointer"
              >
                <Lock size={14} />
                <span className="hidden sm:inline">Change Password</span>
              </button>
              <button
                onClick={handleLogout}
                className="flex shrink-0 items-center gap-2 rounded-xl border border-danger/30 bg-transparent px-3 py-2 text-[13px] font-semibold text-danger transition-colors hover:bg-danger-light"
              >
                <LogOut size={16} />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-[1100px] px-5 py-6 lg:px-6">
          {passwordSuccess && (
            <div className="mb-4 p-3 rounded-lg bg-success-light text-success text-[13px] font-medium">
              {passwordSuccess}
            </div>
          )}
          {children}
        </main>

        {showMentorPwdModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
            onClick={() => !changingPassword && setShowMentorPwdModal(false)}
          >
            <form
              onSubmit={handleMentorPasswordChange}
              onClick={(e) => e.stopPropagation()}
              className="bg-surface rounded-xl shadow-2xl w-full max-w-md border border-border overflow-hidden"
            >
              <div className="flex items-center justify-between p-4 border-b border-border">
                <div className="flex items-center gap-2">
                  <Lock size={18} className="text-primary" />
                  <h2 className="text-[15px] font-bold text-text-primary m-0" style={{ fontFamily: "Sora, sans-serif" }}>
                    Change Password
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMentorPwdModal(false)}
                  className="text-text-muted hover:text-text-primary bg-transparent border-0 cursor-pointer text-sm"
                >
                  ✕
                </button>
              </div>
              <div className="p-4 space-y-3">
                {passwordError && (
                  <div className="p-2.5 rounded-lg bg-danger-light text-danger text-xs font-medium">
                    {passwordError}
                  </div>
                )}
                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1 block">Current Password</label>
                  <input
                    type="password"
                    value={oldPassword}
                    onChange={(e) => setOldPassword(e.target.value)}
                    className="input-field text-sm"
                    disabled={changingPassword}
                    required
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1 block">New Password</label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 8 chars (letters & numbers)"
                    className="input-field text-sm"
                    disabled={changingPassword}
                    required
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1 block">Confirm Password</label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="input-field text-sm"
                    disabled={changingPassword}
                    required
                  />
                </div>
              </div>
              <div className="p-4 border-t border-border flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowMentorPwdModal(false)}
                  className="btn-secondary flex-1 text-xs"
                  disabled={changingPassword}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary flex-1 justify-center text-xs" disabled={changingPassword}>
                  {changingPassword ? "Saving..." : "Save Password"}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-background relative">
      <div className="portal-blue-bg" aria-hidden="true">
        <div className="portal-blue-orb-1" />
        <div className="portal-blue-orb-2" />
      </div>
      <div className="relative z-10">
        <Sidebar />
        <main className="lg:ml-[240px] min-h-dvh pt-14 lg:pt-0 pb-[env(safe-area-inset-bottom)]">
          <div className={`container-fluid py-5 lg:py-6 mx-auto ${pathname.startsWith("/food") ? "max-w-[1500px]" : "max-w-[1100px]"}`}>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
