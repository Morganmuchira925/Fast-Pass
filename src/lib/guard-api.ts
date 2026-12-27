import { logGateEventAction, verifyPassAction } from "@/app/actions/gate";
import { describeFieldErrors, type ActionResult } from "./action-result";
import {
  enqueueEvent,
  flushOutbox,
  isEffectivelyOnline,
  markUnreachable,
  OfflineCacheEmptyError,
  outboxCount,
  requestSync,
  verifyOffline,
} from "./offline-sync";
import type { ClientGateEvent, GateEventResult, VerificationResult } from "./verification-types";

export type VerifyInput = { qrToken: string } | { pin: string };

/** Replace the generic "fix the highlighted fields" with the actual field and reason. */
function explain<T>(res: ActionResult<T>): ActionResult<T> {
  if (res.ok) return res;
  const detail = describeFieldErrors(res.fieldErrors);
  return detail ? { ...res, error: `Couldn't save — ${detail}` } : res;
}

const VERIFY_TIMEOUT_MS = 5000;
const LOG_TIMEOUT_MS = 8000;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    p.then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e)),
    );
  });
}

/** Push anything queued before we talk to the server, so the server never sees events out of order. */
async function settleOutbox(): Promise<void> {
  try {
    if ((await outboxCount()) > 0) await withTimeout(flushOutbox(), 3000);
  } catch {
    /* still offline-ish; the engine will retry */
  }
}

/**
 * Online-first, offline-capable verification.
 * Server action when the gate server is reachable; on network failure/timeout (or when we already
 * know we're offline) the decision is made locally from IndexedDB with the same rules.
 */
export async function verify(input: VerifyInput): Promise<ActionResult<VerificationResult>> {
  if (isEffectivelyOnline()) {
    try {
      await settleOutbox();
      return explain(await withTimeout(verifyPassAction(input), VERIFY_TIMEOUT_MS));
    } catch {
      markUnreachable();
    }
  }
  try {
    return { ok: true, data: await verifyOffline(input) };
  } catch (e) {
    if (e instanceof OfflineCacheEmptyError) {
      return { ok: false, error: "Offline and no pass data on this device yet. Connect once to download it." };
    }
    return { ok: false, error: "Offline check failed." };
  }
}

/**
 * Logs a gate event. Online → server (idempotent by event id). Offline or failed → local outbox,
 * uploaded automatically later. Either way the guard gets an immediate answer.
 */
export async function logEvent(ev: ClientGateEvent): Promise<ActionResult<GateEventResult>> {
  if (isEffectivelyOnline()) {
    try {
      await settleOutbox();
      return explain(await withTimeout(logGateEventAction({ offline: false, ...ev }), LOG_TIMEOUT_MS));
    } catch {
      // The request may still have reached the server — that's fine, the same id is deduplicated on sync.
      markUnreachable();
    }
  }
  try {
    await enqueueEvent(ev);
    void requestSync();
    return {
      ok: true,
      data: { id: ev.id, status: "RECORDED", queued: true, message: "Saved on this device — will sync when online." },
    };
  } catch {
    return { ok: false, error: "Could not save the event on this device." };
  }
}