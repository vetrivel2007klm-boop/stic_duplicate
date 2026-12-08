import type { NextRequest } from "next/server";
import { prisma } from "@/lib/server/db";
import { requireUser } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";

export async function GET(request: NextRequest) {
  return handle("Search failed", async () => {
    await requireUser(request, ["ADMIN", "MENTOR"]);
    const query = (request.nextUrl.searchParams.get("q") || "").trim();
    if (!query) return Response.json([]);

    const students = await prisma.student.findMany({
      where: {
        OR: [
          { name: { contains: query, mode: "insensitive" } },
          { regNo: { contains: query, mode: "insensitive" } },
          { idNo: { contains: query, mode: "insensitive" } },
        ],
      },
      take: 20,
    });
    return Response.json(students.map((s) => ({ id: s.userId, sid: s.sid, name: s.name, regno: s.regNo })));
  });
}
