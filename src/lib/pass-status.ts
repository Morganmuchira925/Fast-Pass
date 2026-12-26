import { EXPIRING_SOON_MS, type PassStatus } from "./constants";

export type VerificationState = "GREEN" | "AMBER" | "RED";
export type DenyReason =
  | "NOT_FOUND"
  | "INVALID_QR"
  | "REVOKED"
  | "EXPIRED"
  | "NOT_YET_VALID"
  | "USES_EXHAUSTED";

type TimeLike = Date | string | number;

export interface PassLike {
  status: PassStatus;
  validFrom: TimeLike;
  expiresAt: TimeLike;
  maxUses: number;
  usedCount: number;
}

export interface Evaluation {
  state: VerificationState;
  reason?: DenyReason;
  warnings: string[];
  remainingUses: number;
  msToExpiry: number;
}

const toMs = (t: TimeLike) => (t instanceof Date ? t.getTime() : new Date(t).getTime());

export const DENY_MESSAGES: Record<DenyReason, string> = {
  NOT_FOUND: "No pass found",
  INVALID_QR: "Invalid or forged QR code",
  REVOKED: "Pass was revoked by the resident",
  EXPIRED: "Pass has expired",
  NOT_YET_VALID: "Pass is not valid yet",
  USES_EXHAUSTED: "Pass has no uses left",
};

/**
 * Pure function: same decision on the server and on an offline guard device.
 * It judges ENTRY eligibility. EXIT is allowed whenever the visitor is still inside
 * (see `insideCount` in the verification result) regardless of this state.
 */
export function evaluatePass(p: PassLike, nowMs: number = Date.now()): Evaluation {
  const from = toMs(p.validFrom);
  const to = toMs(p.expiresAt);
  const remainingUses = Math.max(0, p.maxUses - p.usedCount);
  const base = { remainingUses, msToExpiry: to - nowMs };
  const red = (reason: DenyReason): Evaluation => ({ state: "RED", reason, warnings: [], ...base });

  if (p.status === "REVOKED") return red("REVOKED");
  if (p.status === "USED" || remainingUses === 0) return red("USES_EXHAUSTED");
  if (p.status === "EXPIRED" || nowMs > to) return red("EXPIRED");
  if (nowMs < from) return red("NOT_YET_VALID");

  const warnings: string[] = [];
  if (p.maxUses === 1) warnings.push("Single-use pass");
  else if (remainingUses === 1) warnings.push("Last remaining use");
  if (base.msToExpiry <= EXPIRING_SOON_MS) {
    warnings.push(`Expires in ${Math.max(1, Math.ceil(base.msToExpiry / 60000))} min`);
  }
  return { state: warnings.length ? "AMBER" : "GREEN", warnings, ...base };
}
