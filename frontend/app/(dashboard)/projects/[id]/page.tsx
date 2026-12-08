"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useLiveSync } from "@/lib/store";
import { api, peekCachedGet } from "@/lib/api";
import { Project, ProjectStudent } from "@/lib/types";
import {
  ArrowLeft,
  Users,
  Loader2,
  Calendar,
  Mail,
  GraduationCap,
  Building,
  DollarSign,
  AlertCircle,
} from "lucide-react";

export default function ProjectDetailPage() {
  const params = useParams();
  const router = useRouter();
  const projectId = params.id as string;

  const [students, setStudents] = useState<ProjectStudent[]>([]);
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "assigned" | "pending" | "completed">("all");

  const loadProjectStudents = useCallback(async () => {
    if (!projectId) return;
    try {
      const [studentData, projects] = await Promise.all([
        api.getProjectStudents(projectId),
        api.getProjects(),
      ]);
      setStudents(studentData);
      setProject(projects.find((item) => String(item.id) === projectId) || null);
    } catch (err) {
      console.error("Failed to load project students:", err);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    if (projectId) {
      const cachedStudents = peekCachedGet<ProjectStudent[]>(`projects:${projectId}:students`);
      const cachedProjects = peekCachedGet<Project[]>("projects");
      if (cachedStudents) {
        setStudents(cachedStudents);
        if (cachedProjects) {
          setProject(cachedProjects.find((item) => String(item.id) === projectId) || null);
        }
        setLoading(false);
      } else {
        setLoading(true);
      }
      void loadProjectStudents();
    }
  }, [projectId, loadProjectStudents]);

  useLiveSync(loadProjectStudents, Boolean(projectId));

  const filteredStudents = students.filter((student) => {
    if (filter === "assigned") return student.state === "assigned";
    if (filter === "pending") return student.state === "pending";
    if (filter === "completed") return student.state === "Nil";
    return true;
  });

  const activeCount = students.filter((s) => s.state === "assigned").length;
  const pendingCount = students.filter((s) => s.state === "pending").length;
  const completedCount = students.filter((s) => s.state === "Nil").length;

  return (
    <div>
      {/* Header */}
      <div className="flex items-start gap-3 mb-5 animate-fade-in">
        <button
          onClick={() => router.push("/projects")}
          className="p-2 rounded-lg border border-border hover:bg-surface transition-all bg-transparent cursor-pointer"
        >
          <ArrowLeft size={16} className="text-text-secondary" />
        </button>
        <div className="flex-1">
          <h1
            className="text-xl lg:text-2xl font-bold text-text-primary"
            style={{ fontFamily: "Sora, sans-serif" }}
          >
            Project Details
          </h1>
          <p className="text-text-secondary text-[13px] mt-0.5">
            View all students in this project
          </p>
        </div>
      </div>

      {/* Project Abstract */}
      <div className="card mb-5 p-5 animate-fade-in stagger-1" style={{ opacity: 0 }}>
        <h2 className="text-[13px] font-bold uppercase tracking-wider text-text-muted" style={{ fontFamily: "Sora, sans-serif" }}>
          Project Abstract
        </h2>
        <p className="mt-2 whitespace-pre-wrap text-[14px] leading-6 text-text-secondary">
          {project?.des?.trim() || "No project abstract has been provided."}
        </p>
      </div>

      {/* Members Count & Filters */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 animate-fade-in stagger-2" style={{ opacity: 0 }}>
        <span className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-primary to-primary-vivid px-3 py-2 text-[12px] font-semibold text-white shadow-sm" style={{ fontFamily: "Sora, sans-serif" }}>
          <Users size={15} /> Project Members ({students.length})
        </span>

        <div className="flex items-center gap-1.5 bg-surface p-1 rounded-lg border border-border">
          <button
            onClick={() => setFilter("all")}
            className={`px-3 py-1 rounded-md text-[12px] font-medium transition-all cursor-pointer ${
              filter === "all"
                ? "bg-primary text-white shadow-sm"
                : "text-text-secondary hover:text-text-primary bg-transparent border-0"
            }`}
          >
            All ({students.length})
          </button>
          <button
            onClick={() => setFilter("assigned")}
            className={`px-3 py-1 rounded-md text-[12px] font-medium transition-all cursor-pointer ${
              filter === "assigned"
                ? "bg-primary text-white shadow-sm"
                : "text-text-secondary hover:text-text-primary bg-transparent border-0"
            }`}
          >
            Active ({activeCount})
          </button>
          <button
            onClick={() => setFilter("pending")}
            className={`px-3 py-1 rounded-md text-[12px] font-medium transition-all cursor-pointer ${
              filter === "pending"
                ? "bg-primary text-white shadow-sm"
                : "text-text-secondary hover:text-text-primary bg-transparent border-0"
            }`}
          >
            Pending ({pendingCount})
          </button>
          {completedCount > 0 && (
            <button
              onClick={() => setFilter("completed")}
              className={`px-3 py-1 rounded-md text-[12px] font-medium transition-all cursor-pointer ${
                filter === "completed"
                  ? "bg-primary text-white shadow-sm"
                  : "text-text-secondary hover:text-text-primary bg-transparent border-0"
              }`}
            >
              Completed ({completedCount})
            </button>
          )}
        </div>
      </div>

      {/* Students List */}
      <div
        className="card animate-fade-in stagger-3"
        style={{ opacity: 0 }}
      >
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={24} className="animate-spin text-primary" />
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 lg:py-16 text-text-muted">
            <AlertCircle
              size={36}
              strokeWidth={1.2}
              className="mb-3 opacity-40"
            />
            <p
              className="text-[14px] font-medium"
              style={{ fontFamily: "Sora, sans-serif" }}
            >
              {filter === "all"
                ? "No interns found"
                : `No ${filter} interns found`}
            </p>
            <p className="text-[12px] mt-1">
              {filter === "all"
                ? "No interns are currently associated with this project."
                : `No interns matching status '${filter}' in this project.`}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border-light">
            {filteredStudents.map((student) => (
              <Link
                key={student.id}
                href={`/students/${student.id}`}
                className="block p-4 hover:bg-background transition-all no-underline group"
              >
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-full bg-primary-light flex items-center justify-center flex-shrink-0">
                    <span
                      className="text-[14px] font-bold text-primary"
                      style={{ fontFamily: "Sora, sans-serif" }}
                    >
                      {student.name
                        .split(" ")
                        .map((n) => n[0])
                        .join("")
                        .slice(0, 2)}
                    </span>
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div className="flex-1 min-w-0">
                        <h3
                          className="text-[14px] font-semibold text-text-primary group-hover:text-primary transition-colors truncate"
                          style={{ fontFamily: "Sora, sans-serif" }}
                        >
                          {student.name}
                        </h3>
                        <p className="text-[11px] text-text-muted truncate">
                          {student.regno}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-1 rounded-full text-[10px] font-bold whitespace-nowrap ${
                          student.state === 'assigned'
                            ? "bg-success-light text-success"
                            : student.state === 'studying'
                            ? "bg-accent-light text-accent"
                            : student.state === 'Nil'
                            ? "bg-border-light text-text-muted"
                            : "bg-warning-light text-warning"
                        }`}
                        style={{ fontFamily: "Sora, sans-serif" }}
                      >
                        {student.state === 'assigned' ? "Assigned" : student.state === 'studying' ? "Studying" : student.state === 'Nil' ? "Completed" : "Pending"}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-[11px] text-text-secondary">
                      <div className="flex items-center gap-1.5">
                        <Mail size={12} className="text-text-muted flex-shrink-0" />
                        <span className="truncate">{student.email}</span>
                      </div>
                      {student.department && (
                        <div className="flex items-center gap-1.5">
                          <GraduationCap size={12} className="text-text-muted flex-shrink-0" />
                          <span className="truncate">{student.department}</span>
                        </div>
                      )}
                      {student.college && (
                        <div className="flex items-center gap-1.5">
                          <Building size={12} className="text-text-muted flex-shrink-0" />
                          <span className="truncate">{student.college}</span>
                        </div>
                      )}
                      <div className="flex items-center gap-1.5">
                        <Calendar size={12} className="text-text-muted flex-shrink-0" />
                        <span>
                          {student.start_date
                            ? new Date(student.start_date).toLocaleDateString("en-US", {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              })
                            : "TBD"}
                          {" - "}
                          {student.end_date
                            ? new Date(student.end_date).toLocaleDateString("en-US", {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              })
                            : "TBD"}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <DollarSign size={12} className="text-text-muted flex-shrink-0" />
                        <span>{student.stipend ? "Stipend" : "No Stipend"}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}

        {filteredStudents.length > 0 && (
          <div className="px-4 py-3 border-t border-border-light">
            <p className="text-[11px] text-text-muted">
              Showing {filteredStudents.length} of {students.length} intern{students.length === 1 ? "" : "s"}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
