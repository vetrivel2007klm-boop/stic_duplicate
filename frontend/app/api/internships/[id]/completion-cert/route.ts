import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle, readUploadedFile } from "@/lib/server/http";
import { assertCompletionCertificateReady, evaluateInternshipsAttendance, generateAndSaveCompletionCertificate } from "@/lib/server/internships";

// Admin upload of a completion certificate edited in the browser; completes the internship.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle("Failed to upload completion certificate", async () => {
    await requireUser(request, ["ADMIN"]);
    const { id } = await params;

    const file = await readUploadedFile(request);
    if (!file) throw new HttpError(400, "No file uploaded");

    const internship = await prisma.internship.findUnique({
      where: { id },
      include: { user: { include: { student: true } } },
    });
    if (!internship) throw new HttpError(404, "Internship not found");
    const check = (await evaluateInternshipsAttendance([internship])).get(internship.id);
    assertCompletionCertificateReady(internship, check ?? false);

    const { url } = await generateAndSaveCompletionCertificate(id, file.buffer);

    return Response.json({ message: "Completion Certificate uploaded successfully", comp_cert_url: url });
  });
}
