import "server-only";
import { and, desc, eq, gt, gte, inArray, isNotNull, lte, or, sql } from "drizzle-orm";
import { db, gateLogs, passes, units } from "@/db";
import { AppError } from "@/lib/errors";
import type { GateEventInput } from "@/lib/validation";
import type { GateEventResult, GateEventStatus } from "@/lib/verification-types";
import { publish } from "../events";

export type { GateEventResult, GateEventStatus };

class DuplicateRace extends Error {}

/**
 * Records one gate event, idempotently.
 *  - Same event id twice            -> DUPLICATE (nothing changes).
 *  - ENTRY consumes a use atomically; the pass must have been valid AT THE EVENT TIME.
 *  - If it can't be consumed:
 *      online  -> logged as DENIED (guard is told, nobody was admitted by this path)
 *      offline -> the entry physically happened, so it is logged as ENTRY with a CONFLICT note
 *                 and surfaced to admins; usedCount is not incremented.
 *  - EXIT never consumes uses and is allowed for any pass.
 */
export async function recordGateEvent(guardId: string, ev: GateEventInput): Promise<GateEventResult> {
  try {
    const result = await db.transaction(async (tx) => {
      const [existing] = await tx.select({ id: gateLogs.id }).from(gateLogs).where(eq(gateLogs.id, ev.id));
      if (existing) return { id: ev.id, status: "DUPLICATE" as const };

      let unitId = ev.unitId ?? null;
      let visitorName: string | null = null;
      if (ev.passId) {
        const [p] = await tx
          .select({ unitId: passes.unitId, visitorName: passes.visitorName })
          .from(passes)
          .where(eq(passes.id, ev.passId));
        if (!p) throw new AppError("NOT_FOUND", "Unknown pass.", 404);
        unitId = p.unitId;
        visitorName = p.visitorName;
      }

      let action = ev.action;
      let notes = ev.notes ?? null;
      let status: GateEventStatus = "RECORDED";
      let message: string | undefined;
      let usedCount: number | undefined;

      if (ev.action === "ENTRY" && ev.passId) {
        const ts = ev.timestamp;
        const [updated] = await tx
          .update(passes)
          .set({
            usedCount: sql`${passes.usedCount} + 1`,
            status: sql`CASE WHEN ${passes.usedCount} + 1 >= ${passes.maxUses} THEN 'USED'::pass_status ELSE ${passes.status} END`,
          })
          .where(
            and(
              eq(passes.id, ev.passId),
              sql`${passes.usedCount} < ${passes.maxUses}`,
              lte(passes.validFrom, ts),
              gte(passes.expiresAt, ts),
              or(
                inArray(passes.status, ["ACTIVE", "EXPIRED"]),
                // revoked AFTER this scan happened -> the scan was legitimate at the time
                and(eq(passes.status, "REVOKED"), gt(passes.revokedAt, ts)),
              ),
            ),
          )
          .returning({ usedCount: passes.usedCount });

        if (updated) {
          usedCount = updated.usedCount;
        } else if (ev.offline) {
          status = "CONFLICT";
          message = "Pass was already used up, revoked or invalid when this offline entry synced.";
          notes = `[SYNC CONFLICT] ${message}${notes ? " " + notes : ""}`;
        } else {
          action = "DENIED";
          status = "DENIED";
          message = "Pass is no longer valid for entry.";
          notes = `[AUTO-DENIED] ${message}${notes ? " " + notes : ""}`;
        }
      }

      const inserted = await tx
        .insert(gateLogs)
        .values({
          id: ev.id,
          passId: ev.passId ?? null,
          unitId,
          guardId,
          action,
          verificationMethod: ev.verificationMethod,
          capturedPlate: ev.capturedPlate ?? null,
          notes,
          timestamp: ev.timestamp,
        })
        .onConflictDoNothing({ target: gateLogs.id })
        .returning({ id: gateLogs.id });
      if (inserted.length === 0) throw new DuplicateRace(); // concurrent twin: roll back the increment

      return { id: ev.id, status, message, usedCount, unitId, visitorName, action };
    });

    if (result.status !== "DUPLICATE" && "unitId" in result) {
      void publish({
        type: "GATE_EVENT",
        unitId: result.unitId,
        data: {
          logId: result.id,
          action: result.action,
          status: result.status,
          visitorName: result.visitorName,
          passId: ev.passId ?? null,
          plate: ev.capturedPlate ?? null,
        },
      });
    }
    return { id: result.id, status: result.status, message: result.message, usedCount: result.usedCount };
  } catch (e) {
    if (e instanceof DuplicateRace) return { id: ev.id, status: "DUPLICATE" };
    throw e;
  }
}

