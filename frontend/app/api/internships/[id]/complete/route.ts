import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle("Failed to complete internship", async () => {
    await requireUser(request, ["ADMIN"]);
    const { id } = await params;
    const updated = await prisma.internship.update({ where: { id }, data: { status: "COMPELETED" } });
    return Response.json({ message: "Internship completed", internship_id: id, state: "Nil", status: updated.status });
  });
}
