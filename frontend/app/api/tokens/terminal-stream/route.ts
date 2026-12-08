import { requireUser } from "@/lib/server/auth";
import { handle } from "@/lib/server/http";
import { subscribeTerminalEvents, type TerminalEventPayload } from "@/lib/server/tokens/terminalEvents";

export const dynamic = "force-dynamic";

// Server-sent events: scans from phones appear live on the desk screen. Read with fetch (not EventSource) so the auth header can be sent.
export async function GET(request: Request) {
  return handle("Failed to open terminal stream", async () => {
    await requireUser(request, ["ADMIN", "TOKEN", "COUNTER"]);
    const encoder = new TextEncoder();
    let unsubscribe: (() => void) | null = null;
    let heartbeat: ReturnType<typeof setInterval> | null = null;

    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(
          encoder.encode(`event: connected\ndata: ${JSON.stringify({ status: "connected", time: new Date().toISOString() })}\n\n`)
        );
        unsubscribe = subscribeTerminalEvents((payload: TerminalEventPayload) => {
          try {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
          } catch {
            /* stream closed */
          }
        });
        heartbeat = setInterval(() => {
          try {
            controller.enqueue(encoder.encode(`: ping\n\n`));
          } catch {
            if (heartbeat) clearInterval(heartbeat);
          }
        }, 15000);
      },
      cancel() {
        if (unsubscribe) unsubscribe();
        if (heartbeat) clearInterval(heartbeat);
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  });
}
