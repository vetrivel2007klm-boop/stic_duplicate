import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { formatAttendance } from "@/lib/server/format";
import { appCache } from "@/lib/server/tokens/cache";

export async function GET(request: Request, { params }: { params: Promise<{ date: string }> }) {
  return handle("Failed to fetch attendance logs", async () => {
    await requireUser(request, ["ADMIN", "MENTOR"]);
    const { date } = await params;

    const payload = await appCache.get(
      `portal:attendance:date:${date}`,
      60,
      async () => {
        const records = await prisma.attendance.findMany({
          where: { date: new Date(date) },
          include: { user: { include: { student: true } } },
        });

        return records.map((record) => ({
          ...formatAttendance(record),
          student: record.studentId,
          student_name: record.user.student?.name || "Unknown",
          regno: record.user.student?.regNo || "",
        }));
      },
      ["portal:attendance", "portal:students"]
    );

    return Response.json(payload);
  });
}
