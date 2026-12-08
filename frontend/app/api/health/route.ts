import { prisma } from "@/lib/server/db";

// Always run at request time; backs Render and container health checks.
export const dynamic = "force-dynamic";

async function checkHealth() {
  const timestamp = new Date().toISOString();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return {
      ok: true,
      body: {
        status: "ok",
        database: "connected",
        uptime: Math.floor(process.uptime()),
        timestamp,
      },
    };
  } catch (error) {
    console.error("Health check database probe failed:", error);
    return {
      ok: false,
      body: {
        status: "error",
        database: "disconnected",
        timestamp,
      },
    };
  }
}

export async function GET() {
  const health = await checkHealth();
  return Response.json(health.body, {
    status: health.ok ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function HEAD() {
  const health = await checkHealth();
  return new Response(null, {
    status: health.ok ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
