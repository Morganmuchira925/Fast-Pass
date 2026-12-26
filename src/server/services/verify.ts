import "server-only";
import { desc, eq, sql } from "drizzle-orm";
import { db, passes, units, gateLogs } from "@/db";
import { verifyPassToken } from "@/lib/pass-crypto";
import { evaluatePass, type DenyReason, type VerificationState } from "@/lib/pass-status";
import type { VerificationResult } from "@/lib/verification-types";
import type { VerifyPassInput } from "@/lib/validation";
import { getPassSecret } from "../env";
import { expireStalePasses } from "./passes";

export type { VerificationResult };

const red = (reason: DenyReason): VerificationResult => ({ state: "RED", reason, warnings: [], insideCount: 0 });

export async function verifyPass(input: VerifyPassInput, nowMs = Date.now()): Promise<VerificationResult> {
  await expireStalePasses(new Date(nowMs));

  const base = db
    .select({ pass: passes, unit: units })
    .from(passes)
    .innerJoin(units, eq(units.id, passes.unitId));

  let row: Awaited<typeof base>[number] | undefined;

  if (input.qrToken) {
    const tok = await verifyPassToken(input.qrToken, getPassSecret(), nowMs);
    // Signature must be valid. Time failures fall through to the DB so we can still show *who*.
    if (!tok.ok && (tok.reason === "MALFORMED" || tok.reason === "BAD_SIGNATURE")) return red("INVALID_QR");
    const pid = tok.ok ? tok.payload.pid : tok.payload?.pid;
    if (!pid) return red("INVALID_QR");
    [row] = await base.where(eq(passes.id, pid)).limit(1);
    if (row && row.pass.qrToken !== input.qrToken.trim()) return red("INVALID_QR");
  } else if (input.pin) {
    // Prefer the ACTIVE pass for this PIN, otherwise the most recent one (for a helpful reason).
    [row] = await base
      .where(eq(passes.pinCode, input.pin))
      .orderBy(sql`(${passes.status} = 'ACTIVE') desc`, desc(passes.createdAt))
      .limit(1);
  }
  if (!row) return red("NOT_FOUND");

  const { pass, unit } = row;
  const ev = evaluatePass(pass, nowMs);

  const [counts] = await db
    .select({
      entries: sql<number>`count(*) filter (where ${gateLogs.action} = 'ENTRY')`.mapWith(Number),
      exits: sql<number>`count(*) filter (where ${gateLogs.action} = 'EXIT')`.mapWith(Number),
    })
    .from(gateLogs)
    .where(eq(gateLogs.passId, pass.id));

  return {
    state: ev.state,
    reason: ev.reason,
    warnings: ev.warnings,
    insideCount: Math.max(0, (counts?.entries ?? 0) - (counts?.exits ?? 0)),
    pass: {
      id: pass.id,
      visitorName: pass.visitorName,
      visitorType: pass.visitorType,
      vehiclePlate: pass.vehiclePlate,
      validFrom: pass.validFrom,
      expiresAt: pass.expiresAt,
      maxUses: pass.maxUses,
      usedCount: pass.usedCount,
      remainingUses: ev.remainingUses,
      status: pass.status,
    },
    unit: { id: unit.id, unitNumber: unit.unitNumber, block: unit.block, residentName: unit.residentName },
  };
}
