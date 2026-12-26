import Dexie, { type EntityTable } from "dexie";
import type { PassStatus, VisitorType } from "./constants";
import type { ClientGateEvent } from "./verification-types";

/** A pass as cached on the guard device. Dates are epoch ms; counters include not-yet-synced local events. */
export interface CachedPass {
  id: string;
  unitId: string;
  visitorName: string;
  visitorType: VisitorType;
  vehiclePlate: string | null;
  pinCode: string;
  qrToken: string;
  validFrom: number;
  expiresAt: number;
  maxUses: number;
  usedCount: number;
  status: PassStatus;
  /** entries - exits (what the on-site list shows) */
  insideCount: number;
  lastEntryAt: number | null;
  lastPlate: string | null;
}

export interface CachedUnit {
  id: string;
  unitNumber: string;
  block: string;
  residentName: string;
}

export interface CachedVehicle {
  id: string;
  unitId: string;
  plateNumber: string;
  makeModel: string | null;
  color: string | null;
}

/** Gate event waiting to be uploaded. `id` doubles as the server-side idempotency key. */
export interface OutboxItem {
  id: string;
  event: ClientGateEvent;
  createdAt: number;
  attempts: number;
  lastError?: string;
}

/** Outcome the guard should know about: the server disagreed with what happened at the gate offline. */
export interface SyncIssue {
  id: string;
  status: "CONFLICT" | "DENIED" | "ERROR";
  message: string;
  label: string;
  at: number;
  /** 0 = unseen, 1 = acknowledged (numbers because booleans aren't indexable) */
  seen: 0 | 1;
}

export interface MetaRow {
  key: string;
  value: unknown;
}

export type GatehouseDB = Dexie & {
  passes: EntityTable<CachedPass, "id">;
  units: EntityTable<CachedUnit, "id">;
  vehicles: EntityTable<CachedVehicle, "id">;
  outbox: EntityTable<OutboxItem, "id">;
  issues: EntityTable<SyncIssue, "id">;
  meta: EntityTable<MetaRow, "key">;
};

let db: GatehouseDB | null = null;

/** Lazy so importing this module during SSR never touches IndexedDB. */
export function getDb(): GatehouseDB {
  if (!db) {
    const d = new Dexie("gatehouse") as GatehouseDB;
    d.version(1).stores({
      passes: "id, pinCode, qrToken, unitId, insideCount, vehiclePlate",
      units: "id",
      vehicles: "id, plateNumber, unitId",
      outbox: "id, createdAt",
      issues: "id, seen, at",
      meta: "key",
    });
    db = d;
  }
  return db;
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await getDb().meta.get(key))?.value as T | undefined;
}

/** Wipes everything on this device (sign-out on a shared tablet). Pending outbox items are lost too. */
export async function clearOfflineData(): Promise<void> {
  const d = getDb();
  await d.transaction("rw", [d.passes, d.units, d.vehicles, d.outbox, d.issues, d.meta], async () => {
    await Promise.all([d.passes.clear(), d.units.clear(), d.vehicles.clear(), d.outbox.clear(), d.issues.clear(), d.meta.clear()]);
  });
  if (typeof caches !== "undefined") {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.endsWith("-pages")).map((k) => caches.delete(k)));
  }
}
