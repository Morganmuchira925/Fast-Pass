import "server-only";
import { and, asc, desc, eq } from "drizzle-orm";
import { db, gateLogs, packages, units } from "@/db";
import { AppError } from "@/lib/errors";
import type { LogPackageInput } from "@/lib/validation";
import { publish } from "../events";
import type { Session } from "../session";

export async function logPackage(guardId: string, input: LogPackageInput) {
  const row = await db.transaction(async (tx) => {
    const [unit] = await tx.select({ id: units.id }).from(units).where(eq(units.id, input.unitId));
    if (!unit) throw new AppError("NOT_FOUND", "Unit not found.", 404);

    const [pkg] = await tx
      .insert(packages)
      .values({
        unitId: input.unitId,
        courierName: input.courierName,
        trackingRef: input.trackingRef ?? null,
        loggedByGuardId: guardId,
      })
      .returning();
    if (!pkg) throw new Error("insert returned no row");

    await tx.insert(gateLogs).values({
      passId: input.passId ?? null,
      unitId: input.unitId,
      guardId,
      action: "PACKAGE_DROPPED",
      verificationMethod: input.verificationMethod,
      notes: `${input.courierName}${input.trackingRef ? ` · ${input.trackingRef}` : ""}`,
    });
    return pkg;
  });
  void publish({
    type: "PACKAGE_LOGGED",
    unitId: row.unitId,
    data: { packageId: row.id, courierName: row.courierName },
  });
  return row;
}

export async function collectPackage(packageId: string) {
  const [row] = await db
    .update(packages)
    .set({ status: "COLLECTED", collectedAt: new Date() })
    .where(and(eq(packages.id, packageId), eq(packages.status, "AT_GATE")))
    .returning();
  if (!row) throw new AppError("NOT_FOUND", "Package not found or already collected.", 404);
  void publish({ type: "PACKAGE_COLLECTED", unitId: row.unitId, data: { packageId: row.id } });
  return row;
}

export async function listUnitPackages(session: Session, limit = 50) {
  if (!session.unitId) throw new AppError("FORBIDDEN", "No unit linked to this account.", 403);
  return db
    .select()
    .from(packages)
    .where(eq(packages.unitId, session.unitId))
    .orderBy(asc(packages.status), desc(packages.loggedAt)) // AT_GATE sorts first
    .limit(limit);
}

export async function listPackagesAtGate() {
  return db
    .select({
      id: packages.id,
      courierName: packages.courierName,
      trackingRef: packages.trackingRef,
      loggedAt: packages.loggedAt,
      unitNumber: units.unitNumber,
      block: units.block,
      residentName: units.residentName,
    })
    .from(packages)
    .innerJoin(units, eq(units.id, packages.unitId))
    .where(eq(packages.status, "AT_GATE"))
    .orderBy(desc(packages.loggedAt));
}
