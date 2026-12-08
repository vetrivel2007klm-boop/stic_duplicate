import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle("Failed to activate internship", async () => {
    await requireUser(request, ["ADMIN"]);
    const { id } = await params;
    const updated = await prisma.internship.update({ where: { id }, data: { status: "ONGOING" } });
    return Response.json({
      message: "Internship activated",
      internship_id: id,
      state: "assigned",
      status: updated.status,
      activated_at: new Date().toISOString(),
    });
  });
}
