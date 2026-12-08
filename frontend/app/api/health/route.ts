import { prisma } from "@/lib/server/db";

// Always run at request time; backs Render and container health checks.
export const dynamic = "force-dynamic";

async function checkHealth() {
  const timestamp = new Date().toISOString();
  const startedAt = performance.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    const dbLatencyMs = Math.max(0, Math.round(performance.now() - startedAt));
    return {
      ok: true,
      body: {
        status: "ok",
        database: "connected",
        dbLatencyMs,
        uptime: Math.floor(process.uptime()),
        timestamp,
      },
    };
  } catch (error) {
    const dbLatencyMs = Math.max(0, Math.round(performance.now() - startedAt));
    console.error("Health check database probe failed:", error);
    return {
      ok: false,
      body: {
        status: "error",
        database: "disconnected",
        dbLatencyMs,
        timestamp,
      },
    };
  }
}

export async function GET() {
  const health = await checkHealth();
  return Response.json(health.body, {
    status: health.ok ? 200 : 503,
    headers: {
      "Cache-Control": "no-store",
      "X-Response-Time": `${health.body.dbLatencyMs}ms`,
    },
  });
}

export async function HEAD() {
  const health = await checkHealth();
  return new Response(null, {
    status: health.ok ? 200 : 503,
    headers: {
      "Cache-Control": "no-store",
      "X-Response-Time": `${health.body.dbLatencyMs}ms`,
    },
  });
}
