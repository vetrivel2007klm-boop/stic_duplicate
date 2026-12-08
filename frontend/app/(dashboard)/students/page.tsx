"use client";

import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useApp } from "@/lib/store";
import { api } from "@/lib/api";
import {
  Search,
  Plus,
  Trash2,
  Users,
  ChevronRight,
  Upload,
  X,
  Loader2,
  FileText,
  CheckCircle,
  Download,
  KeyRound,
  Edit3,
  FileCheck,
  XCircle,
} from "lucide-react";
import { CircularProgressbar, buildStyles } from "react-circular-progressbar";
//import "react-circular-progressbar/dist/styles.css";
import {
  defaultOfferLetterContent,
  generateOfferLetterFromTemplate,
} from "@/lib/offerLetter";
import UploadSignedOfferModal from "@/components/UploadSignedOfferModal";
import AlertModal from "@/components/AlertModal";
import type { Student } from "@/lib/types";

import ConfirmModal from "@/components/ConfirmModal";
import MentorStudentPortal from "@/components/MentorStudentPortal";
import PaginationControls from "@/components/PaginationControls";

const STUDENTS_PAGE_SIZE = 10;

export default function StudentsPage() {
  
  const router = useRouter();
  //const { getInternshipName } = useApp()
  const { state, dispatch, loadStudents } = useApp();
  const { students } = state;
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [currentPage, setCurrentPage] = useState(1);
  const [mounted, setMounted] = useState(false);
  const [role, setRole] = useState<string>("ADMIN");

  const updateCurrentPage = (page: number) => {
    const safeNext = Math.max(1, page);
    setCurrentPage(safeNext);
    if (typeof window !== "undefined") {
      sessionStorage.setItem("students_current_page", String(safeNext));
      const nextUrl = safeNext > 1 ? `/students?page=${safeNext}` : "/students";
      window.history.replaceState(null, "", nextUrl);
    }
  };

  useEffect(() => {
    setMounted(true);
    const params = new URLSearchParams(window.location.search);
    const rawPage = params.get("page") ?? sessionStorage.getItem("students_current_page");
    const parsedPage = rawPage ? Number.parseInt(rawPage, 10) : 1;
    if (Number.isFinite(parsedPage) && parsedPage > 1) {
      setCurrentPage(parsedPage);
      sessionStorage.setItem("students_current_page", String(parsedPage));
    }
    void loadStudents(students.length > 0);
    const currentRole = localStorage.getItem("role") || "ADMIN";
    setRole(currentRole);
  }, [loadStudents]);

  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [showBulkUpload, setShowBulkUpload] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [uploadSuccess, setUploadSuccess] = useState("");
  const [uploadWarnings, setUploadWarnings] = useState<string[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [selectedInternship, setSelectedInternship] = useState<{ id: string; name: string } | null>(null);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      if (!file.name.endsWith('.csv')) {
        setUploadError("Please drop a valid .csv file");
        return;
      }
      setSelectedFile(file);
      setUploadError("");
    }
  };
  const [activating, setActivating] = useState<string | null>(null);
  const [regeneratingOffer, setRegeneratingOffer] = useState<string | null>(null);
  const [verifyingStudentId, setVerifyingStudentId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Student | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectError, setRejectError] = useState("");
  
  // Modal states
  const [alertModal, setAlertModal] = useState<{ isOpen: boolean; message: string; type: "success" | "error" | "warning" | "info"; title?: string }>({
    isOpen: false,
    message: "",
    type: "info",
  });
  const [confirmModal, setConfirmModal] = useState<{ isOpen: boolean; message: string; onConfirm: () => void; title?: string; confirmText?: string; type?: "danger" | "warning" | "info" }>({
    isOpen: false,
    message: "",
    onConfirm: () => {},
  });

  const getStudentStatusCategory = (student: Student): "Active" | "Pending" | "Completed" => {
    if (student.completedAt || (student.internshipState === "Nil" && student.internshipId)) {
      return "Completed";
    }
    if (
      (student.internshipState === "assigned" || student.status === "Assigned") &&
      Boolean(student.signedOfferUrl)
    ) {
      return "Active";
    }
    if (student.internshipState === "studying" || student.status === "Studying") {
      return "Active";
    }
    return "Pending";
  };

  const filtered = students.filter((s) => {
    const matchesSearch =
      s.fullName.toLowerCase().includes(search.toLowerCase()) ||
      s.email.toLowerCase().includes(search.toLowerCase()) ||
      s.enrollmentId.toLowerCase().includes(search.toLowerCase()) ||
      (s.internship && s.internship.toLowerCase().includes(search.toLowerCase())) ||
      (s.department && s.department.toLowerCase().includes(search.toLowerCase())) ||
      (s.college && s.college.toLowerCase().includes(search.toLowerCase())) ||
      (s.mentorName && s.mentorName.toLowerCase().includes(search.toLowerCase()));
    const statusCat = getStudentStatusCategory(s);
    const matchesStatus = statusFilter === "All" || statusCat === statusFilter;
    return matchesSearch && matchesStatus;
  }).sort((a, b) => a.fullName.localeCompare(b.fullName));

  const totalPages = Math.max(1, Math.ceil(filtered.length / STUDENTS_PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pageOffset = (safePage - 1) * STUDENTS_PAGE_SIZE;
  const paginatedStudents = filtered.slice(pageOffset, pageOffset + STUDENTS_PAGE_SIZE);

  // Helper function to get project display text based on state
  const getProjectDisplay = (student: typeof students[0]) => {
    return student.internship || "Not Assigned";
  };

  const renderSignedOfferActions = (student: Student) => {
    const isPendingVerification = !student.signedOfferStatus || student.signedOfferStatus === "PENDING";
    if (role !== "ADMIN" || !student.internshipId || !student.signedOfferUrl || !isPendingVerification) {
      return null;
    }
    const isBusy = verifyingStudentId === student.id;
    return (
      <>
        <a
          href={student.signedOfferUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="p-1.5 rounded text-warning hover:bg-warning-light transition-all inline-flex items-center"
          title="View Signed Offer (Pending Verification)"
        >
          <FileCheck size={15} />
        </a>
        <button
          type="button"
          disabled={isBusy}
          onClick={(e) => {
            e.stopPropagation();
            void handleVerifySignedOffer(student);
          }}
          className="p-1.5 rounded text-success hover:bg-success-light transition-all border-0 bg-transparent cursor-pointer disabled:opacity-50"
          title="Verify Signed Offer Letter"
        >
          <CheckCircle size={15} />
        </button>
        <button
          type="button"
          disabled={isBusy}
          onClick={(e) => {
            e.stopPropagation();
            handleOpenRejectModal(student);
          }}
          className="p-1.5 rounded text-danger hover:bg-danger-light transition-all border-0 bg-transparent cursor-pointer disabled:opacity-50"
          title="Reject Signed Offer Letter"
        >
          <XCircle size={15} />
        </button>
      </>
    );
  };

  const renderStatusBadge = (student: Student) => {
    const cat = getStudentStatusCategory(student);
    if (cat === "Active") {
      return (
        <span
          className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-success-light text-success"
          style={{ fontFamily: "Sora, sans-serif" }}
        >
          Active
        </span>
      );
    }
    if (cat === "Completed") {
      return (
        <span
          className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-primary-light text-primary"
          style={{ fontFamily: "Sora, sans-serif" }}
        >
          Completed
        </span>
      );
    }
    return (
      <span
        className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-warning-light text-warning"
        style={{ fontFamily: "Sora, sans-serif" }}
      >
        Pending
      </span>
    );
  };

  const handleDelete = async (id: string) => {
    try {
      await api.deleteStudent(id);
      dispatch({ type: "DELETE_STUDENT", payload: id });
      setDeleteConfirm(null);
      setAlertModal({ isOpen: true, message: "Student deleted successfully", type: "success" });
    } catch (error) {
      console.error("Failed to delete student:", error);
      setAlertModal({
        isOpen: true,
        message: error instanceof Error ? error.message : "Failed to delete student",
        type: "error",
      });
    }
  };

  const handleVerifySignedOffer = async (student: Student) => {
    if (!student.internshipId) return;
    setVerifyingStudentId(student.id);
    try {
      await api.verifySignedOffer(student.internshipId, "VERIFY");
      dispatch({
        type: "UPDATE_STUDENT",
        payload: {
          ...student,
          signedOfferStatus: "VERIFIED",
          signedOfferRejectionReason: null,
          internshipState: "assigned",
          status: "Assigned",
        },
      });
      setAlertModal({
        isOpen: true,
        message: `Signed offer letter verified for ${student.fullName}. Status is now Active.`,
        type: "success",
      });
    } catch (err) {
      setAlertModal({
        isOpen: true,
        message: err instanceof Error ? err.message : "Failed to verify signed offer letter",
        type: "error",
      });
    } finally {
      setVerifyingStudentId(null);
    }
  };

  const handleOpenRejectModal = (student: Student) => {
    setRejectTarget(student);
    setRejectReason(student.signedOfferRejectionReason || "");
    setRejectError("");
  };

  const handleRejectSignedOffer = async () => {
    if (!rejectTarget || !rejectTarget.internshipId) return;
    if (!rejectReason.trim()) {
      setRejectError("Please select or enter a rejection reason.");
      return;
    }
    const reason = rejectReason.trim();
    setVerifyingStudentId(rejectTarget.id);
    setRejectError("");
    try {
      await api.verifySignedOffer(rejectTarget.internshipId, "REJECT", reason);
      dispatch({
        type: "UPDATE_STUDENT",
        payload: {
          ...rejectTarget,
          signedOfferStatus: "REJECTED",
          signedOfferRejectionReason: reason,
          internshipState: "pending",
          status: "Pending",
        },
      });
      setRejectTarget(null);
      setRejectReason("");
      setAlertModal({
        isOpen: true,
        message: `Signed offer letter rejected for ${rejectTarget.fullName}. Status is Pending until re-upload.`,
        type: "info",
      });
    } catch (err) {
      setRejectError(err instanceof Error ? err.message : "Failed to reject signed offer letter");
    } finally {
      setVerifyingStudentId(null);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.name.endsWith('.csv')) {
        setUploadError("Please select a CSV file");
        return;
      }
      setSelectedFile(file);
      setUploadError("");
    }
  };

  const handleBulkUpload = async () => {
    if (!selectedFile) {
      setUploadError("Please select a file");
      return;
    }

    setUploading(true);
    setUploadError("");
    setUploadSuccess("");
    setUploadWarnings([]);

    try {
      const result = await api.bulkUploadCSV(selectedFile);
      setUploadSuccess(`Successfully uploaded ${result.count} students`);
      
      if (result.warnings && result.warnings.length > 0) {
        setUploadWarnings(result.warnings);
      }
      
      setSelectedFile(null);
      await loadStudents();
      
      setTimeout(() => {
        if (!result.warnings || result.warnings.length === 0) {
          setShowBulkUpload(false);
          setUploadSuccess("");
        }
      }, 3000);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Failed to upload students");
    } finally {
      setUploading(false);
    }
  };

  const handleCompleteInternship = async (internshipId: string) => {
    const student = students.find((s) => s.internshipId === internshipId);
    if (student && student.endDate) {
      const endDate = new Date(student.endDate);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      endDate.setHours(0, 0, 0, 0);
      if (today < endDate) {
        setAlertModal({
          isOpen: true,
          message: `Cannot mark as completed yet. The internship period ends on ${endDate.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}. You can only mark it as completed on or after the end date.`,
          type: "warning",
        });
        return;
      }
    }

    setConfirmModal({
      isOpen: true,
      title: "Complete Internship",
      message: "Are you sure you want to mark this internship as completed?",
      type: "warning",
      onConfirm: async () => {
        try {
          await api.completeInternship(internshipId);
          await loadStudents();
          setAlertModal({ isOpen: true, message: "Internship marked as completed successfully!", type: "success" });
        } catch (err) {
          setAlertModal({
            isOpen: true,
            message: err instanceof Error ? err.message : "Failed to complete internship",
            type: "error",
          });
        }
      },
    });
  };

  const handleOpenUploadModal = (internshipId: string, studentName: string) => {
    setSelectedInternship({ id: internshipId, name: studentName });
    setUploadModalOpen(true);
  };

  const handleCloseUploadModal = () => {
    setUploadModalOpen(false);
    setSelectedInternship(null);
  };

  const handleUploadSuccess = async () => {
    await loadStudents();
  };

  const handleRegenerateOfferLetter = async (student: Student) => {
    setConfirmModal({
      isOpen: true,
      title: "Regenerate Offer Letter",
      message: "Regenerate offer letter? This will replace any existing offer letter.",
      onConfirm: async () => {
        setRegeneratingOffer(student.id);
        try {
          const offerLetterUrl = await generateOfferLetterFromTemplate(
            student,
            defaultOfferLetterContent,
            { open: false }
          );
          const offerLetterFile = await fetch(offerLetterUrl).then((res) => res.blob());
          const offerResponse = await api.generateOfferLetter(student.internshipId!, offerLetterFile);
          URL.revokeObjectURL(offerLetterUrl);
          
          const link = document.createElement("a");
          link.href = offerResponse.offer_letter_url;
          link.download = `offer-letter-${student.internshipId}.pdf`;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          
          await loadStudents();
          setAlertModal({ isOpen: true, message: "Offer letter generated and downloaded successfully!", type: "success" });
        } catch (err) {
          setAlertModal({
            isOpen: true,
            message: err instanceof Error ? err.message : "Failed to generate offer letter.",
            type: "error",
          });
        } finally {
          setRegeneratingOffer(null);
        }
      },
    });
  };

  const handleResetPassword = async (studentId: string, studentName: string) => {
    setConfirmModal({
      isOpen: true,
      title: "Reset Password",
      message: `Reset password for ${studentName}? They will be able to login with their registration number.`,
      onConfirm: async () => {
        try {
          const result = await api.resetStudentPassword(studentId);
          setAlertModal({ isOpen: true, message: result.message, type: "success" });
        } catch (err) {
          setAlertModal({
            isOpen: true,
            message: err instanceof Error ? err.message : "Failed to reset password",
            type: "error",
          });
        }
      },
    });
  };

  const handleDownloadSample = () => {
    const sampleCSV = "regno,name,idno\nSEC24CS030,John Doe,72782024TUCSC030\nSIT24AI015,Jane Smith,72782024TUAI015\nSEC24IT042,Raj Kumar,72782024TUCIT042\n";
    const blob = new Blob([sampleCSV], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "sample_students.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (role === "MENTOR") {
    return <MentorStudentPortal students={students} />;
  }

  return (
    <div className="relative">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 animate-fade-in">
        <div>
          <h1
            className="text-xl lg:text-2xl font-bold text-text-primary"
            style={{ fontFamily: "Sora, sans-serif" }}
          >
            Students
          </h1>
          <p className="text-text-secondary text-[13px] mt-0.5">
            Manage all intern records and details
          </p>
        </div>
        {role === "ADMIN" && (
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/students/add"
              className="btn-secondary flex items-center gap-2 no-underline"
            >
              <Plus size={16} /> Add Student
            </Link>
            <button
              onClick={() => setShowBulkUpload(true)}
              className="btn-primary flex items-center gap-2"
            >
              <Upload size={16} /> Bulk Upload
            </button>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="card p-3 lg:p-4 mb-4 animate-fade-in stagger-1" style={{ opacity: 0 }}>
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1 flex items-center">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
            />
            <input
              type="text"
              placeholder="Search name, email, regno, or project..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                updateCurrentPage(1);
              }}
              className="input-field !pl-10 text-[13px]"
            />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
            {["All", "Active", "Pending", "Completed"].map((s) => (
              <button
                key={s}
                onClick={() => {
                  setStatusFilter(s);
                  updateCurrentPage(1);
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

      {/* Content */}
      <div className="card animate-fade-in stagger-2" style={{ opacity: 0 }}>
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 lg:py-16 text-text-muted">
            <Users size={36} strokeWidth={1.2} className="mb-3 opacity-40" />
            <p className="text-[14px] font-medium" style={{ fontFamily: "Sora, sans-serif" }}>
              No students found
            </p>
            <p className="text-[12px] mt-1">
              {search || statusFilter !== "All"
                ? "Try adjusting your filters"
                : "Add your first student to get started"}
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Card View */}
            <div className="lg:hidden p-3 space-y-2.5">
              {paginatedStudents.map((s, index) => {
                return (
                  <div
                    key={s.id}
                    className="p-3.5 rounded-lg border border-border-light hover:border-primary/20 transition-all bg-surface"
                  >
                    <Link
                      href={safePage > 1 ? `/students/${s.id}?page=${safePage}` : `/students/${s.id}`}
                      onClick={() => sessionStorage.setItem("students_current_page", String(safePage))}
                      className="flex items-center gap-3 no-underline mb-2.5"
                    >
                      <span className="text-[11px] font-bold text-text-muted w-6 text-center flex-shrink-0">
                        {pageOffset + index + 1}
                      </span>
                      <div className="w-10 h-10 rounded-full bg-primary-light flex items-center justify-center flex-shrink-0">
                        <span className="text-[12px] font-bold text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
                          {s.fullName.split(" ").map((n) => n[0]).join("").slice(0, 2)}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-semibold text-text-primary truncate">{s.fullName}</p>
                        <p className="text-[11px] text-text-muted truncate">{s.enrollmentId || s.regno} · {s.year || "III Year"} · {s.department || "—"}</p>
                      </div>
                      <ChevronRight size={16} className="text-text-muted" />
                    </Link>

                    <div className="space-y-1.5 pt-2.5 border-t border-border-light text-[11px]">
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-text-muted font-medium">Status:</span>
                        {renderStatusBadge(s)}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center justify-end gap-1.5 mt-3 pt-2 border-t border-border-light">
                      {renderSignedOfferActions(s)}

                      {/* Edit */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          sessionStorage.setItem("students_current_page", String(safePage));
                          router.push(safePage > 1 ? `/students/${s.id}?page=${safePage}` : `/students/${s.id}`);
                        }}
                        className="p-1.5 rounded text-text-muted hover:text-primary hover:bg-primary-light transition-all border-0 bg-transparent cursor-pointer"
                        title="Edit Student"
                      >
                        <Edit3 size={15} />
                      </button>

                      {/* Reset Password */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleResetPassword(s.id, s.fullName);
                        }}
                        className="p-1.5 rounded text-text-muted hover:text-warning hover:bg-warning/10 transition-all border-0 bg-transparent cursor-pointer"
                        title="Reset Student Password"
                      >
                        <KeyRound size={15} />
                      </button>

                      {/* Delete */}
                      {role === "ADMIN" && (
                        deleteConfirm === s.id ? (
                          <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDelete(s.id);
                              }}
                              className="text-[10px] font-bold text-white bg-danger px-2 py-1 rounded border-0 cursor-pointer"
                              style={{ fontFamily: "Sora, sans-serif" }}
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeleteConfirm(null);
                              }}
                              className="text-[10px] font-bold text-text-secondary bg-border-light px-2 py-1 rounded border-0 cursor-pointer"
                              style={{ fontFamily: "Sora, sans-serif" }}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteConfirm(s.id);
                            }}
                            className="p-1.5 rounded text-text-muted hover:text-danger hover:bg-danger-light transition-all border-0 bg-transparent cursor-pointer"
                            title="Delete Student"
                          >
                            <Trash2 size={15} />
                          </button>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border">
                    {[
                      { label: "S.No", className: "w-16 text-left" },
                      { label: "Student", className: "w-[34%] text-left" },
                      { label: "Department", className: "w-[30%] text-left" },
                      { label: "Status", className: "w-[14%] text-center" },
                      { label: "Actions", className: "w-[16%] text-right" },
                    ].map((h) => (
                      <th
                        key={h.label}
                        className={`text-[10px] font-bold text-text-muted uppercase tracking-wider px-4 py-3 ${h.className}`}
                        style={{ fontFamily: "Sora, sans-serif" }}
                      >
                        {h.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {paginatedStudents.map((s, index) => {
                    return (
                      <tr
                        key={s.id}
                        onClick={() => {
                          sessionStorage.setItem("students_current_page", String(safePage));
                          router.push(safePage > 1 ? `/students/${s.id}?page=${safePage}` : `/students/${s.id}`);
                        }}
                        className="table-row border-b border-border-light last:border-0 cursor-pointer hover:bg-primary-light/10 transition-colors"
                      >
                        <td className="px-4 py-3 text-[12px] text-text-muted font-medium w-16">
                          {pageOffset + index + 1}
                        </td>
                        <td className="px-4 py-3">
                          <Link
                            href={safePage > 1 ? `/students/${s.id}?page=${safePage}` : `/students/${s.id}`}
                            onClick={() => sessionStorage.setItem("students_current_page", String(safePage))}
                            className="flex items-center gap-2.5 no-underline group"
                          >
                            <div className="w-8 h-8 rounded-full bg-primary-light flex items-center justify-center flex-shrink-0">
                              <span className="text-[11px] font-bold text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
                                {s.fullName.split(" ").map((n) => n[0]).join("").slice(0, 2)}
                              </span>
                            </div>
                            <div>
                              <p className="text-[12px] font-medium text-text-primary group-hover:text-primary transition-colors">{s.fullName}</p>
                              <p className="text-[10px] text-text-muted">{s.enrollmentId || s.regno} · {s.year || "III Year"}</p>
                            </div>
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-[12px] text-text-secondary">
                          <span className="inline-block px-2 py-1 rounded-md bg-primary-light/30 text-primary font-semibold text-[11px]">
                            {s.department || "—"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          {renderStatusBadge(s)}
                        </td>
                        <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1">
                            {renderSignedOfferActions(s)}

                            {/* Edit */}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                sessionStorage.setItem("students_current_page", String(safePage));
                                router.push(safePage > 1 ? `/students/${s.id}?page=${safePage}` : `/students/${s.id}`);
                              }}
                              className="p-1.5 rounded text-text-muted hover:text-primary hover:bg-primary-light transition-all border-0 bg-transparent cursor-pointer"
                              title="Edit Student"
                            >
                              <Edit3 size={15} />
                            </button>

                            {/* Reset Password */}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleResetPassword(s.id, s.fullName);
                              }}
                              className="p-1.5 rounded text-text-muted hover:text-warning hover:bg-warning/10 transition-all border-0 bg-transparent cursor-pointer"
                              title="Reset Student Password"
                            >
                              <KeyRound size={15} />
                            </button>

                            {/* Delete */}
                            {role === "ADMIN" && (
                              deleteConfirm === s.id ? (
                                <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDelete(s.id);
                                    }}
                                    className="text-[10px] font-bold text-white bg-danger px-2 py-1 rounded border-0 cursor-pointer"
                                    style={{ fontFamily: "Sora, sans-serif" }}
                                  >
                                    Delete
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setDeleteConfirm(null);
                                    }}
                                    className="text-[10px] font-bold text-text-secondary bg-border-light px-2 py-1 rounded border-0 cursor-pointer"
                                    style={{ fontFamily: "Sora, sans-serif" }}
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setDeleteConfirm(s.id);
                                  }}
                                  className="p-1.5 rounded text-text-muted hover:text-danger hover:bg-danger-light transition-all border-0 bg-transparent cursor-pointer"
                                  title="Delete Student"
                                >
                                  <Trash2 size={15} />
                                </button>
                              )
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
        <PaginationControls
          currentPage={safePage}
          totalItems={filtered.length}
          pageSize={STUDENTS_PAGE_SIZE}
          onPageChange={updateCurrentPage}
          itemLabel="students"
        />
      </div>

      {/* Bulk Upload Modal */}
      {showBulkUpload && mounted && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in"
          style={{ backgroundColor: "rgba(0, 0, 0, 0.5)" }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !uploading) {
              setShowBulkUpload(false);
              setSelectedFile(null);
              setUploadError("");
              setUploadSuccess("");
              setUploadWarnings([]);
              const input = document.getElementById('csv-file-upload') as HTMLInputElement;
              if (input) input.value = '';
            }
          }}
        >
          <div
            className="bg-surface border border-border rounded-2xl shadow-2xl w-full max-w-2xl animate-scale-in max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between p-5 border-b border-border sticky top-0 bg-surface/95 backdrop-blur-md z-10">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary-light flex items-center justify-center text-primary">
                  <Upload size={20} />
                </div>
                <div>
                  <h2
                    className="text-[17px] font-bold text-text-primary"
                    style={{ fontFamily: "Sora, sans-serif" }}
                  >
                    Bulk Upload Students
                  </h2>
                  <p className="text-[12px] text-text-muted mt-0.5">
                    Import multiple student records from a CSV file
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setShowBulkUpload(false);
                  setSelectedFile(null);
                  setUploadError("");
                  setUploadSuccess("");
                  setUploadWarnings([]);
                  const input = document.getElementById('csv-file-upload') as HTMLInputElement;
                  if (input) input.value = '';
                }}
                className="p-2 rounded-xl hover:bg-border-light transition-all border-0 bg-transparent cursor-pointer text-text-muted hover:text-text-primary"
                disabled={uploading}
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {/* Alert Messages */}
              {uploadError && (
                <div className="p-4 bg-danger-light/50 border border-danger/20 rounded-xl text-danger text-[13px] font-medium flex items-center gap-3 animate-fade-in">
                  <X size={18} className="flex-shrink-0" />
                  <span>{uploadError}</span>
                </div>
              )}

              {uploadSuccess && (
                <div className="p-4 bg-success-light/50 border border-success/20 rounded-xl text-success text-[13px] font-medium flex items-center gap-3 animate-fade-in">
                  <CheckCircle size={18} className="flex-shrink-0" />
                  <span>{uploadSuccess}</span>
                </div>
              )}

              {uploadWarnings.length > 0 && (
                <div className="p-4 bg-warning-light/40 border border-warning/30 rounded-xl animate-fade-in">
                  <h4 className="text-[13px] font-bold text-warning mb-2 flex items-center gap-2" style={{ fontFamily: "Sora, sans-serif" }}>
                    <span>⚠️</span> Upload Warnings ({uploadWarnings.length})
                  </h4>
                  <div className="max-h-36 overflow-y-auto space-y-1 pr-2">
                    {uploadWarnings.map((warning, idx) => (
                      <p key={idx} className="text-[11px] text-text-secondary leading-relaxed">
                        • {warning}
                      </p>
                    ))}
                  </div>
                </div>
              )}

              {/* Template Instructions Card */}
              <div className="p-4 rounded-xl bg-primary-light/20 border border-primary/20 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <FileText size={18} className="text-primary mt-0.5 flex-shrink-0" />
                    <div>
                      <h4
                        className="text-[13px] font-bold text-text-primary"
                        style={{ fontFamily: "Sora, sans-serif" }}
                      >
                        CSV Format Specification
                      </h4>
                      <p className="text-[11px] text-text-secondary mt-0.5">
                        Ensure your CSV file contains these mandatory header columns:
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={handleDownloadSample}
                    className="btn-secondary py-1.5 px-3 text-[11px] font-semibold flex-shrink-0 inline-flex items-center gap-1.5 hover:bg-primary-light hover:text-primary transition-colors"
                    type="button"
                  >
                    <Download size={13} /> Sample CSV
                  </button>
                </div>

                <div className="bg-background/80 p-3 rounded-lg border border-border-light font-mono text-[11px] text-primary font-semibold overflow-x-auto">
                  name, idno, email, phone, department, organization
                </div>
                <p className="text-[11px] text-text-muted">
                  <span className="font-semibold text-text-secondary">Tip:</span> Student ID (idno) is required and will be stored as default password hash for login.
                </p>
              </div>

              {/* Drag and Drop Zone */}
              <div>
                <label className="text-[12px] font-bold text-text-muted uppercase tracking-wider mb-2 block" style={{ fontFamily: "Sora, sans-serif" }}>
                  Upload CSV File *
                </label>
                
                <input
                  type="file"
                  accept=".csv"
                  onChange={handleFileChange}
                  className="hidden"
                  id="csv-file-upload"
                  disabled={uploading}
                />
                
                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className={`
                    relative p-8 rounded-2xl border-2 border-dashed transition-all text-center flex flex-col items-center justify-center gap-3 cursor-pointer
                    ${
                      isDragging
                        ? "border-primary bg-primary-light/30 scale-[1.01] shadow-lg"
                        : selectedFile
                        ? "border-success/40 bg-success-light/10"
                        : "border-border-light hover:border-primary/50 hover:bg-primary-light/10 bg-background/50"
                    }
                  `}
                  onClick={() => {
                    const input = document.getElementById('csv-file-upload') as HTMLInputElement;
                    if (input) input.click();
                  }}
                >
                  {selectedFile ? (
                    <div className="flex items-center gap-4 text-left w-full max-w-md p-4 bg-surface rounded-xl border border-border-light shadow-sm">
                      <div className="w-12 h-12 rounded-xl bg-primary-light flex items-center justify-center text-primary flex-shrink-0">
                        <FileText size={24} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-bold text-text-primary truncate">{selectedFile.name}</p>
                        <p className="text-[11px] text-text-muted mt-0.5">
                          {(selectedFile.size / 1024).toFixed(1)} KB · CSV File
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedFile(null);
                          const input = document.getElementById('csv-file-upload') as HTMLInputElement;
                          if (input) input.value = '';
                        }}
                        className="p-1.5 rounded-lg hover:bg-danger-light hover:text-danger text-text-muted border-0 bg-transparent cursor-pointer transition-colors"
                        disabled={uploading}
                      >
                        <X size={16} />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="w-14 h-14 rounded-2xl bg-primary-light/60 flex items-center justify-center text-primary transition-transform group-hover:scale-110">
                        <Upload size={26} />
                      </div>
                      <div>
                        <p className="text-[14px] font-bold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
                          Drop your CSV file here, or <span className="text-primary hover:underline">browse</span>
                        </p>
                        <p className="text-[11px] text-text-muted mt-1">
                          Supports standard .csv format files up to 10MB
                        </p>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex items-center gap-3 pt-3 border-t border-border-light">
                <button
                  onClick={() => {
                    setShowBulkUpload(false);
                    setSelectedFile(null);
                    setUploadError("");
                    setUploadSuccess("");
                    setUploadWarnings([]);
                    const input = document.getElementById('csv-file-upload') as HTMLInputElement;
                    if (input) input.value = '';
                  }}
                  className="btn-secondary flex-1 py-2.5"
                  disabled={uploading}
                >
                  Cancel
                </button>
                <button
                  onClick={handleBulkUpload}
                  className="btn-primary flex-1 py-2.5 shadow-md hover:shadow-lg transition-shadow"
                  disabled={uploading || !selectedFile}
                >
                  {uploading ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      Saving Students...
                    </>
                  ) : (
                    <>
                      <Upload size={16} />
                      Save Students
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Upload Signed Offer Modal */}
      {selectedInternship && (
        <UploadSignedOfferModal
          isOpen={uploadModalOpen}
          onClose={handleCloseUploadModal}
          internshipId={selectedInternship.id}
          studentName={selectedInternship.name}
          onSuccess={handleUploadSuccess}
        />
      )}

      {/* Reject Signed Offer Modal */}
      {rejectTarget && mounted && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in"
          style={{ backgroundColor: "rgba(0, 0, 0, 0.5)" }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !verifyingStudentId) setRejectTarget(null);
          }}
        >
          <div
            className="bg-surface rounded-xl shadow-2xl w-full max-w-md border border-border overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-4 border-b border-border">
              <div>
                <h3 className="text-[15px] font-bold text-text-primary m-0" style={{ fontFamily: "Sora, sans-serif" }}>
                  Reject Signed Offer Letter
                </h3>
                <p className="text-[11px] text-text-muted mt-0.5 m-0">
                  {rejectTarget.fullName} ({rejectTarget.enrollmentId || rejectTarget.regno})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                disabled={Boolean(verifyingStudentId)}
                className="p-1.5 rounded-lg hover:bg-border-light text-text-muted border-0 bg-transparent cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <p className="text-[12px] text-text-secondary m-0">
                Select or enter the rejection reason. Status will remain Pending until the student re-uploads their signed offer letter.
              </p>
              <div className="flex flex-wrap gap-1.5">
                {[
                  "Signature missing",
                  "Unclear photo",
                  "Invalid letter",
                  "Mismatch details",
                  "Incomplete document",
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setRejectReason(preset);
                      if (rejectError) setRejectError("");
                    }}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                      rejectReason.trim() === preset
                        ? "bg-danger text-white border-danger"
                        : "bg-background text-text-secondary border-border hover:border-danger/40 hover:text-danger"
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => {
                  setRejectReason(e.target.value);
                  if (rejectError) setRejectError("");
                }}
                placeholder="Or enter a custom rejection reason..."
                className="input-field w-full text-[12px]"
              />
              {rejectError && (
                <div className="p-2.5 rounded-lg bg-danger-light text-danger text-[11px] font-medium">
                  {rejectError}
                </div>
              )}
            </div>
            <div className="p-4 border-t border-border flex gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                disabled={Boolean(verifyingStudentId)}
                className="btn-secondary flex-1 text-[12px]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleRejectSignedOffer()}
                disabled={Boolean(verifyingStudentId)}
                className="flex-1 py-2 px-3 rounded-lg text-[12px] font-semibold bg-danger text-white hover:opacity-90 disabled:opacity-50 border-0 cursor-pointer"
              >
                {verifyingStudentId ? "Rejecting..." : "Reject Offer"}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Alert Modal */}
      <AlertModal
        isOpen={alertModal.isOpen}
        onClose={() => setAlertModal({ ...alertModal, isOpen: false })}
        message={alertModal.message}
        type={alertModal.type}
        title={alertModal.title}
      />

      {/* Confirm Modal */}
      <ConfirmModal
        isOpen={confirmModal.isOpen}
        onClose={() => setConfirmModal({ ...confirmModal, isOpen: false })}
        onConfirm={confirmModal.onConfirm}
        message={confirmModal.message}
        title={confirmModal.title}
        confirmText={confirmModal.confirmText}
        type={confirmModal.type}
      />
    </div>
  );
}
