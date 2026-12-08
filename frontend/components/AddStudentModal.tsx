"use client";

import { X, UserPlus, Loader2 } from "lucide-react";
import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { api } from "@/lib/api";
import type { Mentor } from "@/lib/types";

interface AddStudentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (studentId: string, studentName: string) => void;
}

export default function AddStudentModal({
  isOpen,
  onClose,
  onSuccess,
}: AddStudentModalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const [form, setForm] = useState({
    name: "",
    regno: "",
    passoutyear: new Date().getFullYear(),
    deptid: "",
    collegename: "",
    mentor_id: "",
  });

  const [departments, setDepartments] = useState<{ id: string | number; deptname: string }[]>([]);
  const [organizations, setOrganizations] = useState<{ id: string | number; collegename: string }[]>([]);
  const [mentors, setMentors] = useState<Mentor[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isOpen) {
      loadData();
    }
  }, [isOpen]);

  const loadData = async () => {
    try {
      const [depts, orgs, mentorsList] = await Promise.all([
        api.getDepartments(),
        api.getOrganizations(),
        api.getMentors(),
      ]);
      setDepartments(depts);
      setOrganizations(orgs);
      setMentors(mentorsList);
    } catch (err) {
      console.error("Failed to load data:", err);
      setError("Failed to load form data");
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    if (!form.mentor_id) {
      setError("Please assign a mentor for this student.");
      setLoading(false);
      return;
    }

    try {
      const studentData = {
        name: form.name.trim(),
        regno: form.regno.trim(),
        idno: form.regno.trim(),
        email: `${form.regno.trim().toLowerCase()}@stic.edu.in`,
        passoutyear: Number(form.passoutyear),
        deptid: form.deptid,
        collegename: form.collegename,
        mentor_id: form.mentor_id,
      };

      const result = await api.createStudent(studentData);
      onSuccess(result.id, result.fullName);
      
      // Reset form
      setForm({
        name: "",
        regno: "",
        passoutyear: new Date().getFullYear(),
        deptid: "",
        collegename: "",
        mentor_id: "",
      });
      
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create student");
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen || !mounted) return null;

  const modalContent = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.5)" }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="bg-surface rounded-xl shadow-2xl max-w-2xl w-full border border-border overflow-hidden animate-scale-in max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-4 border-b border-border sticky top-0 bg-surface z-10">
          <div className="flex items-center gap-2">
            <UserPlus size={18} className="text-primary" />
            <h2
              className="text-[15px] font-bold text-text-primary"
              style={{ fontFamily: "Sora, sans-serif" }}
            >
              Add Student & Assign Mentor
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-text-muted hover:text-text-primary hover:bg-border transition-colors border-0 bg-transparent cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5">
          {error && (
            <div className="mb-4 p-3 rounded-lg bg-danger/10 border border-danger/20 text-danger text-[13px]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="label">Full Name *</label>
              <input
                type="text"
                name="name"
                value={form.name}
                onChange={handleChange}
                className="input-field"
                placeholder="Student Name"
                required
              />
            </div>

            <div>
              <label className="label">Reg. Number / ID *</label>
              <input
                type="text"
                name="regno"
                value={form.regno}
                onChange={handleChange}
                className="input-field"
                placeholder="e.g. SEC24CS001"
                required
              />
            </div>

            <div>
              <label className="label">Passout Year</label>
              <input
                type="number"
                name="passoutyear"
                value={form.passoutyear}
                onChange={handleChange}
                className="input-field"
                placeholder="YYYY"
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
              >
                <option value="">Select department</option>
                {departments.map((dept) => (
                  <option key={dept.id} value={dept.id}>
                    {dept.deptname}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="label">College / Organization *</label>
              <select
                name="collegename"
                value={form.collegename}
                onChange={handleChange}
                className="input-field"
                required
              >
                <option value="">Select college</option>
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
              >
                <option value="">Select a mentor</option>
                {mentors.map((mentor) => (
                  <option key={mentor.id} value={mentor.id}>
                    {mentor.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex gap-2 mt-5 pt-4 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary flex-1"
              disabled={loading}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary flex-1"
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Creating...
                </>
              ) : (
                <>
                  <UserPlus size={16} />
                  Create Student
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
