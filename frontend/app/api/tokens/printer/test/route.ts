import { requireUser } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { printTokenSlip } from "@/lib/server/tokens/thermalPrinter";
import { formatISTDateDMY, formatISTTime, getMealSession, getTodayISTDateString } from "@/lib/tokens/timeUtils";

export const dynamic = "force-dynamic";

/** Prints a diagnostic slip on the thermal printer attached to the machine running the server. */
export async function POST(request: Request) {
  return handle("Printer test failed", async () => {
    await requireUser(request, ["ADMIN", "TOKEN"]);
    const result = await printTokenSlip({
      tokenNumber: "TEST-001",
      studentId: "SIT23EC038",
      studentName: "Test Student",
      department: "Electronics and Communication Engineering",
      session: getMealSession(),
      dateText: formatISTDateDMY(getTodayISTDateString()),
      timeText: formatISTTime(),
      isTest: true,
    });
    return Response.json(result, { status: result.success ? 200 : 500 });
  });
}
