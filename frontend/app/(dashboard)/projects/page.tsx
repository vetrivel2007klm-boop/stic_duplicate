"use client";

import { useState, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useLiveSync } from "@/lib/store";
import { api, peekCachedGet, setCachedGet } from "@/lib/api";
import { Project } from "@/lib/types";
import {
  Search,
  Plus,
  Briefcase,
  Users,
  CheckCircle,
  Clock,
  FolderOpen,
  Loader2,
  X,
  Edit3,
  Trash2,
} from "lucide-react";
import AlertModal from "@/components/AlertModal";
import ConfirmModal from "@/components/ConfirmModal";

export default function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);
  const [role, setRole] = useState<string>("ADMIN");

  // Modal State for Create & Edit
  const [showModal, setShowModal] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [formData, setFormData] = useState({
    project_name: "",
    project_status: true,
  });
  const [submitting, setSubmitting] = useState(false);

  // Alert & Confirm Modal State
  const [alertModal, setAlertModal] = useState<{
    isOpen: boolean;
    message: string;
    type: "success" | "error" | "warning" | "info";
  }>({ isOpen: false, message: "", type: "info" });

  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title?: string;
    message: string;
    onConfirm: () => void;
  }>({ isOpen: false, message: "", onConfirm: () => {} });

  const loadProjects = useCallback(async () => {
    try {
      const data = await api.getProjects();
      setProjects(data);
    } catch (err) {
      console.error("Failed to load projects:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setMounted(true);
    const cached = peekCachedGet<Project[]>("projects");
    if (cached && cached.length > 0) {
      setProjects(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    void loadProjects();
  }, [loadProjects]);

  useLiveSync(loadProjects, !showModal);

  const showAlert = (message: string, type: "success" | "error" | "warning" | "info" = "info") => {
    setAlertModal({ isOpen: true, message, type });
  };

  const handleOpenCreate = () => {
    setEditingProject(null);
    setFormData({ project_name: "", project_status: true });
    setShowModal(true);
  };

  const handleOpenEdit = (e: React.MouseEvent, project: Project) => {
    e.preventDefault();
    e.stopPropagation();
    setEditingProject(project);
    setFormData({
      project_name: project.project_name,
      project_status: Boolean(project.project_status),
    });
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.project_name.trim()) {
      showAlert("Project name is required", "warning");
      return;
    }

    setSubmitting(true);
    try {
      if (editingProject) {
        const updated = await api.updateProject(editingProject.id, formData);
        setProjects((prev) => {
          const next = prev.map((p) => (String(p.id) === String(editingProject.id) ? updated : p));
          setCachedGet("projects", next, 15_000);
          return next;
        });
        showAlert("Project updated successfully!", "success");
      } else {
        const created = await api.createProject(formData);
        setProjects((prev) => {
          const next = [created, ...prev];
          setCachedGet("projects", next, 15_000);
          return next;
        });
        showAlert("New project created successfully!", "success");
      }
      setShowModal(false);
    } catch (err: unknown) {
      showAlert(err instanceof Error ? err.message : "Failed to save project", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = (e: React.MouseEvent, project: Project) => {
    e.preventDefault();
    e.stopPropagation();
    setConfirmModal({
      isOpen: true,
      title: "Delete Project",
      message: `Are you sure you want to delete "${project.project_name}"?`,
      onConfirm: async () => {
        try {
          await api.deleteProject(project.id);
          setProjects((prev) => {
            const next = prev.filter((p) => String(p.id) !== String(project.id));
            setCachedGet("projects", next, 15_000);
            return next;
          });
          showAlert("Project deleted successfully", "success");
        } catch (err: unknown) {
          showAlert(err instanceof Error ? err.message : "Failed to delete project", "error");
        } finally {
          setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        }
      },
    });
  };

  const filtered = projects.filter((p) =>
    p.project_name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1
            className="text-xl lg:text-2xl font-bold text-text-primary"
            style={{ fontFamily: "Sora, sans-serif" }}
          >
            Projects
          </h1>
          <p className="text-text-secondary text-[13px] mt-0.5">
            Manage all projects and their status
          </p>
        </div>
        {role === "ADMIN" && (
          <button onClick={handleOpenCreate} className="btn-primary">
            <Plus size={16} /> Create Project
          </button>
        )}
      </div>

      {/* Search */}
      <div className="card p-3 lg:p-4">
        <div className="relative flex items-center">
          <Search
            size={16}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
          />
          <input
            type="text"
            placeholder="Search projects..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-field !pl-10 text-[13px]"
          />
        </div>
      </div>

      {/* Projects Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 size={24} className="animate-spin text-primary" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="card">
          <div className="flex flex-col items-center justify-center py-12 lg:py-16 text-text-muted">
            <FolderOpen
              size={36}
              strokeWidth={1.2}
              className="mb-3 opacity-40"
            />
            <p
              className="text-[14px] font-medium"
              style={{ fontFamily: "Sora, sans-serif" }}
            >
              No projects found
            </p>
            <p className="text-[12px] mt-1">
              {search
                ? "Try adjusting your search"
                : "Create your first project to get started"}
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((project) => (
            <Link
              key={project.id}
              href={`/projects/${project.id}`}
              className="card p-5 hover:border-primary/40 transition-all group block no-underline"
            >
              <div className="flex items-start justify-between gap-2 mb-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-primary-light flex items-center justify-center text-primary shrink-0 group-hover:bg-primary group-hover:text-white transition-colors">
                    <Briefcase size={18} />
                  </div>
                  <h3
                    className="font-bold text-text-primary text-[15px] truncate group-hover:text-primary transition-colors"
                    style={{ fontFamily: "Sora, sans-serif" }}
                  >
                    {project.project_name}
                  </h3>
                </div>
                {role === "ADMIN" && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={(e) => handleOpenEdit(e, project)}
                      className="p-1 rounded-md hover:bg-border-light text-text-muted hover:text-primary transition-colors border-0 bg-transparent cursor-pointer"
                      title="Edit Project"
                    >
                      <Edit3 size={15} />
                    </button>
                    <button
                      onClick={(e) => handleDelete(e, project)}
                      className="p-1 rounded-md hover:bg-danger-light text-text-muted hover:text-danger transition-colors border-0 bg-transparent cursor-pointer"
                      title="Delete Project"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-border-light text-[12px]">
                <div className="flex items-center gap-1.5 text-text-secondary">
                  <Users size={14} className="text-text-muted" />
                  <span>
                    {project.total_count ?? 0}{" "}
                    {(project.total_count === 1)
                      ? "intern"
                      : "interns"}
                  </span>
                </div>
                <span
                  className={`badge ${
                    project.project_status ? "badge-success" : "badge-neutral"
                  }`}
                >
                  {project.project_status ? (
                    <>
                      <CheckCircle size={12} /> Active
                    </>
                  ) : (
                    <>
                      <Clock size={12} /> Inactive
                    </>
                  )}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Create / Edit Project Modal */}
      {showModal && mounted && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in"
          style={{ backgroundColor: "rgba(0, 0, 0, 0.5)" }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowModal(false);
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
                {editingProject ? "Edit Project" : "Create New Project"}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg hover:bg-border-light text-text-muted hover:text-text-primary transition-colors border-0 bg-transparent cursor-pointer flex items-center justify-center"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div>
                <label className="label mb-1.5">Project Name *</label>
                <input
                  type="text"
                  value={formData.project_name}
                  onChange={(e) =>
                    setFormData({ ...formData, project_name: e.target.value })
                  }
                  className="input-field text-[13px] px-3.5 py-2.5"
                  placeholder="Enter project name"
                  required
                  autoFocus
                />
              </div>

              <div>
                <label className="label mb-2">Status</label>
                <div className="flex items-center gap-6 mt-1">
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="radio"
                      name="project_status"
                      checked={formData.project_status === true}
                      onChange={() =>
                        setFormData({ ...formData, project_status: true })
                      }
                      className="cursor-pointer accent-primary w-4 h-4 m-0"
                    />
                    <span className="text-[13px] text-text-secondary font-medium">
                      Active
                    </span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="radio"
                      name="project_status"
                      checked={formData.project_status === false}
                      onChange={() =>
                        setFormData({ ...formData, project_status: false })
                      }
                      className="cursor-pointer accent-primary w-4 h-4 m-0"
                    />
                    <span className="text-[13px] text-text-muted font-medium">
                      Inactive
                    </span>
                  </label>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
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
                  ) : editingProject ? (
                    "Save Changes"
                  ) : (
                    "Create Project"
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
