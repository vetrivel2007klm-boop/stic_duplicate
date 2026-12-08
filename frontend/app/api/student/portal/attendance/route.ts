import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { formatAttendance } from "@/lib/server/format";
import { appCache } from "@/lib/server/tokens/cache";

export async function GET(request: Request) {
  return handle("Failed to fetch student attendance", async () => {
    const user = await requireUser(request);
    const payload = await appCache.get(
      `portal:student:attendance:${user.id}`,
      60,
      async () => {
        const logs = await prisma.attendance.findMany({ where: { studentId: user.id }, orderBy: { date: "desc" } });
        return { attendance: logs.map(formatAttendance) };
      },
      ["portal:attendance"]
    );
    return Response.json(payload);
  });
}
