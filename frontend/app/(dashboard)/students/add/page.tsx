"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/lib/store";
import { api } from "@/lib/api";
import { ArrowLeft, Save, UserPlus, Loader2, Briefcase, Calendar } from "lucide-react";
import Link from "next/link";
import AlertModal from "@/components/AlertModal";
import { calculateInternshipDays, formatDepartmentShort } from "@/lib/studentDisplay";
import {
  findStudentDuplicateError,
  sanitizePhoneInput,
  validateEmail,
  validateName,
  validatePhone,
  validateRegNo,
  validateStudentIdForCollege,
  validateUniversityRollNo,
} from "@/lib/validation";
import type { Mentor, Project } from "@/lib/types";

function addDaysYmd(ymd: string, deltaDays: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd.trim());
  if (!m) return ymd;
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + deltaDays);
  if (isNaN(dt.getTime())) return ymd;
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

export default function AddStudentPage() {
  const router = useRouter();
  const { state, dispatch } = useApp();

  const initialStart = new Date().toISOString().split("T")[0];
  const initialEnd = addDaysYmd(initialStart, 14);

  const [form, setForm] = useState({
    name: "",
    idno: "",
    regno: "",
    university_roll_no: "",
    domain: "",
    year: "III Year",
    email: "",
    phone: "",
    deptid: "",
    collegename: "",
    mentor_id: "",
    project_id: "",
    duration_days: "15",
    start_date: initialStart,
    end_date: initialEnd,
    stipend: false,
  });

  const [departments, setDepartments] = useState<{ id: string | number; deptname: string }[]>([]);
  const [organizations, setOrganizations] = useState<{ id: string | number; collegename: string }[]>([]);
  const [mentors, setMentors] = useState<Mentor[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [alertModal, setAlertModal] = useState<{
    isOpen: boolean;
    message: string;
    type: "success" | "error";
  }>({
    isOpen: false,
    message: "",
    type: "success",
  });

  useEffect(() => {
    const role = localStorage.getItem("role") || "ADMIN";
    if (role === "MENTOR") {
      router.replace("/students");
      return;
    }

    const loadDropdownData = async () => {
      try {
        setLoadingData(true);
        const [depts, orgs, mentorsList, projectsList] = await Promise.all([
          api.getDepartments(),
          api.getOrganizations(),
          api.getMentors(),
          api.getProjects(),
        ]);
        setDepartments(depts);
        setOrganizations(orgs);
        setMentors(mentorsList);
        setProjects(projectsList.filter((p) => p.project_status));
      } catch (err) {
        console.error("Failed to load departments, organizations, mentors, and projects:", err);
        setError("Failed to load form data");
      } finally {
        setLoadingData(false);
      }
    };
    loadDropdownData();
  }, [router]);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setForm((prev) => {
      const updated = { ...prev, [name]: value };
      if (name === "phone") {
        updated.phone = sanitizePhoneInput(value);
      } else if (
        name === "idno" &&
        (!prev.email || prev.email.endsWith("@sairamtap.edu.in") || prev.email.endsWith("@stic.edu.in"))
      ) {
        updated.email = value.trim() ? `${value.trim().toLowerCase()}@sairamtap.edu.in` : "";
      }
      if (name === "duration_days") {
        const digits = value.replace(/\D/g, "");
        updated.duration_days = digits;
        const parsed = Number(digits);
        if (parsed > 0 && prev.start_date) {
          updated.end_date = addDaysYmd(prev.start_date, parsed - 1);
        }
      } else if (name === "start_date") {
        const parsed = Number(prev.duration_days);
        if (parsed > 0 && value) {
          updated.end_date = addDaysYmd(value, parsed - 1);
        }
      } else if (name === "end_date" && prev.start_date && value) {
        updated.duration_days = String(calculateInternshipDays(prev.start_date, value));
      }
      return updated;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");

    const regNumber = (form.regno || form.idno).trim();
    const universityRollNo = form.university_roll_no.trim();
    const domain = form.domain.trim();
    const durationDays = Number(form.duration_days);

    const nameCheck = validateName(form.name, "Full Name");
    if (!nameCheck.valid) {
      setError(nameCheck.error);
      setSaving(false);
      return;
    }
    const regCheck = validateRegNo(regNumber, "Student ID");
    if (!regCheck.valid) {
      setError(regCheck.error);
      setSaving(false);
      return;
    }
    const rollCheck = validateUniversityRollNo(universityRollNo, { required: true });
    if (!rollCheck.valid || !rollCheck.value) {
      setError(rollCheck.valid ? "University Register Number is required." : rollCheck.error);
      setSaving(false);
      return;
    }
    const emailCheck = validateEmail(form.email);
    if (!emailCheck.valid) {
      setError(emailCheck.error);
      setSaving(false);
      return;
    }
    const phoneCheck = validatePhone(form.phone, { required: false });
    if (!phoneCheck.valid) {
      setError(phoneCheck.error);
      setSaving(false);
      return;
    }

    if (
      !domain ||
      !durationDays ||
      durationDays < 1 ||
      !form.deptid ||
      !form.collegename ||
      !form.mentor_id
    ) {
      setError("Please fill in all required fields.");
      setSaving(false);
      return;
    }

    const selectedCollege = organizations.find((org) => String(org.id) === String(form.collegename));
    const collegeIdCheck = validateStudentIdForCollege(regCheck.value, selectedCollege?.collegename);
    if (!collegeIdCheck.valid) {
      setError(collegeIdCheck.error);
      setSaving(false);
      return;
    }

    const dupError = findStudentDuplicateError(state.students, {
      regNo: regCheck.value,
      universityRollNo: rollCheck.value,
      email: emailCheck.value,
      phone: phoneCheck.value,
    });
    if (dupError) {
      setError(dupError);
      setSaving(false);
      return;
    }

    try {
      const studentData = {
        name: nameCheck.value,
        idno: regCheck.value,
        regno: regCheck.value,
        university_roll_no: rollCheck.value,
        domain,
        year: form.year,
        email: emailCheck.value,
        phone: phoneCheck.value || undefined,
        deptid: form.deptid,
        collegename: form.collegename,
        mentor_id: form.mentor_id,
        project_id: form.project_id || undefined,
        duration_days: durationDays,
        start_date: form.start_date || undefined,
        end_date: form.end_date || undefined,
        stipend: form.stipend,
      };

      const createdStudent = await api.createStudent(studentData);
      dispatch({ type: "ADD_STUDENT", payload: createdStudent });

      setAlertModal({
        isOpen: true,
        message: "Student created! Login credentials and Offer Letter generated automatically.",
        type: "success",
      });

      router.push("/students");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create student");
      setSaving(false);
    }
  };

  return (
    <div className="max-w-[680px] mx-auto pb-10">
      {/* Header */}
      <div className="flex items-center gap-3.5 mb-6 animate-fade-in">
        <Link
          href="/students"
          className="w-10 h-10 rounded-xl bg-surface border border-border-light flex items-center justify-center text-text-secondary hover:bg-primary-light hover:text-primary transition-all no-underline shadow-sm"
        >
          <ArrowLeft size={18} />
        </Link>
        <div>
          <h1
            className="text-xl lg:text-2xl font-bold text-text-primary"
            style={{ fontFamily: "Sora, sans-serif" }}
          >
            Add Student
          </h1>
          <p className="text-text-secondary text-[12px] mt-0.5">
            Enter student details and assign a mentor to create a new student record
          </p>
        </div>
      </div>

      {error && (
        <div className="mb-5 p-4 bg-danger-light/50 border border-danger/20 rounded-xl text-danger text-[13px] font-medium animate-fade-in">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Student Details Form */}
        <div className="card p-5 lg:p-6 animate-fade-in shadow-sm border border-border-light space-y-4">
          <div className="flex items-center gap-2 mb-2 pb-3 border-b border-border-light">
            <div className="w-8 h-8 rounded-lg bg-primary-light text-primary flex items-center justify-center">
              <UserPlus size={18} />
            </div>
            <h2
              className="text-[15px] font-bold text-text-primary"
              style={{ fontFamily: "Sora, sans-serif" }}
            >
              Student Details & Mentor Assignment
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="label">Full Name *</label>
              <input
                type="text"
                name="name"
                value={form.name}
                onChange={handleChange}
                className="input-field"
                placeholder="e.g., John Doe"
                required
                disabled={saving || loadingData}
              />
            </div>

            <div>
              <label className="label">Student ID *</label>
              <input
                type="text"
                name="regno"
                maxLength={10}
                value={form.regno || form.idno}
                onChange={(e) => {
                  const val = e.target.value.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 10);
                  setForm((prev) => ({
                    ...prev,
                    regno: val,
                    idno: val,
                    email:
                      (!prev.email ||
                        prev.email.endsWith("@sairamtap.edu.in") ||
                        prev.email.endsWith("@stic.edu.in")) &&
                      val.trim()
                        ? `${val.trim().toLowerCase()}@sairamtap.edu.in`
                        : prev.email,
                  }));
                }}
                className="input-field font-mono uppercase"
                placeholder="e.g., SEC24CS040 or SIT24CS987"
                required
                disabled={saving || loadingData}
              />
            </div>

            <div>
              <label className="label">University Register Number *</label>
              <input
                type="text"
                name="university_roll_no"
                inputMode="numeric"
                maxLength={16}
                value={form.university_roll_no}
                onChange={(e) => {
                  const digitsOnly = e.target.value.replace(/\D/g, "").slice(0, 16);
                  setForm((prev) => ({ ...prev, university_roll_no: digitsOnly }));
                }}
                className="input-field font-mono"
                placeholder="e.g., 4124231040010001"
                required
                disabled={saving || loadingData}
              />
            </div>

            <div>
              <label className="label">Domain *</label>
              <input
                type="text"
                name="domain"
                value={form.domain}
                onChange={handleChange}
                className="input-field"
                placeholder="e.g., Full Stack Web Development"
                required
                disabled={saving || loadingData}
              />
            </div>

            <div>
              <label className="label">Year of Study *</label>
              <select
                name="year"
                value={form.year}
                onChange={handleChange}
                className="input-field"
                required
                disabled={saving || loadingData}
              >
                <option value="I Year">I Year</option>
                <option value="II Year">II Year</option>
                <option value="III Year">III Year</option>
                <option value="IV Year">IV Year</option>
                <option value="PG">PG</option>
              </select>
            </div>

            <div>
              <label className="label">Email Address *</label>
              <input
                type="email"
                name="email"
                value={form.email}
                onChange={handleChange}
                className="input-field"
                placeholder="e.g., sec24cs040@sairamtap.edu.in"
                required
                disabled={saving || loadingData}
              />
            </div>

            <div>
              <label className="label">Phone Number (10 digits)</label>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                name="phone"
                value={form.phone}
                onChange={handleChange}
                className="input-field"
                placeholder="e.g., 9876543210"
                disabled={saving || loadingData}
              />
            </div>

            <div>
              <label className="label">Department *</label>
              <select
                name="deptid"
                value={form.deptid}
                onChange={handleChange}
                className="input-field"
                required
                disabled={saving || loadingData}
              >
                {!form.deptid && <option value="" disabled hidden>Select department</option>}
                {departments.map((dept) => (
                  <option key={dept.id} value={dept.id}>
                    {formatDepartmentShort(dept.deptname)}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="label">College / Organization *</label>
              <select
                name="collegename"
                value={form.collegename}
                onChange={handleChange}
                className="input-field"
                required
                disabled={saving || loadingData}
              >
                {!form.collegename && <option value="" disabled hidden>Select college</option>}
                {organizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.collegename}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="label">Assign Mentor *</label>
              <select
                name="mentor_id"
                value={form.mentor_id}
                onChange={handleChange}
                className="input-field"
                required
                disabled={saving || loadingData}
              >
                {!form.mentor_id && <option value="" disabled hidden>Select a mentor</option>}
                {mentors.map((mentor) => (
                  <option key={mentor.id} value={mentor.id}>
                    {mentor.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Project & Internship Assignment */}
        <div className="card p-5 lg:p-6 animate-fade-in shadow-sm border border-border-light space-y-4">
          <div className="flex items-center gap-2 mb-2 pb-3 border-b border-border-light">
            <div className="w-8 h-8 rounded-lg bg-primary-light text-primary flex items-center justify-center">
              <Briefcase size={18} />
            </div>
            <div>
              <h2
                className="text-[15px] font-bold text-text-primary"
                style={{ fontFamily: "Sora, sans-serif" }}
              >
                Project & Internship Duration
              </h2>
              <p className="text-[12px] text-text-secondary mt-0.5">
                Assign project and internship duration (automatically reflected in offer letters and project member counts)
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-3">
              <label className="label">Select Project</label>
              <select
                name="project_id"
                value={form.project_id}
                onChange={handleChange}
                className="input-field"
                disabled={saving || loadingData}
              >
                <option value="">Select Project (Optional)</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.project_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="label">Number of Days *</label>
              <input
                type="number"
                name="duration_days"
                min={1}
                value={form.duration_days}
                onChange={handleChange}
                className="input-field"
                placeholder="e.g., 15"
                required
                disabled={saving || loadingData}
              />
            </div>

            <div>
              <label className="label">Internship Start Date</label>
              <input
                type="date"
                name="start_date"
                value={form.start_date}
                onChange={handleChange}
                className="input-field"
                disabled={saving || loadingData}
              />
            </div>

            <div>
              <label className="label">Internship End Date</label>
              <input
                type="date"
                name="end_date"
                value={form.end_date}
                onChange={handleChange}
                className="input-field"
                disabled={saving || loadingData}
              />
            </div>

            <div className="sm:col-span-3 flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                id="student-add-stipend"
                checked={form.stipend}
                onChange={(e) => setForm((prev) => ({ ...prev, stipend: e.target.checked }))}
                className="w-4 h-4 text-primary rounded border-border"
                disabled={saving || loadingData}
              />
              <label htmlFor="student-add-stipend" className="text-[13px] font-medium text-text-primary cursor-pointer">
                Stipend Provided
              </label>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-col-reverse sm:flex-row items-center gap-3 pt-2">
          <Link
            href="/students"
            className="btn-secondary no-underline w-full sm:w-1/2 justify-center py-2.5"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={saving || loadingData}
            className="btn-primary w-full sm:w-1/2 py-2.5 shadow-md hover:shadow-lg transition-shadow flex items-center justify-center gap-2"
          >
            {saving ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Saving Student...
              </>
            ) : (
              <>
                <Save size={16} />
                Save Student
              </>
            )}
          </button>
        </div>
      </form>

      {/* Alert Modal */}
      <AlertModal
        isOpen={alertModal.isOpen}
        onClose={() => setAlertModal({ ...alertModal, isOpen: false })}
        message={alertModal.message}
        type={alertModal.type}
      />
    </div>
  );
}