/** passId -> how many entries exceed exits (last 31 days), plus last entry time and plate. */
async function insideGroups() {
  const since = new Date(Date.now() - 31 * 24 * 3600_000);
  const entries = sql`count(*) filter (where ${gateLogs.action} = 'ENTRY')`;
  const exits = sql`count(*) filter (where ${gateLogs.action} = 'EXIT')`;

  const rows = await db
    .select({
      passId: gateLogs.passId,
      count: sql<number>`${entries} - ${exits}`.mapWith(Number),
      lastEntryAt: sql<Date | null>`max(${gateLogs.timestamp}) filter (where ${gateLogs.action} = 'ENTRY')`.mapWith(
        (v) => (v ? new Date(v) : null),
      ),
      lastPlate: sql<string | null>`(array_agg(${gateLogs.capturedPlate} order by ${gateLogs.timestamp} desc) filter (where ${gateLogs.capturedPlate} is not null))[1]`,
    })
    .from(gateLogs)
    .where(and(isNotNull(gateLogs.passId), gte(gateLogs.timestamp, since)))
    .groupBy(gateLogs.passId)
    .having(sql`${entries} > ${exits}`);

  return rows.flatMap((r) => (r.passId ? [{ ...r, passId: r.passId }] : []));
}

export interface InsideInfo {
  count: number;
  lastEntryAt: Date | null;
  lastPlate: string | null;
}

/** Used by the offline snapshot so guard devices know who is currently inside. */
export async function getInsideInfo(): Promise<Map<string, InsideInfo>> {
  const groups = await insideGroups();
  return new Map(groups.map((g) => [g.passId, { count: g.count, lastEntryAt: g.lastEntryAt, lastPlate: g.lastPlate }]));
}

/** Visitors currently inside: passes with more ENTRY than EXIT logs (last 31 days). */
export async function listOnSite() {
  const groups = await insideGroups();
  const ids = groups.map((g) => g.passId);
  if (ids.length === 0) return [];

  const rows = await db
    .select({
      passId: passes.id,
      visitorName: passes.visitorName,
      visitorType: passes.visitorType,
      vehiclePlate: passes.vehiclePlate,
      unitNumber: units.unitNumber,
      block: units.block,
      residentName: units.residentName,
    })
    .from(passes)
    .innerJoin(units, eq(units.id, passes.unitId))
    .where(inArray(passes.id, ids));

  const byId = new Map(groups.map((g) => [g.passId, g]));
  return rows
    .map((r) => ({
      ...r,
      lastEntryAt: byId.get(r.passId)?.lastEntryAt ?? null,
      plate: byId.get(r.passId)?.lastPlate ?? r.vehiclePlate,
    }))
    .sort((a, b) => (b.lastEntryAt?.getTime() ?? 0) - (a.lastEntryAt?.getTime() ?? 0));
}

export async function listRecentGateLogs(limit = 50) {
  return db
    .select({
      id: gateLogs.id,
      action: gateLogs.action,
      verificationMethod: gateLogs.verificationMethod,
      capturedPlate: gateLogs.capturedPlate,
      notes: gateLogs.notes,
      timestamp: gateLogs.timestamp,
      visitorName: passes.visitorName,
      unitNumber: units.unitNumber,
      block: units.block,
    })
    .from(gateLogs)
    .leftJoin(passes, eq(passes.id, gateLogs.passId))
    .leftJoin(units, eq(units.id, gateLogs.unitId))
    .orderBy(desc(gateLogs.timestamp))
    .limit(limit);
}
