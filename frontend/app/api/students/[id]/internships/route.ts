import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle } from "@/lib/server/http";
import { assertMentorAssigned, findStudentByAnyId } from "@/lib/server/access";
import { dateOnly, internshipState } from "@/lib/server/format";
import { deriveInternshipStatus, evaluateInternshipsAttendance, isCompletionDateReached } from "@/lib/server/internships";
import { internshipFileUrls } from "@/lib/server/storage";

// GET /students/[id]/internships: full internship history for one student.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle("Failed to fetch internship history", async () => {
    const user = await requireUser(request);
    const { id } = await params;

    const student = await findStudentByAnyId(id);
    const userId = student?.userId ?? id;

    if (user.role === "STUDENT" && user.id !== userId) {
      throw new HttpError(403, "Students can only view their own internships");
    }
    await assertMentorAssigned(user, student, "Mentors can only view internships for students assigned to them");

    const internships = await prisma.internship.findMany({
      where: { stuId: userId },
      include: { project: true },
      orderBy: { createdAt: "desc" },
    });
    const checksByInternship = await evaluateInternshipsAttendance(internships);

    return Response.json(
      await Promise.all(
        internships.map(async (i) => {
          const files = await internshipFileUrls(i);
          const allDaysPresent = checksByInternship.get(i.id)?.allDaysPresent ?? false;
          const effectiveStatus = deriveInternshipStatus(i, allDaysPresent);
          const canViewCert =
            Boolean(files.cert) && (isCompletionDateReached(i.endDate) || effectiveStatus === "COMPELETED" || !i.endDate);
          return {
            id: i.id,
            project_name: i.project?.name || "N/A",
            project_id: i.projectId,
            project_status: i.project ? i.project.status === "ONGOING" : false,
            stipend: i.stipend,
            start_date: dateOnly(i.startDate),
            end_date: dateOnly(i.endDate),
            status: effectiveStatus,
            state: internshipState(effectiveStatus),
            ofr_ltr_url: files.offer,
            offer_letter_url: files.offer,
            signed_offer_url: files.signedOffer,
            signed_offer_status: i.signedOfferStatus || (i.signedOfferUrl ? "PENDING" : null),
            signed_offer_rejection_reason: i.signedOfferRejectionReason || null,
            od_ltr_url: files.od,
            comp_cert_url: canViewCert ? files.cert : null,
            project_document_url: files.projectDoc,
          };
        })
      )
    );
  });
}
