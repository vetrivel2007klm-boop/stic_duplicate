"use client";

import { useState, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useLiveSync } from "@/lib/store";
import { api, peekCachedGet, setCachedGet } from "@/lib/api";
import { addInternshipWorkingDays, calculateInternshipDays } from "@/lib/studentDisplay";
import { InternshipRecord, Project } from "@/lib/types";
import {
  Search,
  Briefcase,
  Calendar,
  FileText,
  Award,
  Trash2,
  Edit3,
  Loader2,
  X,
  KeyRound,
} from "lucide-react";
import AlertModal from "@/components/AlertModal";
import ConfirmModal from "@/components/ConfirmModal";
import PaginationControls from "@/components/PaginationControls";

const INTERNSHIPS_PAGE_SIZE = 10;

export default function InternshipsPage() {
  const router = useRouter();
  const [internships, setInternships] = useState<InternshipRecord[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [currentPage, setCurrentPage] = useState(1);
  const [mounted, setMounted] = useState(false);
  const [role, setRole] = useState<string>("ADMIN");

  useEffect(() => {
    setMounted(true);
    setRole(localStorage.getItem("role") || "ADMIN");
  }, []);

  // Edit Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingInternship, setEditingInternship] = useState<InternshipRecord | null>(null);
  const [formData, setFormData] = useState({
    project_id: "",
    stipend: false,
    start_date: new Date().toISOString().split("T")[0],
    end_date: "",
    status: "VPENDING",
  });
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

  const loadData = useCallback(async () => {
    try {
      const [internshipData, projectData] = await Promise.all([
        api.getAllInternships(),
        api.getProjects(),
      ]);
      setInternships(internshipData);
      setProjects(projectData);
    } catch (err) {
      console.error("Failed to load internships data:", err);
      showAlert("Failed to load internships data", "error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const cachedInternships = peekCachedGet<InternshipRecord[]>("internships:all");
    const cachedProjects = peekCachedGet<Project[]>("projects");
    if (cachedInternships) {
      setInternships(cachedInternships);
      if (cachedProjects) setProjects(cachedProjects);
      setLoading(false);
    } else {
      setLoading(internships.length === 0);
    }
    void loadData();
  }, [loadData]);

  useLiveSync(loadData, !modalOpen);

  const showAlert = (
    message: string,
    type: "success" | "error" | "warning" | "info" = "info",
    title?: string
  ) => {
    setAlertModal({ isOpen: true, message, type, title });
  };

  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  const isEndDateReached = (endDate: string | null | undefined) =>
    Boolean(endDate) && todayStr >= String(endDate);

  // Completion certificate unlocks once 100% attendance and end date are reached (admin approval required).
  const isCertUnlocked = (item: InternshipRecord) =>
    (Boolean(item.all_days_present) && isEndDateReached(item.end_date)) ||
    (String(item.status) === "COMPELETED" && Boolean(item.comp_cert_url));

  const canViewCompletionCert = (item: InternshipRecord) =>
    Boolean(item.comp_cert_url) &&
    (isEndDateReached(item.end_date) || String(item.status) === "COMPELETED" || !item.end_date);

  const handleOpenEditModal = (item: InternshipRecord) => {
    setEditingInternship(item);
    setFormData({
      project_id: item.project_id ? String(item.project_id) : "",
      stipend: Boolean(item.stipend),
      start_date: item.start_date || new Date().toISOString().split("T")[0],
      end_date: item.end_date || "",
      status: String(item.status),
    });
    setModalOpen(true);
  };

  const handleSubmitInternship = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInternship) return;

    setSubmitting(true);
    try {
      const updated = await api.updateInternship(editingInternship.id, {
        project_id: formData.project_id || null,
        stipend: formData.stipend,
        start_date: formData.start_date,
        end_date: formData.end_date || undefined,
        status: formData.status,
      });
      setInternships((prev) => {
        const next = prev.map((row) => (String(row.id) === String(editingInternship.id) ? { ...row, ...updated } : row));
        setCachedGet("internships:all", next, 10_000);
        return next;
      });
      showAlert("Internship updated successfully!", "success");
      setModalOpen(false);
      void loadData();
    } catch (err: unknown) {
      showAlert(err instanceof Error ? err.message : "Failed to save internship", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetStudentPassword = (studentId: string, studentName?: string) => {
    setConfirmModal({
      isOpen: true,
      title: "Reset Student Password",
      message: `Reset password for ${studentName || "this student"}? They will be able to log in with their registration number.`,
      onConfirm: async () => {
        try {
          const result = await api.resetStudentPassword(studentId);
          showAlert(result.message, "success");
        } catch (err: unknown) {
          showAlert(err instanceof Error ? err.message : "Failed to reset password", "error");
        } finally {
          setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        }
      },
    });
  };

  const handleDeleteInternship = (item: InternshipRecord) => {
    setConfirmModal({
      isOpen: true,
      title: "Delete Internship",
      message: `Are you sure you want to delete this internship for ${item.student_name}?`,
      onConfirm: async () => {
        try {
          await api.deleteInternship(item.id);
          setInternships((prev) => prev.filter((row) => String(row.id) !== String(item.id)));
          showAlert("Internship deleted successfully", "success");
        } catch (err: unknown) {
          showAlert(err instanceof Error ? err.message : "Failed to delete internship", "error");
        } finally {
          setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        }
      },
    });
  };



  const filtered = internships.filter((i) => {
    const matchesSearch =
      (i.student_name && i.student_name.toLowerCase().includes(search.toLowerCase())) ||
      (i.regno && i.regno.toLowerCase().includes(search.toLowerCase())) ||
      (i.project_name && i.project_name.toLowerCase().includes(search.toLowerCase()));

    const statusStr = String(i.status);
    const matchesStatus =
      statusFilter === "All" ||
      (statusFilter === "Pending" && statusStr === "VPENDING") ||
      (statusFilter === "Ongoing" && statusStr === "ONGOING") ||
      (statusFilter === "Completed" && statusStr === "COMPELETED");

    return matchesSearch && matchesStatus;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / INTERNSHIPS_PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pageOffset = (safePage - 1) * INTERNSHIPS_PAGE_SIZE;
  const paginatedInternships = filtered.slice(pageOffset, pageOffset + INTERNSHIPS_PAGE_SIZE);

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1
            className="text-xl lg:text-2xl font-bold text-text-primary flex items-center gap-2.5"
            style={{ fontFamily: "Sora, sans-serif" }}
          >
            <Briefcase className="text-primary" size={26} />
            Internships
          </h1>
          <p className="text-text-secondary text-[13px] mt-0.5">
            Manage internships, offer letters, and completion certificates
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="card p-3 lg:p-4">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1 flex items-center">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
            />
            <input
              type="text"
              placeholder="Search student, reg no, or project..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              className="input-field !pl-10 text-[13px]"
            />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {["All", "Pending", "Ongoing", "Completed"].map((s) => (
              <button
                key={s}
                onClick={() => {
                  setStatusFilter(s);
                  setCurrentPage(1);
                }}
                className={`
                  px-3 py-2 rounded-lg text-[12px] font-semibold border-0 cursor-pointer transition-all whitespace-nowrap
                  ${
                    statusFilter === s
                      ? "bg-gradient-to-r from-primary to-primary-vivid text-white shadow-sm"
                      : "bg-background text-text-secondary hover:bg-border-light"
                  }
                `}
                style={{ fontFamily: "Sora, sans-serif" }}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Internships List */}
      <div className="card">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={24} className="animate-spin text-primary" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 lg:py-16 text-text-muted">
            <Briefcase size={36} strokeWidth={1.2} className="mb-3 opacity-40" />
            <p
              className="text-[14px] font-medium"
              style={{ fontFamily: "Sora, sans-serif" }}
            >
              No internships found
            </p>
            <p className="text-[12px] mt-1">
              {search || statusFilter !== "All"
                ? "Try adjusting your filters"
                : "Add a student with a project in the Students tab to create an internship"}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-border-light bg-background/50">
                  <th className="px-4 py-3 text-[11px] font-bold text-text-muted uppercase tracking-wider">
                    Student
                  </th>
                  <th className="px-4 py-3 text-[11px] font-bold text-text-muted uppercase tracking-wider">
                    Project
                  </th>
                  <th className="px-4 py-3 text-[11px] font-bold text-text-muted uppercase tracking-wider">
                    Stipend
                  </th>
                  <th className="px-4 py-3 text-[11px] font-bold text-text-muted uppercase tracking-wider">
                    Duration
                  </th>
                  <th className="px-4 py-3 text-[11px] font-bold text-text-muted uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-4 py-3 text-[11px] font-bold text-text-muted uppercase tracking-wider text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-light text-[13px]">
                {paginatedInternships.map((item) => {
                  const statusStr = String(item.status);
                  const isCompleted = statusStr === "COMPELETED";
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-primary-light/10 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div>
                          <p className="font-semibold text-text-primary">
                            {item.student_name}
                          </p>
                          <p className="text-[11px] text-text-muted">
                            {item.regno}
                          </p>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-text-secondary font-medium">
                        {item.project_name && item.project_name !== "N/A"
                          ? item.project_name
                          : item.domain || "N/A"}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                            item.stipend
                              ? "bg-success-light text-success"
                              : "bg-border-light text-text-muted"
                          }`}
                        >
                          {item.stipend ? "Yes" : "No"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-text-secondary text-[12px]">
                        <div className="flex items-center gap-1">
                          <Calendar size={12} className="text-text-muted" />
                          <span>
                            {item.start_date || "—"} → {item.end_date || "—"}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                            statusStr === "ONGOING"
                              ? "bg-success-light text-success"
                              : statusStr === "COMPELETED"
                              ? "bg-primary-light text-primary"
                              : "bg-warning-light text-warning"
                          }`}
                          style={{ fontFamily: "Sora, sans-serif" }}
                        >
                          {statusStr === "ONGOING"
                            ? "Ongoing"
                            : statusStr === "COMPELETED"
                            ? "Completed"
                            : "Pending"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Project Document */}
                          {item.project_document_url ? (
                            <a
                              href={item.project_document_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 rounded-lg border border-blue-300 bg-blue-50 text-blue-600 hover:bg-blue-100 transition-all inline-flex items-center"
                              title="View Project Document"
                            >
                              <Briefcase size={15} />
                            </a>
                          ) : (
                            <button
                              type="button"
                              disabled
                              className="p-1.5 rounded-lg border border-border/80 bg-transparent text-text-muted/45 opacity-60 cursor-not-allowed inline-flex items-center"
                              title="Project Document not uploaded yet"
                              aria-label="Project Document unavailable"
                            >
                              <Briefcase size={15} />
                            </button>
                          )}

                          {/* Completion Certificate */}
                          {canViewCompletionCert(item) ? (
                            <a
                              href={item.comp_cert_url || "#"}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 rounded-lg border border-success/40 bg-success-light text-success hover:bg-success-light/80 transition-all inline-flex items-center"
                              title="View Completion Certificate"
                            >
                              <Award size={15} />
                            </a>
                          ) : role === "ADMIN" && item.stu_id && isCertUnlocked(item) ? (
                            <button
                              type="button"
                              onClick={() => router.push(`/students/completion-editor/${item.stu_id}`)}
                              className="p-1.5 rounded-lg border border-success/40 bg-success-light/60 text-success hover:bg-success-light transition-all cursor-pointer inline-flex items-center"
                              title="Approve & Generate Completion Certificate"
                            >
                              <Award size={15} />
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled
                              className="p-1.5 rounded-lg border border-border/80 bg-transparent text-text-muted/45 opacity-60 cursor-not-allowed inline-flex items-center"
                              title="Completion Certificate unavailable until 100% attendance and ending date are met"
                              aria-label="Completion Certificate unavailable"
                            >
                              <Award size={15} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <PaginationControls
          currentPage={safePage}
          totalItems={filtered.length}
          pageSize={INTERNSHIPS_PAGE_SIZE}
          onPageChange={setCurrentPage}
          itemLabel="internships"
        />
      </div>

      {/* Create / Edit Internship Modal */}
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
                Edit Internship
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-border-light text-text-muted hover:text-text-primary transition-colors border-0 bg-transparent cursor-pointer flex items-center justify-center"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitInternship} className="p-5 space-y-4">
              <div>
                <label className="label mb-1.5">Project *</label>
                <select
                  value={formData.project_id}
                  onChange={(e) =>
                    setFormData({ ...formData, project_id: e.target.value })
                  }
                  className="input-field text-[13px]"
                  required
                >
                  <option value="">Select Project</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.project_name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label mb-1.5">Start Date *</label>
                  <input
                    type="date"
                    value={formData.start_date}
                    onChange={(e) => {
                      const nextStart = e.target.value;
                      const currentWorkingDays =
                        formData.start_date && formData.end_date
                          ? calculateInternshipDays(formData.start_date, formData.end_date)
                          : 15;
                      setFormData({
                        ...formData,
                        start_date: nextStart,
                        end_date: nextStart ? addInternshipWorkingDays(nextStart, currentWorkingDays) : formData.end_date,
                      });
                    }}
                    className="input-field text-[13px]"
                    required
                  />
                </div>
                <div>
                  <label className="label mb-1.5">End Date *</label>
                  <input
                    type="date"
                    value={formData.end_date}
                    onChange={(e) =>
                      setFormData({ ...formData, end_date: e.target.value })
                    }
                    className="input-field text-[13px]"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="label mb-1.5">Status</label>
                <select
                  value={formData.status}
                  onChange={(e) =>
                    setFormData({ ...formData, status: e.target.value })
                  }
                  className="input-field text-[13px]"
                >
                  <option value="VPENDING">Pending</option>
                  <option value="ONGOING">Ongoing</option>
                  <option value="COMPELETED">Completed</option>
                </select>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="stipend"
                  checked={formData.stipend}
                  onChange={(e) =>
                    setFormData({ ...formData, stipend: e.target.checked })
                  }
                  className="rounded border-border accent-primary cursor-pointer w-4 h-4"
                />
                <label htmlFor="stipend" className="text-[13px] font-medium text-text-primary cursor-pointer">
                  Includes Stipend
                </label>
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
                  ) : (
                    "Save Changes"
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
