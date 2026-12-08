"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import {
  Award,
  BookOpen,
  Briefcase,
  Calendar,
  ChevronRight,
  FileCheck,
  FileText,
  Mail,
  Phone,
  Search,
  User,
  Users,
} from "lucide-react";
import type { Mentor, Student } from "@/lib/types";

interface MentorStudentPortalProps {
  students: Student[];
}

export default function MentorStudentPortal({ students }: MentorStudentPortalProps) {
  const [search, setSearch] = useState("");
  const [mentorProfile, setMentorProfile] = useState<Mentor | null>(null);

  useEffect(() => {
    api.getMentorMe()
      .then(setMentorProfile)
      .catch((err) => console.error("Failed to fetch mentor profile:", err));
  }, []);

  const filteredStudents = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return students;

    return students.filter((student) =>
      [student.fullName, student.enrollmentId, student.email, student.department, student.college]
        .some((value) => value?.toLowerCase().includes(query))
    );
  }, [search, students]);

  return (
    <div className="space-y-6 animate-fade-in">
      <section className="card p-6 lg:p-7 border border-border-light shadow-sm">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-primary">
              Mentor Profile & Workspace
            </p>
            <h1
              className="mt-1 text-2xl font-bold text-text-primary flex items-center gap-2"
              style={{ fontFamily: "Sora, sans-serif" }}
            >
              <User size={22} className="text-primary" />
              {mentorProfile?.name || "Mentor"}
            </h1>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[13px] text-text-secondary">
              <span className="inline-flex items-center gap-1.5">
                <Mail size={14} className="text-primary" />
                {mentorProfile?.email || "—"}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Phone size={14} className="text-primary" />
                {mentorProfile?.phone || "Not set"}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-xl bg-primary-light px-4 py-3 text-primary">
            <Users size={21} />
            <div>
              <p className="text-[11px] font-medium">Assigned Students</p>
              <p className="text-[16px] font-bold leading-tight">{students.length}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="card overflow-hidden border border-border-light shadow-sm">
        <div className="flex flex-col gap-4 border-b border-border-light p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-primary-light p-2 text-primary"><BookOpen size={18} /></div>
            <div>
              <h2 className="text-[16px] font-bold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
                Assigned Students
              </h2>
              <p className="text-[11px] text-text-muted">Select a student to view their complete record.</p>
            </div>
          </div>
          <div className="relative w-full sm:w-72">
            <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="input-field w-full py-2 !pl-10 text-[12px]"
              placeholder="Search students..."
              aria-label="Search students"
            />
          </div>
        </div>

        {filteredStudents.length === 0 ? (
          <div className="flex flex-col items-center px-5 py-14 text-center">
            <Users size={32} className="text-text-muted opacity-40" />
            <p className="mt-3 text-[14px] font-semibold text-text-primary">No students found.</p>
            <p className="mt-1 text-[12px] text-text-muted">
              {search ? "No students match your search criteria." : "No students are currently assigned to your mentor account."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border-light">
            {filteredStudents.map((student) => {
              const initials = student.fullName
                .split(" ")
                .map((part) => part[0])
                .join("")
                .slice(0, 2);

              const now = new Date();
              const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
              const endReached = Boolean(student.endDate) && todayStr >= student.endDate;
              const isCompleted = Boolean(student.completedAt || (student.internshipState === "Nil" && student.internshipId));
              const isActive =
                !isCompleted &&
                Boolean(student.signedOfferUrl) &&
                student.signedOfferStatus === "VERIFIED" &&
                (student.internshipState === "assigned" || student.status === "Assigned");
              const statusBadge = isCompleted
                ? { label: "Completed", cls: "bg-primary-light text-primary" }
                : isActive
                ? { label: "Ongoing", cls: "bg-success-light text-success" }
                : { label: "Pending", cls: "bg-warning-light text-warning" };
              const canGenerateCert = false;

              return (
                <div
                  key={student.id}
                  className="p-4 sm:p-5 space-y-3 hover:bg-primary-light/10 transition-colors"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-light text-[12px] font-bold text-primary">
                        {initials}
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/students/${student.id}`}
                            className="text-[14px] font-semibold text-text-primary hover:text-primary no-underline"
                          >
                            {student.fullName}
                          </Link>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${statusBadge.cls}`}>
                            {statusBadge.label}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-background border border-border text-[10px] font-medium text-text-secondary">
                            {student.year || "III Year"}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-text-muted">
                          <span className="font-mono text-text-secondary">ID: {student.enrollmentId || student.regno}</span>
                          {student.universityRollNo && (
                            <span className="font-mono text-text-secondary">Univ Reg: {student.universityRollNo}</span>
                          )}
                          {student.domain && (
                            <span className="font-medium text-primary">Domain: {student.domain}</span>
                          )}
                          <span className="inline-flex items-center gap-1"><Mail size={11} /> {student.email}</span>
                          {student.phone && <span className="inline-flex items-center gap-1"><Phone size={11} /> {student.phone}</span>}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-text-secondary">
                          <span>{student.department || "Department not specified"} · {student.college || "College not specified"}</span>
                          {student.internship && (
                            <span className="inline-flex items-center gap-1 text-primary font-medium">
                              <Briefcase size={11} /> {student.internship}
                            </span>
                          )}
                          {student.startDate && (
                            <span className="inline-flex items-center gap-1 text-text-muted">
                              <Calendar size={11} /> {student.startDate} → {student.endDate || "—"}
                            </span>
                          )}
                          <span className="font-semibold text-text-primary">
                            Attendance: {student.attendance_percentage ?? 0}%
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {canGenerateCert && !student.completionLetterUrl && (
                        <Link
                          href={`/students/completion-editor/${student.id}`}
                          className="btn-primary py-1.5 px-3 text-[11px] no-underline inline-flex items-center gap-1"
                        >
                          <Award size={13} /> Generate Cert
                        </Link>
                      )}
                      <Link
                        href={`/students/${student.id}`}
                        className="btn-secondary py-1.5 px-3 text-[11px] no-underline inline-flex items-center gap-1"
                      >
                        Full Profile <ChevronRight size={14} />
                      </Link>
                    </div>
                  </div>

                  {/* Student Documents */}
                  <div className="flex flex-wrap items-center gap-2 pt-1 pl-0 sm:pl-13">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Documents:</span>
                    {student.offerLetterUrl && (
                      <a
                        href={student.offerLetterUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-background border border-border text-[11px] font-semibold text-text-primary hover:border-primary/40 no-underline"
                      >
                        <FileText size={12} /> Offer Letter
                      </a>
                    )}
                    {student.signedOfferUrl && (
                      <a
                        href={student.signedOfferUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-primary-light/40 border border-primary/20 text-[11px] font-semibold text-primary no-underline"
                      >
                        <FileCheck size={12} /> Signed Offer
                      </a>
                    )}
                    {student.odLetterUrl && (
                      <a
                        href={student.odLetterUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-background border border-border text-[11px] font-semibold text-text-secondary no-underline"
                      >
                        <FileText size={12} /> OD Letter
                      </a>
                    )}
                    {student.projectDocumentUrl && (
                      <a
                        href={student.projectDocumentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-50 border border-blue-200 text-[11px] font-semibold text-blue-700 no-underline"
                      >
                        <Briefcase size={12} /> Project Document
                      </a>
                    )}
                    {student.completionLetterUrl && (
                      <a
                        href={student.completionLetterUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-success-light border border-success/30 text-[11px] font-semibold text-success no-underline"
                      >
                        <Award size={12} /> Completion Certificate
                      </a>
                    )}
                    {!student.offerLetterUrl &&
                      !student.signedOfferUrl &&
                      !student.odLetterUrl &&
                      !student.projectDocumentUrl &&
                      !student.completionLetterUrl && (
                        <span className="text-[11px] text-text-muted">No documents uploaded yet</span>
                      )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
