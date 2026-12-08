import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { HttpError, handle, readJson, str } from "@/lib/server/http";
import { appCache } from "@/lib/server/tokens/cache";

// "Organizations" in the API are stored as colleges.
export async function GET(request: Request) {
  return handle("Failed to fetch organizations", async () => {
    await requireUser(request);
    const payload = await appCache.get(
      "portal:organizations",
      300,
      async () => {
        const colleges = await prisma.college.findMany({ orderBy: { collegeName: "asc" } });
        return colleges.map((c) => ({ id: c.id, collegename: c.collegeName }));
      },
      ["portal-read"]
    );
    return Response.json(payload);
  });
}

export async function POST(request: Request) {
  return handle("Failed to create organization", async () => {
    await requireUser(request, ["ADMIN"]);
    const body = await readJson(request);
    const name = (str(body.collegename) || str(body.name) || "").trim();
    if (!name) throw new HttpError(400, "College name is required");

    const college = await prisma.college.create({ data: { collegeName: name } });
    return Response.json({ id: college.id, collegename: college.collegeName }, { status: 201 });
  });
}
