import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle, readUploadedFile } from "@/lib/server/http";
import { assertMentorAssigned } from "@/lib/server/access";
import { dateOnly } from "@/lib/server/format";
import { isCompletionDateReached, syncInternshipStatusByStudentIds } from "@/lib/server/internships";
import { STORAGE_DIRECTORIES, fileUrl, uploadFile } from "@/lib/server/storage";

const MAX_PROJECT_DOCUMENT_BYTES = 10 * 1024 * 1024;
const ALLOWED_PROJECT_DOCUMENT_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/zip",
  "application/x-zip-compressed",
]);

// Student submission, or a mentor uploading on the student's behalf.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle("Failed to upload project document", async () => {
    const user = await requireUser(request, ["MENTOR", "STUDENT"]);
    const { id } = await params;

    const file = await readUploadedFile(request);
    if (!file || file.size > MAX_PROJECT_DOCUMENT_BYTES || !ALLOWED_PROJECT_DOCUMENT_TYPES.has(file.type)) {
      throw new HttpError(400, "Upload a PDF, Word, PowerPoint, or ZIP project document (up to 10 MB).");
    }

    const internship = await prisma.internship.findUnique({
      where: { id },
      include: { user: { include: { student: true } } },
    });
    if (!internship) throw new HttpError(404, "Internship not found");
    if (user.role === "STUDENT" && internship.stuId !== user.id) {
      throw new HttpError(403, "Students can only upload documents for their own internships");
    }
    await assertMentorAssigned(user, internship.user.student, "Mentors can only upload documents for students assigned to them");

    if (!isCompletionDateReached(internship.endDate)) {
      const endStr = dateOnly(internship.endDate);
      throw new HttpError(
        400,
        endStr
          ? `Project document upload is enabled only on or after the internship end date (${endStr}).`
          : "Internship end date must be set before uploading a project document."
      );
    }

    const dot = file.name.lastIndexOf(".");
    const extension = dot >= 0 ? file.name.slice(dot).toLowerCase() : "";
    const filename = `project_document_${internship.user.student?.idNo || id}_${Date.now()}${extension}`;
    const key = await uploadFile(STORAGE_DIRECTORIES.PROJECT_DOCUMENTS, filename, file.buffer, file.type);

    await prisma.internship.update({ where: { id }, data: { projectDocUrl: key } });
    await syncInternshipStatusByStudentIds([internship.stuId]);
    const refreshed = await prisma.internship.findUnique({ where: { id }, select: { compCertUrl: true } });

    return Response.json(
      {
        message: refreshed?.compCertUrl
          ? "Project document uploaded and completion certificate generated."
          : "Project document uploaded. It is ready for certificate approval.",
        project_document_url: await fileUrl(key),
        comp_cert_url: refreshed?.compCertUrl ? await fileUrl(refreshed.compCertUrl) : null,
        certificate_approval_required: !refreshed?.compCertUrl,
      },
      { status: 201 }
    );
  });
}
