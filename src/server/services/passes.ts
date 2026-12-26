import "server-only";
import { and, desc, eq, gt, lt, sql } from "drizzle-orm";
import { db, passes, gateLogs, type Pass } from "@/db";
import { isUniqueViolation } from "@/db/errors";
import { AppError } from "@/lib/errors";
import { generatePin } from "@/lib/pin";
import { signPassToken } from "@/lib/pass-crypto";
import type { CreatePassInput } from "@/lib/validation";
import { getPassSecret } from "../env";
import { publish } from "../events";
import type { Session } from "../session";

const MAX_ACTIVE_PASSES_PER_UNIT = 50;
const PIN_ATTEMPTS = 8;

export async function createPass(session: Session, input: CreatePassInput): Promise<Pass> {
  if (session.role !== "RESIDENT" || !session.unitId) {
    throw new AppError("FORBIDDEN", "Only residents can create passes.", 403);
  }
  const unitId = session.unitId;
  const now = new Date();

  const [active] = await db
    .select({ n: sql<number>`count(*)`.mapWith(Number) })
    .from(passes)
    .where(and(eq(passes.unitId, unitId), eq(passes.status, "ACTIVE"), gt(passes.expiresAt, now)));
  if ((active?.n ?? 0) >= MAX_ACTIVE_PASSES_PER_UNIT) {
    throw new AppError("RATE_LIMITED", "You have too many active passes. Revoke some first.", 429);
  }

  // A start time in the past (or clock skew) is clamped to "now".
  const validFrom = input.validFrom && input.validFrom > now ? input.validFrom : now;
  const secret = getPassSecret();

  for (let attempt = 0; attempt < PIN_ATTEMPTS; attempt++) {
    const id = crypto.randomUUID();
    const qrToken = await signPassToken(
      {
        pid: id,
        uid: unitId,
        nbf: Math.floor(validFrom.getTime() / 1000),
        exp: Math.floor(input.expiresAt.getTime() / 1000),
      },
      secret,
    );
    try {
      const [pass] = await db
        .insert(passes)
        .values({
          id,
          unitId,
          createdByUserId: session.userId,
          visitorName: input.visitorName,
          visitorPhone: input.visitorPhone ?? null,
          visitorType: input.visitorType,
          vehiclePlate: input.vehiclePlate ?? null,
          pinCode: generatePin(),
          qrToken,
          validFrom,
          expiresAt: input.expiresAt,
          maxUses: input.maxUses,
        })
        .returning();
      if (!pass) throw new Error("insert returned no row");
      void publish({
        type: "PASS_CREATED",
        unitId,
        data: { passId: pass.id, visitorName: pass.visitorName, visitorType: pass.visitorType },
      });
      return pass;
    } catch (e) {
      if (isUniqueViolation(e, "passes_active_pin_uq")) continue; // PIN collision → retry
      throw e;
    }
  }
  throw new AppError("CONFLICT", "Could not allocate a unique PIN. Please try again.", 409);
}

export async function revokePass(session: Session, passId: string): Promise<Pass> {
  if (session.role !== "RESIDENT" || !session.unitId) {
    throw new AppError("FORBIDDEN", "Only residents can revoke passes.", 403);
  }
  const [row] = await db
    .update(passes)
    .set({ status: "REVOKED", revokedAt: new Date() })
    .where(and(eq(passes.id, passId), eq(passes.unitId, session.unitId), eq(passes.status, "ACTIVE")))
    .returning();
  if (!row) throw new AppError("NOT_FOUND", "Pass not found or no longer active.", 404);
  void publish({ type: "PASS_REVOKED", unitId: row.unitId, data: { passId: row.id } });
  return row;
}

/** Lazily flips time-expired ACTIVE passes to EXPIRED (also run by the cron route). */
export async function expireStalePasses(now = new Date()): Promise<number> {
  const rows = await db
    .update(passes)
    .set({ status: "EXPIRED" })
    .where(and(eq(passes.status, "ACTIVE"), lt(passes.expiresAt, now)))
    .returning({ id: passes.id });
  return rows.length;
}

export async function listUnitPasses(session: Session, limit = 100): Promise<Pass[]> {
  if (!session.unitId) throw new AppError("FORBIDDEN", "No unit linked to this account.", 403);
  await expireStalePasses();
  return db
    .select()
    .from(passes)
    .where(eq(passes.unitId, session.unitId))
    .orderBy(desc(passes.createdAt))
    .limit(limit);
}

export async function listUnitLogs(session: Session, limit = 50) {
  if (!session.unitId) throw new AppError("FORBIDDEN", "No unit linked to this account.", 403);
  return db
    .select({
      id: gateLogs.id,
      action: gateLogs.action,
      verificationMethod: gateLogs.verificationMethod,
      capturedPlate: gateLogs.capturedPlate,
      notes: gateLogs.notes,
      timestamp: gateLogs.timestamp,
      visitorName: passes.visitorName,
      visitorType: passes.visitorType,
    })
    .from(gateLogs)
    .leftJoin(passes, eq(passes.id, gateLogs.passId))
    .where(eq(gateLogs.unitId, session.unitId))
    .orderBy(desc(gateLogs.timestamp))
    .limit(limit);
}

