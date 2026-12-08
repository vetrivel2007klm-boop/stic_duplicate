"use client";

import { useState, useEffect, useCallback, Fragment } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createPortal } from "react-dom";
import { useLiveSync } from "@/lib/store";
import { api, peekCachedGet, setCachedGet } from "@/lib/api";
import { Mentor } from "@/lib/types";
import { sanitizePhoneInput, suggestMentorEmail, validateEmail, validateMentorEmail, validateName, validatePhone } from "@/lib/validation";
import {
  Search,
  Plus,
  UserCheck,
  Mail,
  Phone,
  Edit3,
  Trash2,
  KeyRound,
  Loader2,
  X,
  Users,
  ChevronDown,
  ChevronUp,
  Briefcase,
  ExternalLink,
  FileText,
  FileCheck,
  Award,
} from "lucide-react";
import AlertModal from "@/components/AlertModal";
import ConfirmModal from "@/components/ConfirmModal";

export default function MentorsPage() {
  const router = useRouter();
  const [mentors, setMentors] = useState<Mentor[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [mounted, setMounted] = useState(false);
  const [expandedMentors, setExpandedMentors] = useState<Record<string, boolean>>({});

  const toggleExpand = (mentorId: string) => {
    setExpandedMentors((prev) => ({ ...prev, [mentorId]: !prev[mentorId] }));
  };

  // Create / Edit Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMentor, setEditingMentor] = useState<Mentor | null>(null);
  const [formData, setFormData] = useState({ name: "", email: "", phone: "" });
  const [emailTouched, setEmailTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Alert & Confirm Modal State
  const [alertModal, setAlertModal] = useState<{
    isOpen: boolean;
    message: string;
    type: "success" | "error" | "warning" | "info";
    title?: string;
  }>({ isOpen: false, message: "", type: "info" });

  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title?: string;
    message: string;
    onConfirm: () => void;
  }>({ isOpen: false, message: "", onConfirm: () => {} });

  const loadMentors = useCallback(async () => {
    try {
      const data = await api.getMentors();
      setMentors(data);
    } catch (err) {
      console.error("Failed to load mentors:", err);
      showAlert("Failed to load mentor list", "error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setMounted(true);
    const role = localStorage.getItem("role") || "ADMIN";
    if (role === "MENTOR") {
      router.replace("/profile");
      return;
    }
    const cached = peekCachedGet<Mentor[]>("mentors");
    if (cached && cached.length > 0) {
      setMentors(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    void loadMentors();
  }, [router, loadMentors]);

  useLiveSync(loadMentors, !modalOpen);

  const showAlert = (
    message: string,
    type: "success" | "error" | "warning" | "info" = "info",
    title?: string
  ) => {
    setAlertModal({ isOpen: true, message, type, title });
  };

  const handleOpenAddModal = () => {
    setEditingMentor(null);
    setEmailTouched(false);
    setFormData({ name: "", email: "", phone: "" });
    setModalOpen(true);
  };

  const handleOpenEditModal = (mentor: Mentor) => {
    setEditingMentor(mentor);
    setEmailTouched(true);
    setFormData({
      name: mentor.name || "",
      email: mentor.email || "",
      phone: mentor.phone || "",
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nameCheck = validateName(formData.name, "Mentor name");
    if (!nameCheck.valid) {
      showAlert(nameCheck.error, "warning");
      return;
    }
    const emailUnchanged = Boolean(
      editingMentor && formData.email.trim().toLowerCase() === (editingMentor.email || "").toLowerCase()
    );
    const emailCheck = emailUnchanged
      ? validateEmail(formData.email)
      : validateMentorEmail(formData.email);
    if (!emailCheck.valid) {
      showAlert(emailCheck.error, "warning");
      return;
    }
    const phoneCheck = validatePhone(formData.phone, { required: true });
    if (!phoneCheck.valid || !phoneCheck.value) {
      showAlert(phoneCheck.valid ? "Phone number is required." : phoneCheck.error, "warning");
      return;
    }

    const payload = {
      name: nameCheck.value,
      email: emailCheck.value,
      phone: phoneCheck.value,
    };

    setSubmitting(true);
    try {
      if (editingMentor) {
        const id = editingMentor.mid || editingMentor.id;
        const updated = await api.updateMentor(id, payload);
        setMentors((prev) => {
          const next = prev.map((m) => ((m.mid || m.id) === id ? updated : m));
          setCachedGet("mentors", next, 15_000);
          return next;
        });
        showAlert("Mentor details updated successfully!", "success");
      } else {
        const created = await api.createMentor(payload);
        setMentors((prev) => {
          const next = [...prev, created].sort((a, b) => a.name.localeCompare(b.name));
          setCachedGet("mentors", next, 15_000);
          return next;
        });
        showAlert(`New mentor added successfully. Login credentials have been sent to ${emailCheck.value}.`, "success");
      }
      setModalOpen(false);
    } catch (err: unknown) {
      showAlert(err instanceof Error ? err.message : "Failed to save mentor details", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteMentor = (mentor: Mentor) => {
    const id = mentor.mid || mentor.id;
    setConfirmModal({
      isOpen: true,
      title: "Delete Mentor",
      message: `Are you sure you want to delete mentor "${mentor.name}"? This action cannot be undone.`,
      onConfirm: async () => {
        try {
          await api.deleteMentor(id);
          setMentors((prev) => {
            const next = prev.filter((m) => (m.mid || m.id) !== id);
            setCachedGet("mentors", next, 15_000);
            return next;
          });
          showAlert("Mentor deleted successfully", "success");
        } catch (err: unknown) {
          showAlert(err instanceof Error ? err.message : "Failed to delete mentor", "error");
        } finally {
          setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        }
      },
    });
  };

  const handleResetPassword = (mentor: Mentor) => {
    const id = mentor.mid || mentor.id;
    setConfirmModal({
      isOpen: true,
      title: "Reset Mentor Password",
      message: `Reset login password for mentor "${mentor.name}"?`,
      onConfirm: async () => {
        try {
          const res = await api.resetMentorPassword(id);
          showAlert(res.message || `Password for ${mentor.name} has been reset`, "success");
        } catch (err: unknown) {
          showAlert(err instanceof Error ? err.message : "Failed to reset password", "error");
        } finally {
          setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        }
      },
    });
  };

  const filteredMentors = mentors.filter(
    (m) =>
      m.name.toLowerCase().includes(search.toLowerCase()) ||
      (m.email && m.email.toLowerCase().includes(search.toLowerCase())) ||
      (m.phone && m.phone.includes(search))
  );

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1
            className="text-xl lg:text-2xl font-bold text-text-primary flex items-center gap-2.5"
            style={{ fontFamily: "Sora, sans-serif" }}
          >
            <UserCheck className="text-primary" size={26} />
            Mentors
          </h1>
          <p className="text-text-secondary text-[13px] mt-0.5">
            Manage mentor details and credentials
          </p>
        </div>
        <button onClick={handleOpenAddModal} className="btn-primary">
          <Plus size={16} /> Add Mentor
        </button>
      </div>

      {/* Search Bar */}
      <div className="card p-3 lg:p-4">
        <div className="relative flex items-center">
          <Search
            size={16}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
          />
          <input
            type="text"
            placeholder="Search by name, email, or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-field !pl-10 text-[13px]"
          />
        </div>
      </div>

      {/* Mentors Table / Cards */}
      <div className="card">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={24} className="animate-spin text-primary" />
          </div>
        ) : filteredMentors.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 lg:py-16 text-text-muted">
            <Users size={36} strokeWidth={1.2} className="mb-3 opacity-40" />
            <p
              className="text-[14px] font-medium"
              style={{ fontFamily: "Sora, sans-serif" }}
            >
              No mentors found
            </p>
            <p className="text-[12px] mt-1">
              {search ? "Try adjusting your search query" : "Click 'Add Mentor' to register a new mentor"}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-border-light bg-background/50">
                  <th className="px-4 py-3 text-[11px] font-bold text-text-muted uppercase tracking-wider">
                    S.No
                  </th>
                  <th className="px-4 py-3 text-[11px] font-bold text-text-muted uppercase tracking-wider">
                    Name
                  </th>
                  <th className="px-4 py-3 text-[11px] font-bold text-text-muted uppercase tracking-wider">
                    Email
                  </th>
                  <th className="px-4 py-3 text-[11px] font-bold text-text-muted uppercase tracking-wider">
                    Phone
                  </th>
                  <th className="px-4 py-3 text-[11px] font-bold text-text-muted uppercase tracking-wider">
                    Allocated Students
                  </th>
                  <th className="px-4 py-3 text-[11px] font-bold text-text-muted uppercase tracking-wider text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-light text-[13px]">
                {filteredMentors.map((mentor, index) => {
                  const mentorKey = mentor.mid || mentor.id || String(index);
                  const isExpanded = Boolean(expandedMentors[mentorKey]);
                  const allocatedCount = mentor.allocated_count ?? mentor.students?.length ?? 0;

                  return (
                    <Fragment key={mentorKey}>
                      <tr className="hover:bg-primary-light/10 transition-colors">
                        <td className="px-4 py-3 text-text-muted font-medium w-12">
                          {index + 1}
                        </td>
                        <td className="px-4 py-3 font-semibold text-text-primary">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-primary-light flex items-center justify-center text-primary font-bold text-[12px]">
                              {mentor.name.substring(0, 2).toUpperCase()}
                            </div>
                            <span>{mentor.name}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-text-secondary">
                          <div className="flex items-center gap-1.5">
                            <Mail size={13} className="text-text-muted" />
                            <span>{mentor.email || "N/A"}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-text-secondary">
                          <div className="flex items-center gap-1.5">
                            <Phone size={13} className="text-text-muted" />
                            <span>{mentor.phone || "N/A"}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {allocatedCount > 0 ? (
                            <button
                              type="button"
                              onClick={() => toggleExpand(mentorKey)}
                              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[12px] font-semibold bg-primary/10 text-primary hover:bg-primary hover:text-white transition-all cursor-pointer border-0 shadow-sm"
                              title="Click to view allocated student details"
                            >
                              <Users size={13} />
                              <span>
                                {allocatedCount} {allocatedCount === 1 ? "Student" : "Students"}
                              </span>
                              {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-border-light text-text-muted">
                              0 Students
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => handleResetPassword(mentor)}
                              className="p-1.5 rounded text-text-muted hover:text-warning hover:bg-warning/10 transition-all border-0 bg-transparent cursor-pointer"
                              title="Reset Password"
                            >
                              <KeyRound size={15} />
                            </button>
                            <button
                              onClick={() => handleOpenEditModal(mentor)}
                              className="p-1.5 rounded text-text-muted hover:text-primary hover:bg-primary-light transition-all border-0 bg-transparent cursor-pointer"
                              title="Edit Mentor"
                            >
                              <Edit3 size={15} />
                            </button>
                            <button
                              onClick={() => handleDeleteMentor(mentor)}
                              className="p-1.5 rounded text-text-muted hover:text-danger hover:bg-danger-light transition-all border-0 bg-transparent cursor-pointer"
                              title="Delete Mentor"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-background/80">
                          <td colSpan={6} className="p-0 border-b border-border">
                            <div className="p-4 bg-surface/70 border-y border-border-light animate-fade-in space-y-3">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                  <div className="w-6 h-6 rounded-md bg-primary-light text-primary flex items-center justify-center">
                                    <Users size={13} />
                                  </div>
                                  <h4
                                    className="text-[13px] font-bold text-text-primary m-0"
                                    style={{ fontFamily: "Sora, sans-serif" }}
                                  >
                                    Students Allocated to {mentor.name} ({mentor.students?.length || 0})
                                  </h4>
                                </div>
                                <span className="text-[11px] text-text-muted">
                                  Mentor: <span className="font-semibold text-text-primary">{mentor.name}</span>
                                </span>
                              </div>

                              {mentor.students && mentor.students.length > 0 ? (
                                <div className="overflow-x-auto rounded-lg border border-border bg-surface">
                                  <table className="w-full text-left text-[12px]">
                                      <thead>
                                        <tr className="border-b border-border-light bg-background/60 text-text-muted text-[11px] uppercase tracking-wider font-semibold">
                                          <th className="py-2.5 px-3.5">Student</th>
                                          <th className="py-2.5 px-3.5">Reg No / Year</th>
                                          <th className="py-2.5 px-3.5">Dept & College</th>
                                          <th className="py-2.5 px-3.5">Project & Status</th>
                                          <th className="py-2.5 px-3.5 text-right">Action</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-border-light">
                                        {mentor.students.map((st) => {
                                          const stStatus =
                                            st.status === "COMPELETED"
                                              ? { label: "Completed", cls: "bg-primary-light text-primary" }
                                              : st.status === "ONGOING"
                                              ? { label: "Ongoing", cls: "bg-success-light text-success" }
                                              : { label: "Pending", cls: "bg-warning-light text-warning" };
                                          return (
                                            <tr key={st.id || st.regno} className="hover:bg-primary-light/5 transition-colors">
                                              <td className="py-2.5 px-3.5 text-text-primary">
                                                <div className="flex items-center gap-2">
                                                  <div className="w-7 h-7 rounded-full bg-primary-light flex items-center justify-center text-primary text-[10px] font-bold shrink-0">
                                                    {st.name.slice(0, 2).toUpperCase()}
                                                  </div>
                                                  <div className="min-w-0">
                                                    <p className="font-semibold truncate max-w-[165px] m-0">{st.name}</p>
                                                    {st.email && (
                                                      <p className="text-[10px] text-text-muted truncate max-w-[165px] m-0">{st.email}</p>
                                                    )}
                                                    {st.phone && (
                                                      <p className="text-[10px] text-text-muted m-0">{st.phone}</p>
                                                    )}
                                                  </div>
                                                </div>
                                              </td>
                                              <td className="py-2.5 px-3.5">
                                                <p className="font-mono text-[11px] text-text-primary m-0">{st.regno}</p>
                                                {st.university_roll_no && (
                                                  <p className="font-mono text-[10px] text-text-muted m-0">Univ: {st.university_roll_no}</p>
                                                )}
                                                <span className="badge badge-neutral text-[10px] mt-1 inline-block">
                                                  {st.year || "III Year"}
                                                </span>
                                              </td>
                                              <td className="py-2.5 px-3.5 text-text-secondary">
                                                <p className="text-[11px] font-medium text-text-primary m-0">{st.department || "—"}</p>
                                                <p className="text-[10px] text-text-muted m-0">{st.college || "—"}</p>
                                              </td>
                                              <td className="py-2.5 px-3.5 text-text-secondary">
                                                {st.project || st.domain ? (
                                                  <span className="inline-flex items-center gap-1 text-primary font-medium text-[11px]">
                                                    <Briefcase size={12} className="shrink-0" />
                                                    <span className="truncate max-w-[165px]">{st.project || st.domain}</span>
                                                  </span>
                                                ) : (
                                                  <span className="text-text-muted text-[11px]">Not Assigned</span>
                                                )}
                                                {st.project && st.domain && (
                                                  <p className="text-[10px] text-text-muted m-0 mt-0.5 truncate max-w-[165px]">Domain: {st.domain}</p>
                                                )}
                                                <div className="flex items-center gap-1.5 mt-1">
                                                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${stStatus.cls}`}>
                                                    {stStatus.label}
                                                  </span>
                                                  {typeof st.attendance_percentage === "number" && (
                                                    <span className="text-[10px] text-text-muted">
                                                      {st.attendance_percentage}% att.
                                                    </span>
                                                  )}
                                                </div>
                                              </td>
                                              <td className="py-2.5 px-3.5 text-right">
                                                <Link
                                                  href={`/students/${st.id}`}
                                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline no-underline"
                                                >
                                                  Profile <ExternalLink size={11} />
                                                </Link>
                                              </td>
                                            </tr>
                                          );
                                        })}
                                      </tbody>
                                  </table>
                                </div>
                              ) : (
                                <p className="text-[12px] text-text-muted m-0 py-2">
                                  No students currently allocated to this mentor.
                                </p>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Mentor Modal */}
      {modalOpen && mounted && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in"
          style={{ backgroundColor: "rgba(0, 0, 0, 0.5)" }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setModalOpen(false);
            }
          }}
        >
          <div
            className="bg-surface rounded-xl shadow-2xl w-full max-w-md animate-scale-up border border-border overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-5 border-b border-border">
              <h2
                className="text-[16px] font-bold text-text-primary m-0"
                style={{ fontFamily: "Sora, sans-serif" }}
              >
                {editingMentor ? "Edit Mentor Details" : "Add New Mentor"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-border-light text-text-muted hover:text-text-primary transition-colors border-0 bg-transparent cursor-pointer flex items-center justify-center"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div>
                <label className="label mb-1.5">Full Name *</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    setFormData((prev) => ({
                      ...prev,
                      name: nextName,
                      email: !editingMentor && !emailTouched ? suggestMentorEmail(nextName) : prev.email,
                    }));
                  }}
                  placeholder="e.g., Dr. Rajesh Kumar"
                  className="input-field text-[13px] px-3.5 py-2.5"
                  required
                />
              </div>

              <div>
                <label className="label mb-1.5">Email Address *</label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => {
                    setEmailTouched(true);
                    setFormData({ ...formData, email: e.target.value });
                  }}
                  placeholder="e.g., name@sairam.edu.in"
                  className="input-field text-[13px] px-3.5 py-2.5"
                  required
                />
              </div>

              <div>
                <label className="label mb-1.5">Phone Number (10 digits) *</label>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={formData.phone}
                  onChange={(e) =>
                    setFormData({ ...formData, phone: sanitizePhoneInput(e.target.value) })
                  }
                  placeholder="e.g., 9876543210"
                  className="input-field text-[13px] px-3.5 py-2.5"
                  required
                />
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="btn-secondary flex-1 justify-center py-2.5"
                  disabled={submitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary flex-1 justify-center py-2.5"
                  disabled={submitting}
                >
                  {submitting ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : editingMentor ? (
                    "Save Changes"
                  ) : (
                    "Add Mentor"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Alert & Confirm Modals */}
      <AlertModal
        isOpen={alertModal.isOpen}
        onClose={() => setAlertModal((prev) => ({ ...prev, isOpen: false }))}
        message={alertModal.message}
        type={alertModal.type}
        title={alertModal.title}
      />

      <ConfirmModal
        isOpen={confirmModal.isOpen}
        onClose={() => setConfirmModal((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={confirmModal.onConfirm}
        message={confirmModal.message}
        title={confirmModal.title}
      />
    </div>
  );
}
