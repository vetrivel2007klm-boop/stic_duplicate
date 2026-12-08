import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle, readJson, str } from "@/lib/server/http";
import { formatProject } from "@/lib/server/projects";
import type { ProjectStatus } from "@prisma/client";

type Params = { params: Promise<{ id: string }> };

export async function PUT(request: Request, { params }: Params) {
  return handle("Failed to update project", async () => {
    await requireUser(request, ["ADMIN"]);
    const { id } = await params;
    const body = await readJson(request);

    const existing = await prisma.project.findUnique({ where: { id } });
    if (!existing) throw new HttpError(404, "Project not found");

    let status: ProjectStatus = existing.status;
    if (body.status === "ONGOING" || body.status === "COMPELETED") status = body.status;
    else if (body.project_status !== undefined) status = body.project_status ? "ONGOING" : "COMPELETED";

    const name = (str(body.project_name) || str(body.name))?.trim();
    const updated = await prisma.project.update({
      where: { id },
      data: {
        name: name || existing.name,
        des: body.des !== undefined ? (str(body.des) ?? null) : existing.des,
        status,
      },
      include: {
        internships: {
          where: { user: { student: { isNot: null } } },
          select: { status: true },
        },
      },
    });
    return Response.json(formatProject(updated));
  });
}

export async function DELETE(request: Request, { params }: Params) {
  return handle("Failed to delete project", async () => {
    await requireUser(request, ["ADMIN"]);
    const { id } = await params;
    await prisma.project.delete({ where: { id } });
    return Response.json({ message: "Project deleted successfully" });
  });
}
