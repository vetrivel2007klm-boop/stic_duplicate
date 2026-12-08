"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import type { CompletionLetterContent, Student } from "@/lib/types";
import {
  defaultCompletionLetterContent,
  generateCompletionLetterFromTemplate,
} from "@/lib/completionLetter";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/TextLayer.css";
import "react-pdf/dist/Page/AnnotationLayer.css";
import { ArrowLeft, Download, Edit3, CheckCircle, Loader2, AlertCircle } from "lucide-react";

pdfjs.GlobalWorkerOptions.workerSrc =
  new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url
  ).toString();

export default function CompletionEditorPage() {
  const [student, setStudent] = useState<Student | null>(null);
  const [content, setContent] = useState<CompletionLetterContent>(defaultCompletionLetterContent);
  const [draftContent, setDraftContent] = useState<CompletionLetterContent>(defaultCompletionLetterContent);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [pdfUrl, setPdfUrl] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  const params = useParams();
  const router = useRouter();
  const studentId = Array.isArray(params?.id) ? params.id[0] : params?.id;

  useEffect(() => {
    const loadStudent = async () => {
      if (!studentId) return;
      try {
        const data = await api.getStudent(studentId);
        if (data) {
          setStudent(data);
          const initialContent: CompletionLetterContent = {
            studentName: data.fullName || "",
            projectName: data.internship || data.domain || "STIC Internship",
            startDate: data.startDate || "",
            endDate: data.endDate || "",
            issueDate: new Date().toISOString().split("T")[0],
            achievementParagraph: defaultCompletionLetterContent.achievementParagraph,
            signatoryName: "Mr. K. Naresh Raj",
            signatoryTitle: "With Best Regards",
          };
          setContent(initialContent);
          setDraftContent(initialContent);
        }
      } catch (error) {
        console.error("Failed to load student data:", error);
      }
    };
    loadStudent();
  }, [studentId]);

  useEffect(() => {
    const generatePreview = async () => {
      if (!student) return;
      try {
        const url = await generateCompletionLetterFromTemplate(student, content, { open: false });
        setPdfUrl(url);
      } catch (err) {
        console.error("PDF generation error:", err);
      }
    };
    generatePreview();
  }, [student, content]);

  const handleDownload = () => {
    if (!pdfUrl || !student) return;

    const a = document.createElement("a");
    a.href = pdfUrl;
    a.download = `completion-certificate-${(student.fullName || "student")
      .replace(/\s+/g, "-")
      .toLowerCase()}.pdf`;

    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleSaveAndComplete = async () => {
    if (!pdfUrl || !student) return;
    const internshipId = student.internshipId;
    if (!internshipId) {
      setSaveError("No internship found for this student to complete.");
      return;
    }

    setIsSaving(true);
    setSaveError(null);
    setSaveSuccess(null);

    try {
      const response = await fetch(pdfUrl);
      const blob = await response.blob();
      const file = new File(
        [blob],
        `completion_cert_${student.enrollmentId || student.id}_${Date.now()}.pdf`,
        { type: "application/pdf" }
      );

      await api.uploadCompletionCert(internshipId, file);
      setSaveSuccess("Certificate generated & internship marked as Completed successfully!");
      setTimeout(() => {
        router.push("/internships");
      }, 1200);
    } catch (err) {
      console.error("Failed to save and generate certificate:", err);
      setSaveError(err instanceof Error ? err.message : "Failed to save completion certificate");
      setIsSaving(false);
    }
  };

  const handleSaveChanges = () => {
    setContent(draftContent);
    setIsDrawerOpen(false);
  };

  const handleCancelDrawer = () => {
    setDraftContent(content);
    setIsDrawerOpen(false);
  };

  const handleOpenDrawer = () => {
    setDraftContent(content);
    setIsDrawerOpen(true);
  };

  return (
    <div style={{ display: "flex", height: "100vh", overflow: "hidden", background: "#f5f5f4", fontFamily: "system-ui, sans-serif" }}>
      {/* PDF Preview Panel — 70% */}
      <div
        style={{
          flex: "0 0 70%",
          display: "flex",
          flexDirection: "column",
          padding: "14px",
          overflow: "hidden"
        }}
      >
        <div style={{ marginBottom: "12px", display: "flex", alignItems: "center", gap: "10px" }}>
          <button
            onClick={() => router.back()}
            style={{
              display: "flex", alignItems: "center", gap: "6px", padding: "6px 10px",
              background: "#fff", color: "#1c1917", border: "1px solid #e7e5e4", borderRadius: "8px",
              fontSize: "13px", fontWeight: 500, cursor: "pointer", transition: "background 0.15s",
            }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "#fafaf9"; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "#fff"; }}
          >
            <ArrowLeft size={14} />
            Back
          </button>
          <p style={{ margin: 0, fontSize: "11px", fontWeight: 500, color: "#78716c", textTransform: "uppercase", letterSpacing: "0.08em" }}>
            Completion Certificate Preview
          </p>
        </div>
        <div
          style={{
            flex: 1,
            background: "#fff",
            borderRadius: "12px",
            border: "1px solid #e7e5e4",
            overflowY: "auto",
            overflowX: "auto",
            boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
            padding: "20px",
            display: "flex",
            justifyContent: "center"
          }}
        >
          {student && pdfUrl ? (
            <Document file={pdfUrl}>
              <Page pageNumber={1} />
            </Document>
          ) : (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", color: "#a8a29e", fontSize: "14px" }}>
              <Loader2 className="animate-spin mr-2" size={18} /> Generating certificate preview…
            </div>
          )}
        </div>
      </div>

      {/* Actions Panel — 30% */}
      <div style={{ flex: "0 0 30%", padding: "24px 24px 24px 8px", display: "flex", flexDirection: "column", gap: "12px", overflowY: "auto" }}>
        <div style={{ marginBottom: "4px" }}>
          <p style={{ margin: 0, fontSize: "11px", fontWeight: 500, color: "#78716c", textTransform: "uppercase", letterSpacing: "0.08em" }}>Actions</p>
          <h2 style={{ margin: "2px 0 0", fontSize: "16px", fontWeight: 600, color: "#1c1917" }}>Certificate Generation</h2>
        </div>

        {saveError && (
          <div style={{ padding: "10px 14px", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "8px", color: "#b91c1c", fontSize: "13px", display: "flex", alignItems: "center", gap: "8px" }}>
            <AlertCircle size={16} />
            {saveError}
          </div>
        )}

        {saveSuccess && (
          <div style={{ padding: "10px 14px", background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: "8px", color: "#15803d", fontSize: "13px", display: "flex", alignItems: "center", gap: "8px" }}>
            <CheckCircle size={16} />
            {saveSuccess}
          </div>
        )}

        <div style={{ background: "#fff", borderRadius: "12px", border: "1px solid #e7e5e4", padding: "20px", display: "flex", flexDirection: "column", gap: "12px" }}>
          <button
            onClick={handleSaveAndComplete}
            disabled={!student || isSaving}
            style={{
              display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", padding: "11px 16px",
              background: "#0D47A1", color: "#fff", border: "none", borderRadius: "8px",
              fontSize: "14px", fontWeight: 600, cursor: (student && !isSaving) ? "pointer" : "not-allowed",
              opacity: (student && !isSaving) ? 1 : 0.5, transition: "background 0.15s",
            }}
          >
            {isSaving ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle size={16} />}
            {isSaving ? "Saving & Generating..." : "Generate & Set Completed"}
          </button>

          <button
            onClick={handleDownload}
            disabled={!student || !pdfUrl}
            style={{
              display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", padding: "10px 16px",
              background: "#f8fafc", color: "#0f172a", border: "1px solid #cbd5e1", borderRadius: "8px",
              fontSize: "14px", fontWeight: 500, cursor: (student && pdfUrl) ? "pointer" : "not-allowed",
              opacity: (student && pdfUrl) ? 1 : 0.5, transition: "background 0.15s",
            }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "#f1f5f9"; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "#f8fafc"; }}
          >
            <Download size={16} />
            Download PDF
          </button>

          <button
            onClick={handleOpenDrawer}
            disabled={!student}
            style={{
              display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", padding: "10px 16px",
              background: "#fff", color: "#1c1917", border: "1px solid #d6d3d1", borderRadius: "8px",
              fontSize: "14px", fontWeight: 500, cursor: student ? "pointer" : "not-allowed",
              opacity: student ? 1 : 0.5, transition: "background 0.15s",
            }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "#fafaf9"; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "#fff"; }}
          >
            <Edit3 size={16} />
            Edit Certificate Details
          </button>
        </div>

        {student && (
          <div style={{ background: "#fff", borderRadius: "12px", border: "1px solid #e7e5e4", padding: "16px", display: "flex", flexDirection: "column", gap: "8px" }}>
            <p style={{ margin: 0, fontSize: "11px", fontWeight: 500, color: "#78716c", textTransform: "uppercase", letterSpacing: "0.08em" }}>Student Details</p>
            <p style={{ margin: 0, fontSize: "15px", fontWeight: 600, color: "#1c1917" }}>{student.fullName}</p>
            <p style={{ margin: 0, fontSize: "12px", color: "#64748b" }}>ID: {student.enrollmentId || "N/A"}</p>
            <p style={{ margin: 0, fontSize: "12px", color: "#64748b" }}>Project: {student.internship || "Not Assigned"}</p>
            <p style={{ margin: 0, fontSize: "12px", color: "#64748b" }}>Status: {student.internshipState || student.status}</p>
          </div>
        )}
      </div>

      {/* Overlay */}
      {isDrawerOpen && (
        <div
          onClick={handleCancelDrawer}
          style={{
            position: "fixed", inset: 0, background: "rgba(0,0,0,0.35)",
            zIndex: 40, transition: "opacity 0.2s",
          }}
        />
      )}

      {/* Slide-in Drawer */}
      <div
        style={{
          position: "fixed", top: 0, right: 0, height: "100%", width: "460px",
          background: "#fff", zIndex: 50, display: "flex", flexDirection: "column",
          boxShadow: "-4px 0 24px rgba(0,0,0,0.1)",
          transform: isDrawerOpen ? "translateX(0)" : "translateX(100%)",
          transition: "transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
        }}
      >
        {/* Drawer Header */}
        <div style={{ padding: "20px 24px 16px", borderBottom: "1px solid #f0eeec", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 600, color: "#1c1917" }}>Edit Certificate Details</h3>
            <p style={{ margin: "2px 0 0", fontSize: "12px", color: "#78716c" }}>Updates will reflect immediately in the live preview</p>
          </div>
          <button
            onClick={handleCancelDrawer}
            style={{ background: "none", border: "none", cursor: "pointer", color: "#78716c", padding: "4px", borderRadius: "6px" }}
            aria-label="Close drawer"
          >
            <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>

        {/* Drawer Fields */}
        <div style={{ flex: 1, overflowY: "auto", padding: "20px 24px", display: "flex", flexDirection: "column", gap: "16px" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
            <label style={{ fontSize: "12px", fontWeight: 600, color: "#44403c" }}>Student Name</label>
            <input
              type="text"
              value={draftContent.studentName || ""}
              onChange={(e) => setDraftContent((prev) => ({ ...prev, studentName: e.target.value }))}
              style={{
                padding: "8px 12px", border: "1px solid #e7e5e4", borderRadius: "8px",
                fontSize: "13px", color: "#1c1917", background: "#fafaf9", outline: "none",
              }}
            />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
            <label style={{ fontSize: "12px", fontWeight: 600, color: "#44403c" }}>Project Name / Title</label>
            <input
              type="text"
              value={draftContent.projectName || ""}
              onChange={(e) => setDraftContent((prev) => ({ ...prev, projectName: e.target.value }))}
              style={{
                padding: "8px 12px", border: "1px solid #e7e5e4", borderRadius: "8px",
                fontSize: "13px", color: "#1c1917", background: "#fafaf9", outline: "none",
              }}
            />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              <label style={{ fontSize: "12px", fontWeight: 600, color: "#44403c" }}>Start Date</label>
              <input
                type="date"
                value={draftContent.startDate ? String(draftContent.startDate).split("T")[0] : ""}
                onChange={(e) => setDraftContent((prev) => ({ ...prev, startDate: e.target.value }))}
                style={{
                  padding: "8px 12px", border: "1px solid #e7e5e4", borderRadius: "8px",
                  fontSize: "13px", color: "#1c1917", background: "#fafaf9", outline: "none",
                }}
              />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              <label style={{ fontSize: "12px", fontWeight: 600, color: "#44403c" }}>End Date</label>
              <input
                type="date"
                value={draftContent.endDate ? String(draftContent.endDate).split("T")[0] : ""}
                onChange={(e) => setDraftContent((prev) => ({ ...prev, endDate: e.target.value }))}
                style={{
                  padding: "8px 12px", border: "1px solid #e7e5e4", borderRadius: "8px",
                  fontSize: "13px", color: "#1c1917", background: "#fafaf9", outline: "none",
                }}
              />
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
            <label style={{ fontSize: "12px", fontWeight: 600, color: "#44403c" }}>Certificate Issue Date</label>
            <input
              type="date"
              value={draftContent.issueDate ? String(draftContent.issueDate).split("T")[0] : ""}
              onChange={(e) => setDraftContent((prev) => ({ ...prev, issueDate: e.target.value }))}
              style={{
                padding: "8px 12px", border: "1px solid #e7e5e4", borderRadius: "8px",
                fontSize: "13px", color: "#1c1917", background: "#fafaf9", outline: "none",
              }}
            />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
            <label style={{ fontSize: "12px", fontWeight: 600, color: "#44403c" }}>Achievement Appraisal Paragraph</label>
            <p style={{ margin: "0 0 2px", fontSize: "11px", color: "#a8a29e" }}>Use {"{studentName}"} to automatically insert student&apos;s name.</p>
            <textarea
              value={draftContent.achievementParagraph}
              onChange={(e) => setDraftContent((prev) => ({ ...prev, achievementParagraph: e.target.value }))}
              rows={5}
              style={{
                padding: "9px 12px", border: "1px solid #e7e5e4", borderRadius: "8px",
                fontSize: "13px", color: "#1c1917", background: "#fafaf9", outline: "none",
                resize: "vertical", fontFamily: "inherit",
              }}
            />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              <label style={{ fontSize: "12px", fontWeight: 600, color: "#44403c" }}>Signatory Title</label>
              <input
                type="text"
                value={draftContent.signatoryTitle || ""}
                onChange={(e) => setDraftContent((prev) => ({ ...prev, signatoryTitle: e.target.value }))}
                style={{
                  padding: "8px 12px", border: "1px solid #e7e5e4", borderRadius: "8px",
                  fontSize: "13px", color: "#1c1917", background: "#fafaf9", outline: "none",
                }}
              />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              <label style={{ fontSize: "12px", fontWeight: 600, color: "#44403c" }}>Signatory Name</label>
              <input
                type="text"
                value={draftContent.signatoryName || ""}
                onChange={(e) => setDraftContent((prev) => ({ ...prev, signatoryName: e.target.value }))}
                style={{
                  padding: "8px 12px", border: "1px solid #e7e5e4", borderRadius: "8px",
                  fontSize: "13px", color: "#1c1917", background: "#fafaf9", outline: "none",
                }}
              />
            </div>
          </div>
        </div>

        {/* Drawer Footer */}
        <div style={{ padding: "16px 24px", borderTop: "1px solid #f0eeec", display: "flex", gap: "10px" }}>
          <button
            onClick={handleSaveChanges}
            style={{
              flex: 1, padding: "10px", background: "#0D47A1", color: "#fff",
              border: "none", borderRadius: "8px", fontSize: "14px", fontWeight: 500, cursor: "pointer",
            }}
          >
            Apply Changes
          </button>
          <button
            onClick={handleCancelDrawer}
            style={{
              flex: 1, padding: "10px", background: "#fff", color: "#1c1917",
              border: "1px solid #d6d3d1", borderRadius: "8px", fontSize: "14px", fontWeight: 500, cursor: "pointer",
            }}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
