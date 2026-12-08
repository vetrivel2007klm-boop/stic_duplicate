import "server-only";
import { prisma } from "./db";
import { requireUser, type Role } from "./auth";
import { HttpError, handle, readUploadedFile } from "./http";
import { syncInternshipStatusByStudentIds } from "./internships";
import { STORAGE_DIRECTORIES, fileUrl, uploadFile } from "./storage";

const MAX_SIGNED_OFFER_BYTES = 10 * 1024 * 1024;
const ALLOWED_SIGNED_OFFER_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);

function signedOfferExtension(filename: string, mime: string): string {
  const dot = filename.lastIndexOf(".");
  if (dot >= 0) {
    const ext = filename.slice(dot).toLowerCase();
    if ([".pdf", ".png", ".jpg", ".jpeg", ".webp"].includes(ext)) return ext;
  }
  if (mime === "image/png") return ".png";
  if (mime === "image/webp") return ".webp";
  if (mime.startsWith("image/")) return ".jpg";
  return ".pdf";
}

/** POST /internships/[id]/signed-offer (admin or student) and /student/portal/signed-offer/[id] (student). */
export function handleSignedOfferUpload(request: Request, internshipId: string, roles: Role[]) {
  return handle("Failed to upload signed offer letter", async () => {
    const user = await requireUser(request, roles);
    const file = await readUploadedFile(request);
    if (!file || file.size > MAX_SIGNED_OFFER_BYTES || !ALLOWED_SIGNED_OFFER_TYPES.has(file.type)) {
      throw new HttpError(400, "Upload a valid PDF or Image (PNG, JPG, WEBP) up to 10 MB.");
    }

    const internship = await prisma.internship.findUnique({
      where: { id: internshipId },
      include: { user: { include: { student: true } } },
    });
    if (!internship) throw new HttpError(404, "Internship not found");
    if (user.role === "STUDENT" && internship.stuId !== user.id) {
      throw new HttpError(403, "Students can only upload documents for their own internships");
    }

    const ext = signedOfferExtension(file.name, file.type);
    const filename = `signed_offer_${internship.user.student?.idNo || internshipId}_${Date.now()}${ext}`;
    const key = await uploadFile(STORAGE_DIRECTORIES.SIGNED_OFFER_LETTERS, filename, file.buffer, file.type);

    const nextOfferStatus = user.role === "ADMIN" ? "VERIFIED" : "PENDING";
    await prisma.internship.update({
      where: { id: internshipId },
      data: {
        signedOfferUrl: key,
        signedOfferStatus: nextOfferStatus,
        signedOfferRejectionReason: null,
        ...(user.role === "STUDENT" ? { status: "VPENDING" } : {}),
      },
    });
    await syncInternshipStatusByStudentIds([internship.stuId]);

    return Response.json({
      message:
        user.role === "ADMIN"
          ? "Signed offer letter uploaded and verified."
          : "Signed offer letter uploaded. Waiting for admin verification.",
      signed_offer_url: await fileUrl(key),
      signed_offer_status: nextOfferStatus,
      internship_id: internshipId,
    });
  });
}

/** POST /student/portal/upload-od-letter: attaches an OD letter to the student's latest internship. */
export function handleOdLetterUpload(request: Request) {
  return handle("Failed to upload OD letter", async () => {
    const user = await requireUser(request, ["STUDENT"]);
    const file = await readUploadedFile(request);
    if (!file) throw new HttpError(400, "No file uploaded");

    const [student, internship] = await Promise.all([
      prisma.student.findUnique({ where: { userId: user.id } }),
      prisma.internship.findFirst({ where: { stuId: user.id }, orderBy: { createdAt: "desc" } }),
    ]);
    if (!internship) throw new HttpError(404, "No active internship found");

    const filename = `od_letter_${student?.idNo || user.id}_${Date.now()}.pdf`;
    const key = await uploadFile(STORAGE_DIRECTORIES.OD_LETTERS, filename, file.buffer, file.type);

    await prisma.internship.update({ where: { id: internship.id }, data: { odLtrUrl: key } });

    return Response.json({ message: "OD Letter uploaded successfully", od_letter_url: await fileUrl(key) });
  });
}
