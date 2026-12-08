import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle, readUploadedFile } from "@/lib/server/http";
import { assertCompletionCertificateReady, evaluateInternshipsAttendance, generateAndSaveCompletionCertificate } from "@/lib/server/internships";

// Admin approval: stores the certificate and marks the internship completed.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle("Failed to generate completion certificate", async () => {
    await requireUser(request, ["ADMIN"]);
    const { id } = await params;

    const internship = await prisma.internship.findUnique({
      where: { id },
      include: {
        project: true,
        user: { include: { student: { include: { department: true, college: true } } } },
      },
    });
    if (!internship) throw new HttpError(404, "Internship not found");

    const check = (await evaluateInternshipsAttendance([internship])).get(internship.id);
    assertCompletionCertificateReady(internship, check ?? false);

    const upload = await readUploadedFile(request);
    const { url } = await generateAndSaveCompletionCertificate(id, upload?.buffer);

    return Response.json(
      { message: "Completion certificate approved and generated successfully.", comp_cert_url: url },
      { status: 201 }
    );
  });
}
