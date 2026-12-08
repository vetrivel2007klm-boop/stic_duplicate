import { requireUser } from "@/lib/server/auth";
import { handle, readUploadedFile } from "@/lib/server/http";
import { generateAndSaveOfferLetter } from "@/lib/server/internships";

// Saves the offer letter PDF rendered in the browser, or generates the official template one when none is sent.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle("Failed to generate offer letter", async () => {
    await requireUser(request, ["ADMIN"]);
    const { id } = await params;

    const upload = await readUploadedFile(request);
    const { url } = await generateAndSaveOfferLetter(id, upload?.buffer);

    return Response.json({
      message: "Offer letter generated and saved successfully",
      offer_letter_url: url,
      internship_id: id,
    });
  });
}
