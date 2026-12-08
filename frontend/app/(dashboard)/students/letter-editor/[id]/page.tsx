
"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import type { OfferLetterContent, Student } from "@/lib/types";
import {
  defaultOfferLetterContent,
  generateOfferLetterFromTemplate,
} from "@/lib/offerLetter";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/TextLayer.css";
import "react-pdf/dist/Page/AnnotationLayer.css";
import RichTextEditor from "@/components/RichTextEditor";
import { formatDotDate } from "@/lib/dateFormat";
import { calculateInternshipDays, toRomanYear } from "@/lib/studentDisplay";


pdfjs.GlobalWorkerOptions.workerSrc =
  new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url
  ).toString();

function generateOfferLetterHTML(student: Student, content: OfferLetterContent): string {
  return `
    <!DOCTYPE html>
    <html>
      <head>
        <style>
          body { font-family: 'Times New Roman', serif; margin: 60px; color: #111; line-height: 1.7; font-size: 13px; }
          .header { text-align: center; margin-bottom: 40px; }
          .header h1 { font-size: 20px; font-weight: bold; margin: 0; letter-spacing: 1px; }
          .header p { margin: 2px 0; color: #444; font-size: 12px; }
          .date { text-align: right; margin-bottom: 24px; }
          .subject { margin-bottom: 24px; }
          .subject strong { font-weight: bold; }
          .body-text { margin-bottom: 32px; white-space: pre-line; }
          .mentors { margin-bottom: 40px; }
          .mentors h3 { font-size: 13px; margin-bottom: 8px; }
          .mentor-row { display: flex; gap: 60px; }
          .mentor-block { flex: 1; }
          .mentor-block p { margin: 2px 0; }
          .signature { margin-top: 60px; }
          .signature p { margin: 2px 0; }
          hr { border: none; border-top: 1px solid #ccc; margin: 32px 0; }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>OFFER LETTER</h1>
          <p>Your Organization Name</p>
          <p>123 Main Street, City, State - 000000</p>
        </div>
        <hr />
        <div class="date">${formatDotDate(new Date())}</div>
        <p>To,<br /><strong>${student.fullName}</strong></p>
        <div class="subject">
          <strong>Subject:</strong> ${content.subject}
        </div>
        <div class="body-text">${content.bodyParagraph}</div>
        <div class="mentors">
          <h3>Signatories:</h3>
          <div class="mentor-row">
            <div class="mentor-block">
              <p><strong>Incharge</strong></p>
              <p>${content.inchargeName || "—"}</p>
            </div>
            ${content.coordinatorName ? `<div class="mentor-block">
              <p><strong>Coordinator</strong></p>
              <p>${content.coordinatorName}</p>
            </div>` : ""}
            <div class="mentor-block">
              <p><strong>COO</strong></p>
              <p>${content.cooName || "—"}</p>
            </div>
          </div>
        </div>
        <hr />
        <div class="signature">
          <p>Regards,</p>
          <p><strong>HR Department</strong></p>
          <p>Your Organization Name</p>
        </div>
      </body>
    </html>
  `;
}

export default function EditorPage() {
  const [student, setStudent] = useState<Student | null>(null);
  const [content, setContent] = useState<OfferLetterContent>(defaultOfferLetterContent);
  const [draftContent, setDraftContent] = useState<OfferLetterContent>(defaultOfferLetterContent);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [pdfUrl, setPdfUrl] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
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
          const domainName = data.domain?.trim() || "";
          const daysCount = calculateInternshipDays(data.startDate, data.endDate, data.durationDays);
          const initialContent: OfferLetterContent = {
            ...defaultOfferLetterContent,
            subject: `${daysCount} Days Internship Offer Letter - Reg`,
            year: toRomanYear(data.year || "III Year"),
            regNo: data.universityRollNo || data.regno || data.enrollmentId || "",
            domain: domainName,
            days: String(daysCount),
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
    let cancelled = false;
    const generatePreview = async () => {
      if (!student) return;

      try {
        const url = await generateOfferLetterFromTemplate(
          student,
          content,
          { open: false }
        );
        if (cancelled) return;
        setPdfUrl(url);

        if (student.internshipId) {
          try {
            const response = await fetch(url);
            const blob = await response.blob();
            await api.generateOfferLetter(student.internshipId, blob);
          } catch (syncErr) {
            console.warn("Auto-sync to MinIO failed:", syncErr);
          }
        }
      } catch (err) {
        console.error("PDF generation error:", err);
      }
    };

    generatePreview();
    return () => {
      cancelled = true;
    };
  }, [student, content]);


