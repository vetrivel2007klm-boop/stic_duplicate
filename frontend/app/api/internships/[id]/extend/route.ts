import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle, readJson, str } from "@/lib/server/http";
import { dateOnly } from "@/lib/server/format";
import { INTERNSHIP_LIST_INCLUDE, formatInternship } from "@/lib/server/internships";
import { calculateInternshipDays } from "@/lib/studentDisplay";

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle("Failed to extend internship", async () => {
    await requireUser(request, ["ADMIN"]);
    const { id } = await params;
    const endDateStr = str((await readJson(request)).end_date);
    if (!endDateStr) throw new HttpError(400, "end_date is required");

    const existing = await prisma.internship.findUnique({ where: { id } });
    if (!existing) throw new HttpError(404, "Internship not found");

    const prevEndStr = dateOnly(existing.endDate);
    if (prevEndStr && endDateStr <= prevEndStr) {
      throw new HttpError(
        400,
        `Cannot extend internship date. The new end date must be after the previous end date (${prevEndStr}).`
      );
    }

    const nextEnd = new Date(endDateStr);
    if (isNaN(nextEnd.getTime())) {
      throw new HttpError(400, "Invalid end_date format.");
    }

    const updated = await prisma.internship.update({
      where: { id },
      data: {
        endDate: nextEnd,
        durationDays: calculateInternshipDays(existing.startDate, nextEnd),
      },
      include: INTERNSHIP_LIST_INCLUDE,
    });
    return Response.json(await formatInternship(updated));
  });
}
