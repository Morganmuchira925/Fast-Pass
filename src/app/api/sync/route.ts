import { errorResponse } from "@/server/api";
import { syncPayloadSchema } from "@/lib/validation";
import { recordGateEvent, type GateEventResult } from "@/server/services/gate";
import { AppError } from "@/lib/errors";
import { requireSession } from "@/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Offline outbox flush. Body: { events: GateEventInput[] }.
 * Events are applied oldest-first so that, when two guards scanned the same single-use pass
 * offline, the earliest scan wins and the later one is flagged CONFLICT.
 * Each event is independent: one failure never blocks the rest. Re-sending is always safe.
 */
export async function POST(req: Request) {
  try {
    const session = await requireSession(["GUARD", "ADMIN"]);
    const parsed = syncPayloadSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return Response.json({ error: "Invalid payload", issues: parsed.error.flatten() }, { status: 400 });
    }

    const events = [...parsed.data.events].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    const results: (GateEventResult | { id: string; status: "ERROR"; message: string })[] = [];
    for (const ev of events) {
      try {
        results.push(await recordGateEvent(session.userId, { ...ev, offline: true }));
      } catch (e) {
        const message = e instanceof AppError ? e.message : "Failed to record event";
        if (!(e instanceof AppError)) console.error(e);
        results.push({ id: ev.id, status: "ERROR", message });
      }
    }
    return Response.json({ results, serverTime: new Date().toISOString() });
  } catch (e) {
    return errorResponse(e);
  }
}
