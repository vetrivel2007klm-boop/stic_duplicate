import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle, readJson, str } from "@/lib/server/http";
import { appCache } from "@/lib/server/tokens/cache";

export async function GET(request: Request) {
  return handle("Failed to fetch departments", async () => {
    await requireUser(request);
    const payload = await appCache.get(
      "portal:departments",
      300,
      async () => {
        const departments = await prisma.department.findMany({ orderBy: { deptName: "asc" } });
        return departments.map((d) => ({ id: d.id, deptname: d.deptName }));
      },
      ["portal-read"]
    );
    return Response.json(payload);
  });
}

export async function POST(request: Request) {
  return handle("Failed to create department", async () => {
    await requireUser(request, ["ADMIN"]);
    const body = await readJson(request);
    const name = (str(body.deptname) || str(body.name) || "").trim();
    if (!name) throw new HttpError(400, "Department name is required");

    const department = await prisma.department.create({ data: { deptName: name } });
    return Response.json({ id: department.id, deptname: department.deptName }, { status: 201 });
  });
}
