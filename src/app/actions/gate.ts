"use server";

import { runAction, type ActionResult } from "@/lib/action-result";
import { gateEventSchema, verifyPassSchema } from "@/lib/validation";
import { recordGateEvent, type GateEventResult } from "@/server/services/gate";
import { verifyPass, type VerificationResult } from "@/server/services/verify";
import { requireSession } from "@/server/session";

const STAFF = ["GUARD", "ADMIN"] as const;

/** Online verification (offline mode verifies locally against IndexedDB in Phase 5). */
export async function verifyPassAction(input: unknown): Promise<ActionResult<VerificationResult>> {
  return runAction(async () => {
    await requireSession(STAFF);
    return verifyPass(verifyPassSchema.parse(input));
  });
}

/** Online "Log Entry / Exit / Denied". The client generates `id` (uuid) so retries are idempotent. */
export async function logGateEventAction(input: unknown): Promise<ActionResult<GateEventResult>> {
  return runAction(async () => {
    const session = await requireSession(STAFF);
    return recordGateEvent(session.userId, gateEventSchema.parse(input));
  });
}
