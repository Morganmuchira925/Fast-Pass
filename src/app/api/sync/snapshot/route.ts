import { and, asc, eq, gt, inArray, or } from "drizzle-orm";
import { db, passes, units, vehicles } from "@/db";
import { errorResponse } from "@/server/api";
import { getPassSecret } from "@/server/env";
import { getInsideInfo } from "@/server/services/gate";
import { requireSession } from "@/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Everything a guard device needs to keep working offline (consumed by src/lib/offline-sync.ts):
 *  - ACTIVE, unexpired passes PLUS any pass whose visitor is currently inside (so Exit works offline
 *    even after a single-use pass flipped to USED), each with its insideCount
 *  - all units, resident vehicles
 *  - the HMAC verification key
 *
 * SECURITY: offline QR verification with HMAC means the signing secret reaches guard devices.
 * It is only served to authenticated GUARD/ADMIN sessions over HTTPS and never cached (no-store).
 * If a device is lost, rotate PASS_SIGNING_SECRET. The client wipes its copy on sign-out.
 * (An Ed25519 public-key scheme would remove this trade-off.)
 */
export async function GET() {
  try {
    await requireSession(["GUARD", "ADMIN"]);
    const now = new Date();
    const inside = await getInsideInfo();
    const insideIds = [...inside.keys()];

    const [passRows, unitRows, vehicleRows] = await Promise.all([
      db
        .select({
          id: passes.id,
          unitId: passes.unitId,
          visitorName: passes.visitorName,
          visitorType: passes.visitorType,
          vehiclePlate: passes.vehiclePlate,
          pinCode: passes.pinCode,
          qrToken: passes.qrToken,
          validFrom: passes.validFrom,
          expiresAt: passes.expiresAt,
          maxUses: passes.maxUses,
          usedCount: passes.usedCount,
          status: passes.status,
        })
        .from(passes)
        .where(
          or(
            and(eq(passes.status, "ACTIVE"), gt(passes.expiresAt, now)),
            insideIds.length ? inArray(passes.id, insideIds) : undefined,
          ),
        ),
      db
        .select({ id: units.id, unitNumber: units.unitNumber, block: units.block, residentName: units.residentName })
        .from(units)
        .orderBy(asc(units.block), asc(units.unitNumber)),
      db
        .select({
          id: vehicles.id,
          unitId: vehicles.unitId,
          plateNumber: vehicles.plateNumber,
          makeModel: vehicles.makeModel,
          color: vehicles.color,
        })
        .from(vehicles),
    ]);

    return Response.json(
      {
        serverTime: now.toISOString(),
        verificationKey: getPassSecret(),
        units: unitRows,
        vehicles: vehicleRows,
        passes: passRows.map((p) => {
          const i = inside.get(p.id);
          return { ...p, insideCount: i?.count ?? 0, lastEntryAt: i?.lastEntryAt ?? null, lastPlate: i?.lastPlate ?? null };
        }),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return errorResponse(e);
  }
}
