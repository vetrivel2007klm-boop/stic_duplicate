import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { handle, readJson } from "@/lib/server/http";
import { formatAttendance } from "@/lib/server/format";

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle("Failed to update night stay", async () => {
    await requireUser(request, ["ADMIN", "MENTOR"]);
    const { id } = await params;
    const body = await readJson(request);

    const updated = await prisma.attendance.update({
      where: { id },
      data: { isNightStay: Boolean(body.is_night_stay) },
    });
    return Response.json({ ...formatAttendance(updated), student: updated.studentId });
  });
}
