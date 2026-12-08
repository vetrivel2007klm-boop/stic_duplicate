import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { formatAttendance } from "@/lib/server/format";

export async function GET(request: Request) {
  return handle("Failed to fetch student attendance", async () => {
    const user = await requireUser(request);
    const logs = await prisma.attendance.findMany({ where: { studentId: user.id }, orderBy: { date: "desc" } });
    return Response.json({ attendance: logs.map(formatAttendance) });
  });
}
