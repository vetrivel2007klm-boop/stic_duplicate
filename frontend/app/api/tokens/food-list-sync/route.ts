import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { normalizeDepartmentName } from "@/lib/tokens/departmentUtils";
import { getTodayISTDateString } from "@/lib/tokens/timeUtils";

export const dynamic = "force-dynamic";

// Cheap polling endpoint so open food-list screens pick up entries added from a phone: returns the full list only when its size changed.
export async function GET(request: Request) {
  return handle("Failed to sync food list", async () => {
    await requireUser(request, ["ADMIN", "TOKEN", "COUNTER"]);
    const params = new URL(request.url).searchParams;
    const date = params.get("date") || getTodayISTDateString();
    const knownCountParam = params.get("knownCount");
    const knownCount = knownCountParam !== null ? Number.parseInt(knownCountParam, 10) : -1;

    const currentCount = await prisma.dailyFoodEligibility.count({ where: { date } });
    if (knownCount >= 0 && currentCount === knownCount) {
      return Response.json({ changed: false, date, count: currentCount });
    }

    const [listRecord, eligibilities] = await Promise.all([
      prisma.dailyFoodList.findUnique({ where: { date }, select: { status: true, finalizedBy: true, finalizedAt: true } }),
      prisma.dailyFoodEligibility.findMany({
        where: { date },
        include: { student: true },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const entries = eligibilities.map((e) => {
      const isIntern = e.student.category === "Intern" || e.student.courseType === "Intern" || e.studentId.startsWith("INT-");
      return {
        studentId: e.studentId,
        studentName: e.student.name || e.studentId,
        category: isIntern ? "Intern" : "Student",
        department: isIntern
          ? e.student.startupName || e.student.department || "Startup Intern"
          : normalizeDepartmentName(e.student.department),
        startupName: isIntern ? e.student.startupName || e.student.department : undefined,
        year: e.student.year || 0,
        addedBy: e.addedBy || "Staff",
        status: e.status || "Eligible",
      };
    });

    return Response.json({
      changed: true,
      date,
      count: currentCount,
      status: listRecord?.status === "Finalized" ? "Finalized" : "Draft",
      finalizedBy: listRecord?.finalizedBy || null,
      finalizedAt: listRecord?.finalizedAt ? listRecord.finalizedAt.toLocaleString("en-IN") : null,
      entries,
    });
  });
}
