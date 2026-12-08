import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle, readJson, str } from "@/lib/server/http";
import { dateOnly } from "@/lib/server/format";
import { INTERNSHIP_LIST_INCLUDE, formatInternship, generateAndSaveOfferLetter, statusFromInput } from "@/lib/server/internships";
import { calculateInternshipDays } from "@/lib/studentDisplay";

type Params = { params: Promise<{ id: string }> };

export async function PUT(request: Request, { params }: Params) {
  return handle("Failed to update internship", async () => {
    await requireUser(request, ["ADMIN"]);
    const { id } = await params;
    const body = await readJson(request);

    const existing = await prisma.internship.findUnique({ where: { id } });
    if (!existing) throw new HttpError(404, "Internship not found");

    const startDate = str(body.start_date);
    const endDate = str(body.end_date);
    const nextStart = startDate ? new Date(startDate) : existing.startDate;
    const nextEnd = endDate ? new Date(endDate) : existing.endDate;
    const nextDurationDays =
      startDate || endDate
        ? calculateInternshipDays(nextStart, nextEnd)
        : existing.durationDays;

    const nextProjectId = body.project_id !== undefined ? str(body.project_id) || null : existing.projectId;
    const nextStipend = body.stipend !== undefined ? Boolean(body.stipend) : existing.stipend;

    const updated = await prisma.internship.update({
      where: { id },
      data: {
        projectId: nextProjectId,
        stipend: nextStipend,
        startDate: nextStart,
        endDate: nextEnd,
        durationDays: nextDurationDays,
        status: statusFromInput(body.status, body.state) ?? existing.status,
      },
      include: INTERNSHIP_LIST_INCLUDE,
    });

    const offerChanged =
      !updated.ofrLtrUrl ||
      nextProjectId !== existing.projectId ||
      nextStipend !== existing.stipend ||
      dateOnly(nextStart) !== dateOnly(existing.startDate) ||
      dateOnly(nextEnd) !== dateOnly(existing.endDate);

    if (offerChanged) {
      if (updated.ofrLtrUrl) {
        void generateAndSaveOfferLetter(updated.id).catch((err) => {
          console.warn("Could not regenerate offer letter on internship update:", err);
        });
      } else {
        try {
          const { key } = await generateAndSaveOfferLetter(updated.id);
          updated.ofrLtrUrl = key;
        } catch (err) {
          console.warn("Could not regenerate offer letter on internship update:", err);
        }
      }
    }

    return Response.json(await formatInternship(updated));
  });
}

export async function DELETE(request: Request, { params }: Params) {
  return handle("Failed to delete internship", async () => {
    await requireUser(request, ["ADMIN"]);
    const { id } = await params;

    const existing = await prisma.internship.findUnique({ where: { id } });
    if (!existing) throw new HttpError(404, "Internship not found");

    await prisma.internship.delete({ where: { id } });
    return Response.json({ message: "Internship deleted successfully" });
  });
}