const handleDownload = async () => {
  if (!pdfUrl || !student) return;

  const a = document.createElement("a");
  a.href = pdfUrl;
  a.download = `offer-letter-${student.fullName
    .replace(/\s+/g, "-")
    .toLowerCase()}.pdf`;

  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
};

const handleSaveAndExit = async () => {
  if (!pdfUrl || !student || !student.internshipId) return;
  setIsSaving(true);
  setSaveError(null);
  try {
    const response = await fetch(pdfUrl);
    const blob = await response.blob();
    await api.generateOfferLetter(student.internshipId, blob);

    const currentDays = String(calculateInternshipDays(student.startDate, student.endDate, student.durationDays));
    if (
      (content.year && toRomanYear(content.year) !== toRomanYear(student.year || "III Year")) ||
      (content.regNo && content.regNo !== (student.universityRollNo || student.regno || student.enrollmentId)) ||
      ((content.domain || "") !== (student.domain || "")) ||
      ((content.days || "") !== currentDays)
    ) {
      const parsedDays = content.days && /^\d+$/.test(content.days.trim()) ? Number(content.days.trim()) : undefined;
      await api.updateStudentWithInternship(student.id, {
        name: student.fullName,
        year: toRomanYear(content.year || student.year || "III Year"),
        regno: student.regno || student.enrollmentId,
        idno: student.enrollmentId,
        university_roll_no: content.regNo || student.universityRollNo || undefined,
        domain: content.domain || student.domain || undefined,
        duration_days: parsedDays,
        email: student.email,
        phone: student.phone || undefined,
        deptid: student.deptId || undefined,
        collegename: student.collegeId || undefined,
        intern_name: student.internship || undefined,
        project_id: student.projectId || undefined,
        start_date: student.startDate || undefined,
        end_date: student.endDate || undefined,
      });
    }

    router.back();
  } catch (err) {
    console.error("Failed to save offer letter:", err);
    setSaveError(err instanceof Error ? err.message : "Failed to save offer letter");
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


  const drawerFields: {
    key: keyof OfferLetterContent;
    label: string;
    type: "input";
    placeholder?: string;
    required?: boolean;
  }[] = [
    { key: "year", label: "Year of Study", type: "input", placeholder: "e.g., III Year" },
    { key: "regNo", label: "University Register Number", type: "input", placeholder: "e.g., 4124231040010001" },
    { key: "domain", label: "Domain", type: "input", placeholder: "e.g., Full Stack Web Development" },
    { key: "days", label: "Number of Days", type: "input", placeholder: "e.g., 15" },
    { key: "subject", label: "Subject", type: "input" },
    { key: "inchargeName", label: "Incharge (Left)", type: "input" },
    { key: "coordinatorName", label: "Coordinator (Center)", type: "input" },
    { key: "cooName", label: "COO (Right)", type: "input" },
  ];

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
>        <div style={{ marginBottom: "12px", display: "flex", alignItems: "center", gap: "10px" }}>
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
            <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>
            Back
          </button>
          <p style={{ margin: 0, fontSize: "11px", fontWeight: 500, color: "#78716c", textTransform: "uppercase", letterSpacing: "0.08em" }}>Preview</p>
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
    padding: "20px"
  }}
