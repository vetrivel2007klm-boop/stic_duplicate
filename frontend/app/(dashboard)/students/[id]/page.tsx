"use client";

import { useState, useEffect, use, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useApp, useLiveSync } from "@/lib/store";
import { api } from "@/lib/api";

//import "react-circular-progressbar/dist/styles.css";

import { InternshipRecord, AttendanceLog, Project } from "@/lib/types";
import { calculateInternshipDays, formatDepartmentShort, toRomanYear } from "@/lib/studentDisplay";
import {
  findStudentDuplicateError,
  sanitizePhoneInput,
  validateName,
  validatePhone,
  validateRegNo,
  validateStudentIdForCollege,
  validateUniversityRollNo,
} from "@/lib/validation";
import {
  ArrowLeft,
  Mail,
  GraduationCap,
  Calendar,
  Clock,
  FileText,
  X,
  ClipboardCheck,
  Award,
  Building2,
  Trash2,
  Briefcase,
  CheckCircle,
  DollarSign,
  ExternalLink,
  AlertCircle,
  Edit3,
  Phone,
  Save,
  Pencil,
  KeyRound,
} from "lucide-react";
import ConfirmModal from "@/components/ConfirmModal";
import type { Student } from "@/lib/types";



export default function StudentProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const { state, dispatch, loadStudents } = useApp();

  const student = state.students.find((s) => s.id === id);

  const [form, setForm] = useState({
    fullName: student?.fullName || "",
    enrollmentId: student?.enrollmentId || student?.regno || "",
    universityRollNo: student?.universityRollNo || "",
    domain: student?.domain || "",
    year: toRomanYear(student?.year || "III Year"),
    phone: student?.phone || "",
    collegeid: "",
    deptid: "",
    internshipTypeId: "",
    status: student?.status || "Pending",
    startDate: student?.startDate || "",
    endDate: student?.endDate || "",
  });

  const [studentAttendance, setStudentAttendance] = useState<AttendanceLog[]>([]);
  const [role, setRole] = useState<string>("ADMIN");

  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [internships, setInternships] = useState<InternshipRecord[]>([]);
  const [loadingInternships, setLoadingInternships] = useState(true);
  const [organizations, setOrganizations] = useState<{ id: string; collegename: string }[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [extendModalOpen, setExtendModalOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  
  const [saving, setSaving] = useState(false);
  const [returnPage, setReturnPage] = useState<number>(1);
  const [extendInternshipId, setExtendInternshipId] = useState<string | number | null>(null);
  const [extendCurrentEndDate, setExtendCurrentEndDate] = useState("");
  const [extendDate, setExtendDate] = useState("");
  const [extendError, setExtendError] = useState("");
  const [extending, setExtending] = useState(false);
  const [deleteModal, setDeleteModal] = useState<{
    isOpen: boolean;
    onConfirm?: () => void;
  }>({ isOpen: false });
  const [showOfferLetterEditor, setShowOfferLetterEditor] = useState(false);
  

  
  

  const loadProfileData = useCallback(async () => {
    if (!id) return;
    await Promise.all([
      api.getInternshipsByStudent(id)
        .then(setInternships)
        .catch((err) => console.error("Failed to load internships:", err))
        .finally(() => setLoadingInternships(false)),
      api.getAttendanceByStudent(id)
        .then(setStudentAttendance)
        .catch((err) => console.error("Failed to load attendance:", err)),
    ]);
  }, [id]);

  useEffect(() => {
    api.getOrganizations()
      .then(setOrganizations)
      .catch((err) => console.error("Failed to load organizations:", err));
    api.getProjects()
      .then((data) => setProjects(data.filter((project) => project.project_status)))
      .catch((err) => console.error("Failed to load projects:", err));
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const rawPage = params.get("page") ?? sessionStorage.getItem("students_current_page");
    const parsedPage = rawPage ? Number.parseInt(rawPage, 10) : 1;
    if (Number.isFinite(parsedPage) && parsedPage > 1) {
      setReturnPage(parsedPage);
      sessionStorage.setItem("students_current_page", String(parsedPage));
    }
    if (params.get("edit") === "1") {
      setEditing(true);
    }
    const currentRole = localStorage.getItem("role") || "ADMIN";
    setRole(currentRole);
    setLoadingInternships(true);
    void loadProfileData();
  }, [loadProfileData]);

  useLiveSync(loadProfileData, !editing && !extendModalOpen);

  useEffect(() => {
    if (!student || editing) return;

    setForm((prev) => ({
      ...prev,
      fullName: student.fullName || "",
      enrollmentId: student.enrollmentId || student.regno || "",
      universityRollNo: student.universityRollNo || "",
      domain: student.domain || "",
      year: toRomanYear(student.year || "III Year"),
      phone: student.phone || "",
      collegeid: student.collegeId || "",
      deptid: student.deptId || "",
      internshipTypeId: student.projectId ? String(student.projectId) : "",
      status: student.status || "Pending",
      startDate: student.startDate || "",
      endDate: student.endDate || "",
    }));
  }, [student]);

  // Attendance is based only on records that have actually been submitted.
  // A missing record is not evidence that a student was absent.
  const fullAttendance = useMemo(() => {
    return [...studentAttendance].sort((a, b) => b.date.localeCompare(a.date));
  }, [studentAttendance]);

  const nextDayAfterEndDate = useMemo(() => {
    if (!extendCurrentEndDate) return "";
    const parsed = new Date(`${extendCurrentEndDate}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime())) return "";
    parsed.setUTCDate(parsed.getUTCDate() + 1);
    return parsed.toISOString().split("T")[0];
  }, [extendCurrentEndDate]);

  const backToStudentsHref = returnPage > 1 ? `/students?page=${returnPage}` : "/students";
  const selfProfileHref = returnPage > 1 ? `/students/${id}?page=${returnPage}` : `/students/${id}`;
  const presentDays = fullAttendance.reduce((sum, a) => sum + (a.isPresent ? (a.isHalfDay ? 0.5 : 1) : 0), 0);
  const totalDays = fullAttendance.length;
  const attendanceRate = totalDays > 0 ? Math.round((presentDays / totalDays) * 100) : 0;

  if (!student) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-text-muted">
        <p className="text-[14px] font-medium" style={{ fontFamily: "Sora, sans-serif" }}>
          Student not found
        </p>
        <Link href={backToStudentsHref} className="btn-primary mt-4 no-underline">
          Back to Students
        </Link>
      </div>
    );
  }




  const handleSave = async () => {
    const nameCheck = validateName(form.fullName, "Full Name");
    if (!nameCheck.valid) {
      setError(nameCheck.error);
      return;
    }
    const regCheck = validateRegNo(form.enrollmentId, "Student ID");
    if (!regCheck.valid) {
      setError(regCheck.error);
      return;
    }
    const selectedCollege = organizations.find((org) => org.id.toString() === form.collegeid);
    const collegeIdCheck = validateStudentIdForCollege(
      regCheck.value,
      selectedCollege?.collegename || student.college
    );
    if (!collegeIdCheck.valid) {
      setError(collegeIdCheck.error);
      return;
    }
    const rollCheck = validateUniversityRollNo(form.universityRollNo, { required: false });
    if (!rollCheck.valid) {
      setError(rollCheck.error);
      return;
    }
    const phoneCheck = validatePhone(form.phone, { required: false });
    if (!phoneCheck.valid) {
      setError(phoneCheck.error);
      return;
    }

    const dupError = findStudentDuplicateError(
      state.students,
      {
        regNo: regCheck.value,
        universityRollNo: rollCheck.value,
        email: student.email,
        phone: phoneCheck.value,
      },
      id
    );
    if (dupError) {
      setError(dupError);
      return;
    }

    setSaving(true);
    setError("");
    try {
      const updatedStudent = await api.updateStudentWithInternship(id, {
        name: nameCheck.value,
        regno: regCheck.value,
        idno: regCheck.value,
        university_roll_no: rollCheck.value || undefined,
        domain: form.domain.trim() || undefined,
        year: toRomanYear(form.year),
        email: student.email,
        phone: phoneCheck.value ?? "",
        deptid: form.deptid || undefined,
        collegename: form.collegeid || undefined,
        intern_name: student.internship ?? undefined,
        project_id: form.internshipTypeId || undefined,
        stipend: false,
        internship_status: form.status !== "NIL",
        start_date: form.startDate,
        end_date: form.endDate,
      });

      dispatch({ type: "UPDATE_STUDENT", payload: updatedStudent });
      setEditing(false);
      setNotice("Student details saved successfully.");
      router.replace(selfProfileHref);
      void api.getInternshipsByStudent(id).then(setInternships).catch(() => {});
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update student");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await api.deleteStudent(id);
      dispatch({ type: "DELETE_STUDENT", payload: id });
      router.push(backToStudentsHref);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete student");
      setDeleting(false);
    }
  };
  

  const confirmDelete = () => {
    setDeleteModal({
      isOpen: true,
      onConfirm: handleDelete,
    });
  };

  const handleResetPassword = async () => {
    if (!student) return;
    setError("");
    setNotice("");
    try {
      const res = await api.resetStudentPassword(student.id);
      setNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reset password");
    }
  };
  
  const handleExtendInternship = async () => {
    if (!extendInternshipId || !extendDate) return;

    if (extendCurrentEndDate && extendDate <= extendCurrentEndDate) {
      setExtendError(
        `Cannot extend internship date. Please select a date after ${extendCurrentEndDate}.`
      );
      return;
    }

    setExtending(true);
    setExtendError("");
    setError("");
    try {
      const updated = await api.extendInternship(extendInternshipId, extendDate);
      setInternships((prev) => prev.map((row) => (String(row.id) === String(updated.id) ? updated : row)));
      setExtendModalOpen(false);
      setExtendInternshipId(null);
      setExtendCurrentEndDate("");
      setExtendDate("");
      setExtendError("");
      setNotice("Internship end date extended successfully.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to extend internship";
      setExtendError(msg);
      setError(msg);
    } finally {
      setExtending(false);
    }
  };

  const initials = student.fullName.split(" ").map((n) => n[0]).join("").slice(0, 2);
  
  return (
    <div className="max-w-[800px] mx-auto">
      {error && (
        <div className="mb-4 p-3 bg-danger-light rounded-lg text-danger text-[13px] font-medium animate-fade-in">
          {error}
        </div>
      )}
      {notice && (
        <div className="mb-4 p-3 bg-success-light rounded-lg text-success text-[13px] font-medium animate-fade-in">
          {notice}
        </div>
      )}
        



      {/* Header */}
      <div className="flex items-center gap-3 mb-5 animate-fade-in">
        <Link
          href={backToStudentsHref}
          className="p-2 rounded-lg border border-border hover:bg-surface transition-all no-underline text-text-secondary"
        >
          <ArrowLeft size={16} />
        </Link>
        <div className="flex-1">
          <h1
            className="text-xl font-bold text-text-primary"
            style={{ fontFamily: "Sora, sans-serif" }}
          >
            Student Profile
          </h1>
        </div>
        {role === "ADMIN" && (
          !editing ? (
            <div className="flex flex-wrap gap-2">
              <button onClick={() => setEditing(true)} className="btn-secondary py-2 px-3 text-[12px]">
                <Edit3 size={14} /> Edit
              </button>
              <button
                onClick={() => router.push(`/students/letter-editor/${student.id}`)}
                className="btn-secondary py-2 px-3 text-[12px]"
              >
                <FileText size={14} /> Offer Letter
              </button>
              <button
                onClick={handleResetPassword}
                className="btn-secondary py-2 px-3 text-[12px] text-warning hover:bg-warning/10"
                title="Reset Student Password"
              >
                <KeyRound size={14} /> Reset
              </button>
              <button onClick={confirmDelete} disabled={deleting} className="btn-secondary py-2 px-3 text-[12px] text-danger hover:bg-danger-light">
                {deleting ? <div className="w-3 h-3 border-2 border-danger/30 border-t-danger rounded-full animate-spin" /> : <Trash2 size={14} />}
              </button>
            </div>
          ) : (
            <div className="flex gap-2">
              <button onClick={handleSave} disabled={saving} className="btn-primary py-2 px-3 text-[12px]">
                {saving ? <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Save size={14} />}
                {saving ? "Saving..." : "Save"}
              </button>
              <button onClick={() => { setEditing(false); setError(""); router.replace(selfProfileHref); }} className="btn-secondary py-2 px-3 text-[12px]">
                <X size={14} />
              </button>
            </div>
          )
        )}
      </div>
      
      



      {/* Profile Card */}
      <div className="card p-4 lg:p-5 mb-4 animate-fade-in stagger-1" style={{ opacity: 0 }}>
         

        <div className="flex flex-col sm:flex-row items-start gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-primary-light to-primary-50 flex items-center justify-center flex-shrink-0 border border-primary/10">
            <span
              className="text-lg font-bold text-primary"
              style={{ fontFamily: "Sora, sans-serif" }}
            >
              {initials}
            </span>
          </div>
          <div className="flex-1 w-full">
            {editing ? (
              <div className="mb-2">
                <label className="text-[11px] font-semibold text-text-muted block mb-1">Full Name</label>
                <input
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="input-field py-1.5 px-2.5 text-[14px] font-bold w-full max-w-md"
                  placeholder="Student Full Name"
                />
              </div>
            ) : (
              <h2
                className="text-lg lg:text-xl font-bold text-text-primary mb-1"
                style={{ fontFamily: "Sora, sans-serif" }}
              >
                {student.fullName}
              </h2>
            )}
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[12px]">
              <span className="flex items-center gap-1.5 text-text-secondary">
                <Mail size={12} className="text-text-muted" />
                {editing ? (
                  <span className="text-[12px] text-text-muted">
                    {form.enrollmentId ? `${form.enrollmentId.toLowerCase()}@sairamtap.edu.in` : student.email}
                  </span>
                ) : student.email}
              </span>
              <span className="flex items-center gap-1.5 text-text-secondary">
                <Phone size={12} className="text-text-muted" />
                {editing ? (
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: sanitizePhoneInput(e.target.value) })}
                    placeholder="10 digits"
                    className="input-field py-1 px-2 text-[12px] w-28"
                  />
                ) : student.phone}
              </span>
              <span className="flex items-center gap-1.5 text-text-secondary">
                <Briefcase size={12} className="text-text-muted" />
                {editing ? (
                  <select
                    value={form.internshipTypeId}
                    onChange={(e) => setForm({ ...form, internshipTypeId: e.target.value })}
                    className="input-field py-1 px-2 text-[12px] w-48"
                  >
                    <option value="">Select project</option>
                    {projects.map((project) => (
                      <option key={project.id} value={project.id}>
                        {project.project_name}
                      </option>
                    ))}
                  </select>
                ) : (
                  student.internship || "Not assigned"
                )}
              </span>
              <span className="flex items-center gap-1.5 text-text-secondary">
                <GraduationCap size={12} className="text-text-muted" />
                {editing ? (
                  <select
                    value={form.collegeid}
                    onChange={(e) => setForm({ ...form, collegeid: e.target.value })}
                    className="input-field py-1 px-2 text-[12px] w-44"
                  >
                    {organizations.map((org) => (
                      <option key={org.id} value={org.id.toString()}>
                        {org.collegename}
                      </option>
                    ))}
                  </select>
                ) : student.college}
              </span>
              {student.department && (
                <span className="flex items-center gap-1.5 text-text-secondary">
                  <Building2 size={12} className="text-text-muted" />
                  {formatDepartmentShort(student.department)}
                </span>
              )}
            </div>
            <div className="flex items-center gap-3 mt-3 flex-wrap">
              <span className={`badge badge-${student.status.toLowerCase()}`}>
                {student.status}
              </span>

              {editing ? (
                <>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-medium text-text-muted">Student ID:</span>
                    <input
                      maxLength={10}
                      value={form.enrollmentId}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          enrollmentId: e.target.value.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 10),
                        })
                      }
                      placeholder="SEC24CS040"
                      className="input-field py-1 px-2 text-[12px] w-36 font-mono uppercase"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-medium text-text-muted">University Reg No:</span>
                    <input
                      value={form.universityRollNo}
                      maxLength={16}
                      onChange={(e) =>
                        setForm({ ...form, universityRollNo: e.target.value.replace(/\D/g, "").slice(0, 16) })
                      }
                      placeholder="16 digits"
                      className="input-field py-1 px-2 text-[12px] w-40 font-mono"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-medium text-text-muted">Domain:</span>
                    <input
                      value={form.domain}
                      onChange={(e) => setForm({ ...form, domain: e.target.value })}
                      placeholder="e.g. Web Development"
                      className="input-field py-1 px-2 text-[12px] w-44"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-medium text-text-muted">Year:</span>
                    <select
                      value={form.year}
                      onChange={(e) => setForm({ ...form, year: e.target.value })}
                      className="input-field py-1 px-2 text-[12px] w-28"
                    >
                      <option value="I Year">I Year</option>
                      <option value="II Year">II Year</option>
                      <option value="III Year">III Year</option>
                      <option value="IV Year">IV Year</option>
                      <option value="PG">PG</option>
                    </select>
                  </div>
                </>
              ) : (
                <>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-primary-light text-primary border border-primary/20">
                    {toRomanYear(student.year || "III Year")}
                  </span>
                  <span className="text-[11px] text-text-muted">
                    Student ID: <strong className="text-text-primary">{student.regno || student.enrollmentId}</strong>
                  </span>
                  {student.universityRollNo && (
                    <span className="text-[11px] text-text-muted">
                      Univ Reg No: <strong className="text-text-primary font-mono">{student.universityRollNo}</strong>
                    </span>
                  )}
                  {student.domain && (
                    <span className="text-[11px] text-text-muted">
                      Domain: <strong className="text-text-primary">{student.domain}</strong>
                    </span>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Info Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
        <div className="card p-4 animate-fade-in stagger-2" style={{ opacity: 0 }}>
          <div className="flex items-center gap-2 mb-2">
            <Building2 size={14} className="text-primary" />
            <span className="text-[11px] font-bold text-text-muted uppercase tracking-wider" style={{ fontFamily: "Sora, sans-serif" }}>
              
              Project
            </span>
          </div>
          
            
  
          <p className="text-[13px] font-semibold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
            {student.status === "Studying"
              ? "Not Applicable"
              : student.status === "NIL"
              ? "Not Enrolled"
              : student.internship || "—"}
          </p>
          {student.status !== "Studying" && student.status !== "NIL" && (
            <p className="text-[11px] text-text-muted mt-0.5">
              Stipend: {student.stipend ? "Yes" : "No"}
            </p>
          )}
        </div>

        <div className="card p-4 animate-fade-in stagger-3" style={{ opacity: 0 }}>
          <div className="flex items-center gap-2 mb-2">
            <Calendar size={14} className="text-primary" />
            <span className="text-[11px] font-bold text-text-muted uppercase tracking-wider" style={{ fontFamily: "Sora, sans-serif" }}>
              Duration
            </span>
          </div>
          {student.startDate && student.endDate && 
           !isNaN(new Date(student.startDate).getTime()) && 
           !isNaN(new Date(student.endDate).getTime()) ? (
            <>
              <p className="text-[12px] text-text-secondary">
                {new Date(student.startDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                {" → "}
                {new Date(student.endDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
              </p>
              <p className="text-[10px] text-text-muted mt-1 flex items-center gap-1">
                <Clock size={9} />
                {calculateInternshipDays(student.startDate, student.endDate, student.durationDays)} days
              </p>
            </>
          ) : (
            <p className="text-[12px] text-text-muted">
              {student.status === "Studying" || student.status === "NIL"
                ? "Not Applicable"
                : "Not Set"}
            </p>
          )}
        </div>

        <div className="card p-4 animate-fade-in stagger-4" style={{ opacity: 0 }}>
          <div className="flex items-center gap-2 mb-2">
            <ClipboardCheck size={14} className="text-primary" />
            <span className="text-[11px] font-bold text-text-muted uppercase tracking-wider" style={{ fontFamily: "Sora, sans-serif" }}>
              Attendance
            </span>
          </div>
          <p className="text-xl font-bold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
            {attendanceRate}%
          </p>
          <p className="text-[10px] text-text-muted">
            {presentDays}/{totalDays} days
          </p>
          <Link
            href={`/attendance/${student.id}?from=student${returnPage > 1 ? `&page=${returnPage}` : ""}${editing ? "&edit=1" : ""}`}
            className="text-[11px] text-primary font-semibold mt-1 inline-block no-underline hover:underline"
            style={{ fontFamily: "Sora, sans-serif" }}
          >
            View History →
          </Link>
        </div>
      </div>

      {/* OD Letter Status (for studying students or pending with OD letter) */}
      {(student.status === "Studying" || (student.status === "Pending" && student.odLetterUrl)) && (
        <div className="card p-4 lg:p-5 mb-4 animate-fade-in stagger-5" style={{ opacity: 0 }}>
          <div className="flex items-center gap-2 mb-3">
            <FileText size={16} className="text-purple-600" />
            <h2
              className="text-[14px] font-semibold text-text-primary"
              style={{ fontFamily: "Sora, sans-serif" }}
            >
              OD Letter Status
            </h2>
          </div>

          {student.odLetterUrl ? (
            <div className="space-y-3">
              <div className="flex items-start gap-3 p-4 bg-green-50 border border-green-200 rounded-lg">
                <CheckCircle size={20} className="text-green-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-[13px] font-semibold text-green-900">OD Letter Uploaded</p>
                  <p className="text-[11px] text-green-700 mt-0.5">
                    {student.status === "Studying" ? "Approved by admin" : "Pending admin approval"}
                  </p>
                  <div className="mt-2">
                    <a
                      href={student.odLetterUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[12px] font-semibold text-green-700 hover:text-green-900 hover:underline"
                    >
                      <ExternalLink size={12} />
                      View OD Letter
                    </a>
                  </div>
                </div>
              </div>
              
              {student.status === "Pending" && (
                <p className="text-[11px] text-text-muted">
                  Waiting for admin approval to change status from Pending to Studying.
                </p>
              )}
            </div>
          ) : (
            <div className="flex items-start gap-3 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
              <AlertCircle size={20} className="text-yellow-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-[13px] font-semibold text-yellow-900">No OD Letter Uploaded</p>
                <p className="text-[11px] text-yellow-700 mt-0.5">
                  Student needs to log in to their portal and upload the OD letter.
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Enrollment History */}
      <div className="card p-4 lg:p-5 mb-4 animate-fade-in stagger-5" style={{ opacity: 0 }}>
        <div className="flex items-center gap-2 mb-4">
          <Briefcase size={16} className="text-primary" />
          <h2
            className="text-[14px] font-semibold text-text-primary"
            style={{ fontFamily: "Sora, sans-serif" }}
          >
            Enrollment History
          </h2>
          {internships.length > 0 && (
            <span className="ml-auto text-[11px] text-text-muted">
              {internships.length} {internships.length === 1 ? "record" : "records"}
            </span>
          )}
        </div>

        {loadingInternships ? (
          <div className="text-center py-8">
            <div className="w-6 h-6 border-2 border-primary/30 border-t-primary rounded-full animate-spin mx-auto" />
          </div>
        ) : internships.length === 0 ? (
          <div className="text-center py-8 text-text-muted">
            <Briefcase size={32} strokeWidth={1.2} className="mx-auto mb-2 opacity-40" />
            <p className="text-[12px]" style={{ fontFamily: "Sora, sans-serif" }}>
              No enrollment history yet
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {internships.map((internship, idx) => (
              <div
                key={internship.id}
                className="p-4 rounded-lg border border-border-light hover:border-primary/20 transition-all bg-background/50"
              >
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <h3
                        className="text-[13px] font-semibold text-text-primary"
                        style={{ fontFamily: "Sora, sans-serif" }}
                      >
                        {internship.state === 'studying' || !internship.project_name
                          ? "Studying Period #" + String(internships.length - idx)
                          : `Internship #${internships.length - idx} — ${internship.project_name}`}
                      </h3>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${
                          internship.state === "assigned"
                            ? "bg-success-light text-success"
                            : internship.state === "pending"
                            ? "bg-warning-light text-warning"
                            : internship.state === "Nil"
                            ? "bg-primary-light text-primary"
                            : internship.state === "studying"
                            ? "bg-accent-light text-accent"
                            : "bg-border-light text-text-muted"
                        }`}
                        style={{ fontFamily: "Sora, sans-serif" }}
                      >
                        {internship.state === "assigned"
                          ? "Assigned"
                          : internship.state === "pending"
                          ? "Pending"
                          : internship.state === "studying"
                          ? "Studying"
                          : "NIL"}
                      </span>
                      {internship.project_status && internship.state !== 'studying' && (
                        <span
                          className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-primary-light text-primary"
                          style={{ fontFamily: "Sora, sans-serif" }}
                        >
                          Project Active
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-[11px] text-text-secondary">
                      {internship.start_date && internship.end_date && (
                        <>
                          <div className="flex items-center gap-1.5">
                            <Calendar size={11} className="text-text-muted flex-shrink-0" />
                            <span>
                              {new Date(internship.start_date).toLocaleDateString("en-US", {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              })}
                              {" - "}
                              {new Date(internship.end_date).toLocaleDateString("en-US", {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              })}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Clock size={11} className="text-text-muted flex-shrink-0" />
                            <span>
                              {Math.ceil(
                                (new Date(internship.end_date).getTime() -
                                  new Date(internship.start_date).getTime()) /
                                  (1000 * 60 * 60 * 24)
                              )}{" "}
                              days
                            </span>
                          </div>
                        </>
                      )}
                      {/* Only show stipend for internship students, not studying students */}
                      {internship.state !== 'studying' && (
                        <div className="flex items-center gap-1.5">
                          <DollarSign size={11} className="text-text-muted flex-shrink-0" />
                          <span>{internship.stipend ? "Stipend" : "No Stipend"}</span>
                        </div>
                      )}
                    </div>
                    {/* Document Actions */}
                    <div className="mt-2 flex flex-wrap gap-2">
                      {(internship.ofr_ltr_url || internship.offer_letter_url) && (
                        <a
                          href={internship.ofr_ltr_url || internship.offer_letter_url || "#"}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-secondary py-1.5 px-2.5 text-[11px] no-underline inline-flex items-center gap-1"
                        >
                          <FileText size={12} /> View Offer Letter
                        </a>
                      )}

                      {internship.signed_offer_url && (
                        <div className="inline-flex flex-wrap items-center gap-1.5">
                          <a
                            href={internship.signed_offer_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-secondary py-1.5 px-2.5 text-[11px] no-underline inline-flex items-center gap-1"
                          >
                            <CheckCircle size={12} /> View Signed Offer
                          </a>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              internship.signed_offer_status === "VERIFIED"
                                ? "bg-success-light text-success"
                                : internship.signed_offer_status === "REJECTED"
                                ? "bg-danger-light text-danger"
                                : "bg-warning-light text-warning"
                            }`}
                          >
                            {internship.signed_offer_status === "VERIFIED"
                              ? "Verified"
                              : internship.signed_offer_status === "REJECTED"
                              ? "Rejected"
                              : "Pending Verification"}
                          </span>
                        </div>
                      )}

                      {(internship.od_ltr_url) && (
                        <a
                          href={internship.od_ltr_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-secondary py-1.5 px-2.5 text-[11px] no-underline inline-flex items-center gap-1"
                        >
                          <FileText size={12} /> View OD Letter
                        </a>
                      )}

                      {internship.project_document_url && (
                        <a
                          href={internship.project_document_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-secondary py-1.5 px-2.5 text-[11px] no-underline inline-flex items-center gap-1 text-primary"
                        >
                          <FileText size={12} /> View Project Doc
                        </a>
                      )}

                      {internship.comp_cert_url && (
                        <a
                          href={internship.comp_cert_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-secondary py-1.5 px-2.5 text-[11px] no-underline inline-flex items-center gap-1 text-success hover:bg-success-light"
                        >
                          <Award size={12} /> View Completion Cert
                        </a>
                      )}

                      {role === "ADMIN" && !internship.ofr_ltr_url && !internship.offer_letter_url && String(internship.id) === String(student.internshipId) && (
                        <button
                          onClick={() => router.push(`/students/letter-editor/${student.id}`)}
                          className="btn-secondary py-1.5 px-2.5 text-[11px] inline-flex items-center gap-1"
                        >
                          <FileText size={12} /> Generate Offer Letter
                        </button>
                      )}

                      {role === "ADMIN" &&
                        !internship.comp_cert_url &&
                        String(internship.id) === String(student.internshipId) &&
                        student.allDaysPresent &&
                        internship.end_date &&
                        new Date().toISOString().split("T")[0] >= String(internship.end_date).slice(0, 10) && (
                        <button
                          onClick={() => router.push(`/students/completion-editor/${student.id}`)}
                          className="py-1.5 px-2.5 rounded-lg text-[11px] font-semibold bg-success text-white hover:opacity-90 inline-flex items-center gap-1"
                        >
                          <Award size={12} /> Approve & Generate Cert
                        </button>
                      )}
                    </div>
                    {internship.signed_offer_status === "REJECTED" && internship.signed_offer_rejection_reason && (
                      <div className="mt-2 px-2.5 py-1.5 rounded bg-danger-light text-danger text-[11px]">
                        Signed Offer Rejected: {internship.signed_offer_rejection_reason}
                      </div>
                    )}
                    {/* Extend Internship Button */}
                    {role === "ADMIN" &&
                      internship.state &&
                      ["assigned", "pending", "studying"].includes(internship.state) &&
                      internship.status !== "COMPELETED" &&
                      !internship.comp_cert_url && (
                      <button
                        onClick={() => {
                          setExtendInternshipId(internship.id);
                          setExtendCurrentEndDate(internship.end_date ? String(internship.end_date).slice(0, 10) : "");
                          setExtendDate("");
                          setExtendError("");
                          setExtendModalOpen(true);
                        }}
                        className="mt-2 btn-secondary py-1.5 px-3 text-[11px] w-full"
                      >
                        <Calendar size={12} /> Extend Internship
                      </button>
                    )}
                    {/* Extension Info */}
                    {internship.updated_at && (
                      <div className="mt-2 px-2 py-1.5 bg-primary-light/50 rounded text-[10px] text-text-secondary">
                        Extended on{" "}
                        {new Date(internship.updated_at).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}{" "}
                        by {internship.updated_by}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Extend Internship Modal */}
      {extendModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-surface rounded-xl shadow-xl w-full max-w-sm mx-4 border border-border overflow-hidden">
            <div className="p-4 border-b border-border">
              <div className="flex items-center justify-between">
                <h3 className="text-[14px] font-semibold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
                  Extend Internship
                </h3>
                <button
                  onClick={() => {
                    setExtendModalOpen(false);
                    setExtendError("");
                  }}
                  className="text-text-muted hover:text-text-primary"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
            <div className="p-4 space-y-2.5">
              {extendCurrentEndDate && (
                <p className="text-[11px] text-text-secondary">
                  Current end date: <span className="font-semibold text-text-primary">{extendCurrentEndDate}</span>. The new end date must be strictly after this date.
                </p>
              )}
              <div>
                <label className="block text-[11px] font-medium text-text-secondary mb-1.5">
                  New End Date
                </label>
                <input
                  type="date"
                  min={nextDayAfterEndDate || undefined}
                  value={extendDate}
                  onChange={(e) => {
                    setExtendDate(e.target.value);
                    if (extendError) setExtendError("");
                  }}
                  className="input-field w-full text-[12px]"
                />
              </div>
              {extendError && (
                <div className="p-2.5 rounded-lg bg-danger-light text-danger text-[11px] font-medium">
                  {extendError}
                </div>
              )}
            </div>
            <div className="p-4 border-t border-border flex gap-2">
              <button
                onClick={() => {
                  setExtendModalOpen(false);
                  setExtendError("");
                }}
                className="btn-secondary flex-1 text-[12px]"
              >
                Cancel
              </button>
              <button
                onClick={handleExtendInternship}
                disabled={!extendDate || extending}
                className="btn-primary flex-1 text-[12px] disabled:opacity-50"
              >
                {extending ? "Extending..." : "Extend"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={deleteModal.isOpen}
        title="Delete Student"
        message={`Are you sure you want to delete this student? This action cannot be undone.`}
        confirmText="Delete"
        cancelText="Cancel"
        onConfirm={() => {
          if (deleteModal.onConfirm) deleteModal.onConfirm();
        }}
        onClose={() => setDeleteModal({ isOpen: false })}
        type="danger"
      />

    </div>
  );
}
