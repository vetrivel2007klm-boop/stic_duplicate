import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle, readJson, str } from "@/lib/server/http";
import { INTERNSHIP_LIST_INCLUDE, formatInternship } from "@/lib/server/internships";

type Params = { params: Promise<{ id: string }> };

// Admin verifies or rejects a student-uploaded signed offer letter.
export async function POST(request: Request, { params }: Params) {
  return handle("Failed to update signed offer verification status", async () => {
    await requireUser(request, ["ADMIN"]);
    const { id } = await params;
    const body = await readJson(request);
    const action = (str(body.action) || "").toUpperCase();
    const reason = (str(body.reason) || "").trim();

    if (action !== "VERIFY" && action !== "REJECT") {
      throw new HttpError(400, "Invalid action. Expected VERIFY or REJECT.");
    }

    const existing = await prisma.internship.findUnique({ where: { id } });
    if (!existing) throw new HttpError(404, "Internship not found");
    if (!existing.signedOfferUrl) {
      throw new HttpError(400, "No signed offer letter uploaded by the student yet.");
    }
    if (action === "VERIFY" && existing.signedOfferStatus === "REJECTED") {
      throw new HttpError(400, "Signed offer letter was rejected. Wait for the student to re-upload before verifying.");
    }
    if (action === "REJECT" && existing.signedOfferStatus === "VERIFIED") {
      throw new HttpError(400, "Signed offer letter is already verified.");
    }
    if (action === "REJECT" && !reason) {
      throw new HttpError(400, "Please provide a rejection reason so the student can re-upload.");
    }

    const updated = await prisma.internship.update({
      where: { id },
      data:
        action === "VERIFY"
          ? {
              signedOfferStatus: "VERIFIED",
              signedOfferRejectionReason: null,
              status: existing.compCertUrl || existing.status === "COMPELETED" ? "COMPELETED" : "ONGOING",
            }
          : {
              signedOfferStatus: "REJECTED",
              signedOfferRejectionReason: reason,
              status: "VPENDING",
            },
      include: INTERNSHIP_LIST_INCLUDE,
    });

    return Response.json(await formatInternship(updated));
  });
}