>
          {student ? (
            <Document file={pdfUrl}>
  <Page pageNumber={1} />
</Document>
          ) : (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", color: "#a8a29e", fontSize: "14px" }}>
              Loading preview…
            </div>
          )}
        </div>
      </div>
      

      {/* Actions Panel — 30% */}
      <div style={{ flex: "0 0 30%", padding: "24px 24px 24px 8px", display: "flex", flexDirection: "column", gap: "12px" }}>
        <div style={{ marginBottom: "4px" }}>
          <p style={{ margin: 0, fontSize: "11px", fontWeight: 500, color: "#78716c", textTransform: "uppercase", letterSpacing: "0.08em" }}>Actions</p>
          <h2 style={{ margin: "2px 0 0", fontSize: "16px", fontWeight: 600, color: "#1c1917" }}>Document Options</h2>
        </div>

        <div style={{ background: "#fff", borderRadius: "12px", border: "1px solid #e7e5e4", padding: "20px", display: "flex", flexDirection: "column", gap: "10px" }}>
          <button
            onClick={handleSaveAndExit}
            disabled={!student || !student.internshipId || isSaving}
            style={{
              display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", padding: "10px 16px",
              background: "#16a34a", color: "#fff", border: "none", borderRadius: "8px",
              fontSize: "14px", fontWeight: 500,
              cursor: student && student.internshipId && !isSaving ? "pointer" : "not-allowed",
              opacity: student && student.internshipId && !isSaving ? 1 : 0.5,
              transition: "opacity 0.15s, background 0.15s",
            }}
            onMouseEnter={(e) => { if (student && student.internshipId && !isSaving) (e.currentTarget as HTMLButtonElement).style.background = "#15803d"; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "#16a34a"; }}
          >
            {isSaving ? (
              <>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ animation: "spin 1s linear infinite" }}><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>
                Saving…
              </>
            ) : (
              <>
                <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
                Save &amp; Exit
              </>
            )}
          </button>
          {saveError && (
            <p style={{ margin: 0, fontSize: "12px", color: "#dc2626", padding: "4px 0" }}>{saveError}</p>
          )}
          <button
            onClick={handleDownload}
            disabled={!student}
            style={{
              display: "flex", alignItems: "center", gap: "8px", padding: "10px 16px",
              background: "#0D47A1", color: "#fff", border: "none", borderRadius: "8px",
              fontSize: "14px", fontWeight: 500, cursor: student ? "pointer" : "not-allowed",
              opacity: student ? 1 : 0.5, transition: "opacity 0.15s",
            }}
          >
            <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            Download PDF
          </button>

          <button
            onClick={handleOpenDrawer}
            disabled={!student}
            style={{
              display: "flex", alignItems: "center", gap: "8px", padding: "10px 16px",
              background: "#fff", color: "#1c1917", border: "1px solid #d6d3d1", borderRadius: "8px",
              fontSize: "14px", fontWeight: 500, cursor: student ? "pointer" : "not-allowed",
              opacity: student ? 1 : 0.5, transition: "background 0.15s",
            }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "#fafaf9"; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = "#fff"; }}
          >
            <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            Edit Contents
          </button>
        </div>

        {student && (
          <div style={{ background: "#fff", borderRadius: "12px", border: "1px solid #e7e5e4", padding: "16px" }}>
            <p style={{ margin: "0 0 10px", fontSize: "11px", fontWeight: 500, color: "#78716c", textTransform: "uppercase", letterSpacing: "0.08em" }}>Student</p>
            <p style={{ margin: "0 0 4px", fontSize: "14px", fontWeight: 600, color: "#1c1917" }}>{student.fullName}</p>
            <p style={{ margin: "0 0 4px", fontSize: "12px", color: "#57534e" }}>University Reg No: <strong>{content.regNo || student.universityRollNo || student.regno || student.enrollmentId}</strong></p>
            <p style={{ margin: "0 0 4px", fontSize: "12px", color: "#57534e" }}>Domain: <strong>{content.domain || student.domain || "Incubation Process"}</strong></p>
            <p style={{ margin: "0", fontSize: "12px", color: "#57534e" }}>Year: <strong>{toRomanYear(content.year || student.year || "III Year")}</strong></p>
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
          position: "fixed", top: 0, right: 0, height: "100%", width: "420px",
          background: "#fff", zIndex: 50, display: "flex", flexDirection: "column",
          boxShadow: "-4px 0 24px rgba(0,0,0,0.1)",
          transform: isDrawerOpen ? "translateX(0)" : "translateX(100%)",
          transition: "transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
        }}
      >
        {/* Drawer Header */}
        <div style={{ padding: "20px 24px 16px", borderBottom: "1px solid #f0eeec", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 600, color: "#1c1917" }}>Edit Contents</h3>
            <p style={{ margin: "2px 0 0", fontSize: "12px", color: "#78716c" }}>Changes update the preview instantly on save</p>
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
        <div style={{ flex: 1, overflowY: "auto", padding: "20px 24px", display: "flex", flexDirection: "column", gap: "20px" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <label style={{ fontSize: "13px", fontWeight: 500, color: "#44403c" }}>Subject</label>
            <input
              type="text"
              value={draftContent.subject}
              onChange={(e) => setDraftContent((prev) => ({ ...prev, subject: e.target.value }))}
              style={{
                padding: "9px 12px", border: "1px solid #e7e5e4", borderRadius: "8px",
                fontSize: "13px", color: "#1c1917", background: "#fafaf9", outline: "none",
                transition: "border-color 0.15s",
              }}
              onFocus={(e) => { e.currentTarget.style.borderColor = "#a8a29e"; e.currentTarget.style.background = "#fff"; }}
              onBlur={(e) => { e.currentTarget.style.borderColor = "#e7e5e4"; e.currentTarget.style.background = "#fafaf9"; }}
            />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <label style={{ fontSize: "13px", fontWeight: 500, color: "#44403c" }}>Paragraph</label>
            <RichTextEditor
              value={draftContent.bodyParagraph}
              onChange={(html) => setDraftContent((prev) => ({ ...prev, bodyParagraph: html }))}
            />
          </div>

          {drawerFields
            .filter(({ key }) => key !== "subject")
            .map(({ key, label, required, placeholder }) => {
              const isOptional = key === "coordinatorName";
              return (
                <div key={key} style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  <label style={{ fontSize: "13px", fontWeight: 500, color: "#44403c" }}>
                    {label}
                    {required && <span style={{ color: "#dc2626" }}> *</span>}
                    {isOptional && (
                      <span style={{ color: "#a8a29e", fontWeight: 400 }}> (optional)</span>
                    )}
                  </label>
                  <input
                    type="text"
                    value={draftContent[key] || ""}
                    placeholder={placeholder || ""}
                    onChange={(e) => {
                      setDraftContent((prev) => ({ ...prev, [key]: e.target.value }));
                    }}
                    style={{
                      padding: "9px 12px",
                      border: "1px solid #e7e5e4",
                      borderRadius: "8px",
                      fontSize: "13px", color: "#1c1917", background: "#fafaf9", outline: "none",
                      transition: "border-color 0.15s",
                    }}
                    onFocus={(e) => { e.currentTarget.style.borderColor = "#a8a29e"; e.currentTarget.style.background = "#fff"; }}
                    onBlur={(e) => { e.currentTarget.style.borderColor = "#e7e5e4"; e.currentTarget.style.background = "#fafaf9"; }}
                  />
                </div>
              );
            })}
        </div>

        {/* Drawer Footer */}
        <div style={{ padding: "16px 24px", borderTop: "1px solid #f0eeec", display: "flex", gap: "10px" }}>
          <button
            onClick={handleSaveChanges}
            style={{
              flex: 1, padding: "10px", background: "#0D47A1", color: "#fff",
              border: "#0D47A1", borderRadius: "8px", fontSize: "14px", fontWeight: 500, cursor: "pointer",
            }}
          >
            Save Changes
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
