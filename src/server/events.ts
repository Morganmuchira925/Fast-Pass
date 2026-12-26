import "server-only";
import { queryClient } from "@/db";

const CHANNEL = "gate_events";

export type GateEventMessage = {
  type: "GATE_EVENT" | "PASS_CREATED" | "PASS_REVOKED" | "PACKAGE_LOGGED" | "PACKAGE_COLLECTED";
  unitId: string | null;
  at: string;
  data: Record<string, unknown>;
};

/** Fire-and-forget: a failed notification must never fail the gate operation. */
export async function publish(msg: Omit<GateEventMessage, "at">): Promise<void> {
  try {
    await queryClient.notify(CHANNEL, JSON.stringify({ ...msg, at: new Date().toISOString() }));
  } catch (e) {
    console.error("publish failed", e);
  }
}

/**
 * Subscribes via Postgres LISTEN (works across server instances).
 * NOTE: LISTEN needs a direct (non-pooled / session-mode) connection. On a transaction-pooled
 * URL this throws and the /api/events route tells the client to fall back to polling.
 */
export async function subscribe(handler: (m: GateEventMessage) => void): Promise<() => Promise<void>> {
  const meta = await queryClient.listen(CHANNEL, (payload) => {
    try {
      handler(JSON.parse(payload) as GateEventMessage);
    } catch {
      /* ignore malformed payloads */
    }
  });
  return () => meta.unlisten();
}
