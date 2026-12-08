import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle, readJson, str } from "@/lib/server/http";
import { formatProject } from "@/lib/server/projects";
import { appCache } from "@/lib/server/tokens/cache";

export async function GET(request: Request) {
  return handle("Failed to fetch projects", async () => {
    await requireUser(request, ["ADMIN", "MENTOR"]);
    const payload = await appCache.get(
      "portal:projects:list",
      120,
      async () => {
        const projects = await prisma.project.findMany({
          include: {
            internships: {
              where: { user: { student: { isNot: null } } },
              select: { status: true },
            },
          },
          orderBy: { createdAt: "desc" },
        });
        return projects.map(formatProject);
      },
      ["portal:projects", "portal:internships", "portal:students"]
    );
    return Response.json(payload);
  });
}

export async function POST(request: Request) {
  return handle("Failed to create project", async () => {
    await requireUser(request, ["ADMIN"]);
    const body = await readJson(request);
    const name = (str(body.project_name) || str(body.name) || "").trim();
    if (!name) throw new HttpError(400, "Project name is required");

    const des = str(body.des)?.trim();
    const project = await prisma.project.create({
      data: {
        name,
        des: des || null,
        status: body.status === "COMPELETED" || body.project_status === false ? "COMPELETED" : "ONGOING",
      },
    });
    return Response.json(formatProject({ ...project, internships: [] }));
  });
}
