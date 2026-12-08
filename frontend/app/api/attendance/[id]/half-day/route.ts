import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { handle, readJson, str } from "@/lib/server/http";
import { formatAttendance } from "@/lib/server/format";

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle("Failed to update half day", async () => {
    await requireUser(request, ["ADMIN", "MENTOR"]);
    const { id } = await params;
    const body = await readJson(request);
    const checkOut = str(body.check_out);

    const updated = await prisma.attendance.update({
      where: { id },
      data: { isHalfDay: Boolean(body.is_half_day), checkOut: checkOut ? new Date(checkOut) : undefined },
    });
    return Response.json({ ...formatAttendance(updated), student: updated.studentId });
  });
}
