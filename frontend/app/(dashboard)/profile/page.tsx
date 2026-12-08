"use client";

import { useState, useEffect, useCallback } from "react";
import { useLiveSync } from "@/lib/store";
import { api } from "@/lib/api";
import { Mentor } from "@/lib/types";
import {
  UserCheck,
  Mail,
  Phone,
  Shield,
  Loader2,
  CheckCircle,
} from "lucide-react";

export default function ProfilePage() {
  const [role, setRole] = useState<string>("ADMIN");
  const [mentor, setMentor] = useState<Mentor | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (currentRole: string) => {
    try {
      if (currentRole === "MENTOR") {
        const data = await api.getMentorMe();
        setMentor(data);
      }
    } catch (err) {
      console.error("Failed to load profile:", err);
      // Fallback from localStorage
      const savedName = localStorage.getItem("studentName") || "Mentor";
      const userStr = localStorage.getItem("user");
      let email = "mentor@stic.edu.in";
      let id = "mentor-me";
      if (userStr) {
        try {
          const u = JSON.parse(userStr);
          if (u.email) email = u.email;
          if (u.id) id = u.id;
        } catch {}
      }
      setMentor({
        id,
        name: savedName,
        email,
        phone: "",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const savedRole = localStorage.getItem("role") || "ADMIN";
    setRole(savedRole);
    setLoading(true);
    void loadProfile(savedRole);
  }, [loadProfile]);

  useLiveSync(() => loadProfile(role), role === "MENTOR");

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="flex flex-col items-center gap-3">
          <Loader2 size={32} className="animate-spin text-primary" />
          <p className="text-[13px] text-text-muted">Loading profile...</p>
        </div>
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 animate-fade-in">
        <div>
          <h1
            className="text-xl lg:text-2xl font-bold text-text-primary"
            style={{ fontFamily: "Sora, sans-serif" }}
          >
            {role === "MENTOR" ? "My Profile" : "Account Overview"}
          </h1>
          <p className="text-text-secondary text-[13px] mt-0.5">
            {role === "MENTOR"
              ? "View your mentor profile information"
              : "System Administrator account settings and permissions"}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fade-in stagger-1" style={{ opacity: 0 }}>
        {/* Left Column: Main Profile Card */}
        <div className="lg:col-span-2 space-y-6">
          <div className="card p-6 border border-border-light shadow-sm">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 pb-6 border-b border-border-light">
              <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-primary/20 to-primary-light flex items-center justify-center text-primary shadow-sm border border-primary/20 flex-shrink-0">
                {role === "MENTOR" ? (
                  <UserCheck size={38} className="text-primary" />
                ) : (
                  <Shield size={38} className="text-primary" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2
                    className="text-lg font-bold text-text-primary m-0 truncate"
                    style={{ fontFamily: "Sora, sans-serif" }}
                  >
                    {role === "MENTOR" ? (mentor?.name || "Mentor") : "System Administrator"}
                  </h2>
                  <span
                    className={`badge ${
                      role === "MENTOR" ? "badge-info" : "badge-purple"
                    } text-[11px] font-semibold`}
                  >
                    {role === "MENTOR" ? "Mentor" : "Administrator"}
                  </span>
                </div>
                <p className="text-[13px] text-text-muted mt-1 flex items-center gap-1.5">
                  <Mail size={14} className="text-text-muted shrink-0" />
                  <span className="truncate">
                    {role === "MENTOR" ? (mentor?.email || "mentor@stic.edu.in") : "admin@stic.edu.in"}
                  </span>
                </p>
                {role === "MENTOR" && mentor?.phone && (
                  <p className="text-[13px] text-text-muted mt-0.5 flex items-center gap-1.5">
                    <Phone size={14} className="text-text-muted shrink-0" />
                    <span>{mentor.phone}</span>
                  </p>
                )}
              </div>
            </div>

            {/* Profile Field Details */}
            <div className="pt-6 space-y-4">
              <h3
                className="text-[13px] font-bold text-text-muted uppercase tracking-wider mb-4"
                style={{ fontFamily: "Sora, sans-serif" }}
              >
                Profile Information
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-3.5 bg-surface-elevated rounded-xl border border-border-light">
                  <p className="text-[11px] text-text-muted font-medium uppercase tracking-wide">Full Name</p>
                  <p className="text-[14px] font-semibold text-text-primary mt-1">
                    {role === "MENTOR" ? (mentor?.name || "Dr. Ramesh K") : "Administrator"}
                  </p>
                </div>

                <div className="p-3.5 bg-surface-elevated rounded-xl border border-border-light">
                  <p className="text-[11px] text-text-muted font-medium uppercase tracking-wide">Email Address</p>
                  <p className="text-[14px] font-semibold text-text-primary mt-1 truncate">
                    {role === "MENTOR" ? (mentor?.email || "mentor@stic.edu.in") : "admin@stic.edu.in"}
                  </p>
                </div>

                <div className="p-3.5 bg-surface-elevated rounded-xl border border-border-light">
                  <p className="text-[11px] text-text-muted font-medium uppercase tracking-wide">Contact Phone</p>
                  <p className="text-[14px] font-semibold text-text-primary mt-1">
                    {role === "MENTOR" ? (mentor?.phone || "Not specified") : "+91 (Admin Desk)"}
                  </p>
                </div>

                <div className="p-3.5 bg-surface-elevated rounded-xl border border-border-light">
                  <p className="text-[11px] text-text-muted font-medium uppercase tracking-wide">Assigned Role</p>
                  <p className="text-[14px] font-semibold text-primary mt-1 flex items-center gap-1.5">
                    <Shield size={14} />
                    <span>{role === "MENTOR" ? "Mentor Access" : "Full Administrator"}</span>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Security & Role Scope */}
        <div className="space-y-6">
          <div className="card p-5 border border-border-light space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-border-light">
              <div className="p-2 rounded-lg bg-primary-light text-primary">
                <Shield size={18} />
              </div>
              <div>
                <h3
                  className="text-[14px] font-bold text-text-primary m-0"
                  style={{ fontFamily: "Sora, sans-serif" }}
                >
                  Permissions & Scope
                </h3>
                <p className="text-[11px] text-text-muted mt-0.5">
                  Role capabilities overview
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              {role === "MENTOR" ? (
                <>
                  <div className="flex items-start gap-2 text-[12px] text-text-secondary">
                    <CheckCircle size={15} className="text-success mt-0.5 flex-shrink-0" />
                    <span>View your personal mentor profile</span>
                  </div>
                  <div className="flex items-start gap-2 text-[12px] text-text-secondary">
                    <CheckCircle size={15} className="text-success mt-0.5 flex-shrink-0" />
                    <span>Track and record student attendance</span>
                  </div>
                  <div className="flex items-start gap-2 text-[12px] text-text-secondary">
                    <CheckCircle size={15} className="text-success mt-0.5 flex-shrink-0" />
                    <span>View internship projects & student rosters</span>
                  </div>
                  <div className="flex items-start gap-2 text-[12px] text-text-muted pt-2 border-t border-border-light">
                    <Shield size={14} className="text-primary mt-0.5 flex-shrink-0" />
                    <span>Administrative functions (adding/deleting other mentors) are restricted to Administrator accounts.</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-start gap-2 text-[12px] text-text-secondary">
                    <CheckCircle size={15} className="text-success mt-0.5 flex-shrink-0" />
                    <span>Full management of Mentors (Add, Edit, Delete, Reset Password)</span>
                  </div>
                  <div className="flex items-start gap-2 text-[12px] text-text-secondary">
                    <CheckCircle size={15} className="text-success mt-0.5 flex-shrink-0" />
                    <span>Full Student & Internship lifecycle management</span>
                  </div>
                  <div className="flex items-start gap-2 text-[12px] text-text-secondary">
                    <CheckCircle size={15} className="text-success mt-0.5 flex-shrink-0" />
                    <span>Attendance tracking & batch barcode operations</span>
                  </div>
                  <div className="flex items-start gap-2 text-[12px] text-text-secondary">
                    <CheckCircle size={15} className="text-success mt-0.5 flex-shrink-0" />
                    <span>Bulk CSV uploads and document generation</span>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

    </div>
  );
}
