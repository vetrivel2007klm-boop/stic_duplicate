import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle } from "@/lib/server/http";
import { assertMentorAssigned } from "@/lib/server/access";
import { isCompletionDateReached } from "@/lib/server/internships";
import { internshipFileUrls } from "@/lib/server/storage";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle("Failed to fetch internship documents", async () => {
    const user = await requireUser(request);
    const { id } = await params;

    const internship = await prisma.internship.findUnique({
      where: { id },
      include: { user: { include: { student: true } } },
    });
    if (!internship) throw new HttpError(404, "Internship not found");
    if (user.role === "STUDENT" && internship.stuId !== user.id) {
      throw new HttpError(403, "Students can only view documents for their own internships");
    }
    await assertMentorAssigned(user, internship.user.student, "Mentors can only view documents for students assigned to them");

    const files = await internshipFileUrls(internship);
    const canViewCert =
      Boolean(files.cert) && (isCompletionDateReached(internship.endDate) || internship.status === "COMPELETED" || !internship.endDate);
    return Response.json({
      internship_id: id,
      offer_letter_url: files.offer,
      signed_offer_url: files.signedOffer,
      od_letter_url: files.od,
      completion_cert_url: canViewCert ? files.cert : null,
      project_document_url: files.projectDoc,
      certificate_approval_required: Boolean(internship.projectDocUrl && !internship.compCertUrl),
      offer_generated_at: internship.createdAt.toISOString(),
      signed_uploaded_at: null,
    });
  });
}
