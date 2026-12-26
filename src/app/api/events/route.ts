import { getSession } from "@/server/session";
import { subscribe, type GateEventMessage } from "@/server/events";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Server-Sent Events stream of gate activity.
 * Guards/admins see everything; residents only see events for their own unit.
 * Event names: "ready", "gate" (data = GateEventMessage), "unsupported" (client should poll).
 */
export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return new Response("Unauthorized", { status: 401 });

  const canSee = (m: GateEventMessage) => session.role !== "RESIDENT" || m.unitId === session.unitId;
  const enc = new TextEncoder();
  let unsubscribe: (() => Promise<void>) | undefined;
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let closed = false;

  const stream = new ReadableStream({
    async start(controller) {
      const write = (chunk: string) => {
        if (!closed) controller.enqueue(enc.encode(chunk));
      };
      const send = (event: string, data: unknown) => write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      const cleanup = async () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        await unsubscribe?.().catch(() => {});
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      };
      req.signal.addEventListener("abort", () => void cleanup());

      write("retry: 3000\n\n");
      try {
        unsubscribe = await subscribe((m) => canSee(m) && send("gate", m));
      } catch (e) {
        console.error("SSE subscribe failed (pooled connection?)", e);
        send("unsupported", { reason: "LISTEN not available; use polling" });
        await cleanup();
        return;
      }
      send("ready", { at: new Date().toISOString() });
      heartbeat = setInterval(() => write(": ping\n\n"), 25_000);
    },
    async cancel() {
      closed = true;
      clearInterval(heartbeat);
      await unsubscribe?.().catch(() => {});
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
}
