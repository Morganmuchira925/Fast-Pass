import { matchPlate, type PlateMatch } from "./anpr";
import { getDb, getMeta, type CachedUnit } from "./offline-db";

export interface EnrichedMatch {
  match: PlateMatch;
  unit: CachedUnit | null;
}

/**
 * Matches against the on-device cache (the same data offline verification uses), so ANPR works
 * identically online and offline. `cacheEmpty` tells the UI the device has never downloaded data.
 */
export async function matchPlateFromCache(
  plate: string,
  nowMs = Date.now(),
): Promise<{ matches: EnrichedMatch[]; cacheEmpty: boolean }> {
  const db = getDb();
  const [vehicles, passes, units, lastCacheAt] = await Promise.all([
    db.vehicles.toArray(),
    db.passes.filter((p) => p.vehiclePlate !== null).toArray(),
    db.units.toArray(),
    getMeta<number>("lastCacheAt"),
  ]);
  const unitById = new Map(units.map((u) => [u.id, u]));
  const matches = matchPlate(plate, { vehicles, passes }, nowMs).map((match) => ({
    match,
    unit: unitById.get(match.kind === "PASS" ? match.pass.unitId : match.vehicle.unitId) ?? null,
  }));
  return { matches, cacheEmpty: lastCacheAt === undefined };
}
