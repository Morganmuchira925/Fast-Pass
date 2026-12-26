/**
 * Offline-first sync engine for the guard device.
 *
 *   server ──snapshot──▶ IndexedDB (passes, units, vehicles, verification key)
 *   guard  ──verify────▶ online: server action │ offline: verifyOffline() against IndexedDB
 *   guard  ──log───────▶ online: server action │ offline: enqueueEvent() into the outbox
 *   outbox ──/api/sync─▶ server (oldest first, idempotent by event id) → conflicts surfaced to the guard
 */
import { getDb, getMeta, type CachedPass, type OutboxItem } from "./offline-db";
import { verifyPassToken } from "./pass-crypto";
import { evaluatePass, type DenyReason } from "./pass-status";
import type { PassStatus, VisitorType } from "./constants";
import type { ClientGateEvent, VerificationResult } from "./verification-types";

/* ------------------------------------------------------------------ */
/*  Types & errors                                                     */
/* ------------------------------------------------------------------ */

export class OfflineCacheEmptyError extends Error {
  constructor() {
    super("No pass data has been downloaded to this device yet.");
  }
}
export class SyncAuthError extends Error {
  constructor() {
    super("Session expired");
  }
}

interface SnapshotPass {
  id: string;
  unitId: string;
  visitorName: string;
  visitorType: VisitorType;
  vehiclePlate: string | null;
  pinCode: string;
  qrToken: string;
  validFrom: string;
  expiresAt: string;
  maxUses: number;
  usedCount: number;
  status: PassStatus;
  insideCount: number;
  lastEntryAt: string | null;
  lastPlate: string | null;
}
interface Snapshot {
  serverTime: string;
  verificationKey: string;
  units: { id: string; unitNumber: string; block: string; residentName: string }[];
  vehicles: { id: string; unitId: string; plateNumber: string; makeModel: string | null; color: string | null }[];
  passes: SnapshotPass[];
}
interface SyncResultRow {
  id: string;
  status: "RECORDED" | "DUPLICATE" | "CONFLICT" | "DENIED" | "ERROR";
  message?: string;
  /** The server will never accept this event (e.g. HTTP 400) — quarantine now instead of retrying. */
  permanent?: boolean;
}

export interface FlushSummary {
  sent: number;
  issues: number;
  remaining: number;
}

const SNAPSHOT_URL = "/api/sync/snapshot";
const SYNC_URL = "/api/sync";
const HEALTH_URL = "/api/health";
const CHUNK = 100;
const MAX_ATTEMPTS = 3;
const CACHE_TTL_MS = 3 * 60_000;
const LOOP_MS = 10_000;

/* ------------------------------------------------------------------ */
/*  Reactive status store (consumed with useSyncExternalStore)         */
/* ------------------------------------------------------------------ */

export interface SyncState {
  /** navigator.onLine — only says "has a network interface" */
  browserOnline: boolean;
  /** our own probe: can we really reach the gate server? */
  reachable: boolean;
  syncing: boolean;
  lastCacheAt: number | null;
  lastFlushAt: number | null;
  lastError: string | null;
  authExpired: boolean;
}

let state: SyncState = {
  browserOnline: true,
  reachable: true,
  syncing: false,
  lastCacheAt: null,
  lastFlushAt: null,
  lastError: null,
  authExpired: false,
};
const listeners = new Set<() => void>();

function setState(patch: Partial<SyncState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}
export const getSyncState = () => state;
export const subscribeSync = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const isEffectivelyOnline = () => state.browserOnline && state.reachable;
/** Called by the API layer when a request fails so later calls go straight to the offline path. */
export const markUnreachable = () => setState({ reachable: false });

/* ------------------------------------------------------------------ */
/*  Locking                                                            */
/* ------------------------------------------------------------------ */

let localBusy = false;
/** One sync operation at a time, across tabs when Web Locks exist. Returns null if another run holds the lock. */
async function withLock<T>(fn: () => Promise<T>): Promise<T | null> {
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
  if (locks) {
    return (await locks.request("gatehouse-sync", { ifAvailable: true }, async (lock) => (lock ? fn() : null))) as T | null;
  }
  if (localBusy) return null;
  localBusy = true;
  try {
    return await fn();
  } finally {
    localBusy = false;
  }
}

/* ------------------------------------------------------------------ */
/*  Local effects of events (so offline state stays self-consistent)   */
/* ------------------------------------------------------------------ */

function applyEffect(p: CachedPass, ev: ClientGateEvent): void {
  const ts = new Date(ev.timestamp).getTime();
  if (ev.action === "ENTRY") {
    p.usedCount = Math.min(p.maxUses, p.usedCount + 1);
    p.insideCount += 1;
    p.lastEntryAt = ts;
    if (ev.capturedPlate) p.lastPlate = ev.capturedPlate;
    if (p.usedCount >= p.maxUses && p.status === "ACTIVE") p.status = "USED";
  } else if (ev.action === "EXIT") {
    p.insideCount = Math.max(0, p.insideCount - 1);
  }
}

/* ------------------------------------------------------------------ */
/*  Snapshot → IndexedDB                                               */
/* ------------------------------------------------------------------ */

const toCached = (p: SnapshotPass): CachedPass => ({
  id: p.id,
  unitId: p.unitId,
  visitorName: p.visitorName,
  visitorType: p.visitorType,
  vehiclePlate: p.vehiclePlate,
  pinCode: p.pinCode,
  qrToken: p.qrToken,
  validFrom: new Date(p.validFrom).getTime(),
  expiresAt: new Date(p.expiresAt).getTime(),
  maxUses: p.maxUses,
  usedCount: p.usedCount,
  status: p.status,
  insideCount: p.insideCount,
  lastEntryAt: p.lastEntryAt ? new Date(p.lastEntryAt).getTime() : null,
  lastPlate: p.lastPlate,
});

async function checkResponse(res: Response): Promise<void> {
  if (res.status === 401 || res.status === 403) throw new SyncAuthError();
}

async function refreshCacheUnlocked(fetchFn: typeof fetch): Promise<void> {
  const res = await fetchFn(SNAPSHOT_URL, { cache: "no-store", credentials: "same-origin" });
  await checkResponse(res);
  if (!res.ok) throw new Error(`Pass data download failed (${res.status})`);
  const snap = (await res.json()) as Snapshot;

  const db = getDb();
  await db.transaction("rw", [db.passes, db.units, db.vehicles, db.outbox, db.meta], async () => {
    const passes = snap.passes.map(toCached);
    const byId = new Map(passes.map((p) => [p.id, p]));

    // Re-apply events still waiting in the outbox: a refresh must never "un-use" a pass
    // the guard already admitted offline.
    const pending = (await db.outbox.toArray()).sort(
      (a, b) => new Date(a.event.timestamp).getTime() - new Date(b.event.timestamp).getTime(),
    );
    for (const item of pending) {
      const p = item.event.passId ? byId.get(item.event.passId) : undefined;
      if (p) applyEffect(p, item.event);
    }

    await Promise.all([db.passes.clear(), db.units.clear(), db.vehicles.clear()]);
    await Promise.all([db.passes.bulkPut(passes), db.units.bulkPut(snap.units), db.vehicles.bulkPut(snap.vehicles)]);
    await db.meta.bulkPut([
      { key: "verificationKey", value: snap.verificationKey },
      { key: "lastCacheAt", value: Date.now() },
      { key: "serverTime", value: snap.serverTime },
    ]);
  });
  setState({ lastCacheAt: Date.now() });
}

/** Downloads passes, units, vehicles and the verification key into IndexedDB. */
export async function refreshCache(fetchFn: typeof fetch = fetch): Promise<boolean> {
  const done = await withLock(() => refreshCacheUnlocked(fetchFn));
  return done !== null;
}

/* ------------------------------------------------------------------ */
/*  Offline verification                                               */
/* ------------------------------------------------------------------ */

const red = (reason: DenyReason): VerificationResult => ({
  state: "RED",
  reason,
  warnings: [],
  insideCount: 0,
  offline: true,
});

export async function verifyOffline(
  input: { qrToken: string } | { pin: string },
  nowMs = Date.now(),
): Promise<VerificationResult> {
  const db = getDb();
  const key = await getMeta<string>("verificationKey");
  if (!key) throw new OfflineCacheEmptyError();

  let pass: CachedPass | undefined;

  if ("qrToken" in input) {
    const token = input.qrToken.trim();
    const tok = await verifyPassToken(token, key, nowMs); // signature + nbf/exp, same code as the server
    if (!tok.ok && (tok.reason === "MALFORMED" || tok.reason === "BAD_SIGNATURE")) return red("INVALID_QR");
    const payload = tok.ok ? tok.payload : tok.payload;
    if (!payload) return red("INVALID_QR");

    pass = await db.passes.get(payload.pid);
    if (pass && pass.qrToken !== token) return red("INVALID_QR");

    if (!pass) {
      // Genuine signature, but issued after our last download (or already finished).
      if (!tok.ok) return red(tok.reason as DenyReason); // EXPIRED / NOT_YET_VALID
      const unit = await db.units.get(payload.uid);
      return {
        state: "AMBER",
        warnings: ["Not in offline data yet — QR is genuine but revocation can't be checked"],
        offline: true,
        insideCount: 0,
        pass: {
          id: payload.pid,
          visitorName: "Visitor (details unavailable offline)",
          visitorType: "GUEST",
          vehiclePlate: null,
          validFrom: new Date(payload.nbf * 1000),
          expiresAt: new Date(payload.exp * 1000),
          maxUses: 1,
          usedCount: 0,
          remainingUses: 1,
          status: "ACTIVE",
        },
        unit: unit ? { ...unit } : undefined,
      };
    }
  } else {
    const matches = await db.passes.where("pinCode").equals(input.pin).toArray();
    // Prefer an ACTIVE pass, otherwise the most recently valid one (for a helpful reason).
    pass = matches.sort((a, b) => Number(b.status === "ACTIVE") - Number(a.status === "ACTIVE") || b.expiresAt - a.expiresAt)[0];
    if (!pass) return red("NOT_FOUND");
  }

  const ev = evaluatePass(pass, nowMs);
  const unit = await db.units.get(pass.unitId);
  return {
    state: ev.state,
    reason: ev.reason,
    warnings: ev.warnings,
    offline: true,
    insideCount: pass.insideCount,
    pass: {
      id: pass.id,
      visitorName: pass.visitorName,
      visitorType: pass.visitorType,
      vehiclePlate: pass.vehiclePlate,
      validFrom: new Date(pass.validFrom),
      expiresAt: new Date(pass.expiresAt),
      maxUses: pass.maxUses,
      usedCount: pass.usedCount,
      remainingUses: ev.remainingUses,
      status: pass.status,
    },
    unit: unit ? { ...unit } : undefined,
  };
}

/* ------------------------------------------------------------------ */
/*  Outbox                                                             */
/* ------------------------------------------------------------------ */

/** Saves a gate event locally (and applies its effect to the cached pass). Idempotent by event id. */
export async function enqueueEvent(ev: ClientGateEvent): Promise<void> {
  const db = getDb();
  await db.transaction("rw", [db.outbox, db.passes], async () => {
    if (await db.outbox.get(ev.id)) return; // retry of the same intent — don't double-apply
    await db.outbox.add({ id: ev.id, event: { ...ev, offline: true }, createdAt: Date.now(), attempts: 0 });
    if (ev.passId) {
      const p = await db.passes.get(ev.passId);
      if (p) {
        applyEffect(p, ev);
        await db.passes.put(p);
      }
    }
  });
}

export const outboxCount = () => getDb().outbox.count();

async function recordIssue(item: OutboxItem, status: "CONFLICT" | "DENIED" | "ERROR", message: string) {
  const db = getDb();
  const pass = item.event.passId ? await db.passes.get(item.event.passId) : undefined;
  const what = `${item.event.action.toLowerCase()} ${pass ? `· ${pass.visitorName}` : item.event.capturedPlate ? `· ${item.event.capturedPlate}` : ""}`.trim();
  await db.issues.put({ id: item.id, status, message, label: what, at: Date.now(), seen: 0 });
}

async function postChunk(chunk: OutboxItem[], fetchFn: typeof fetch): Promise<Response> {
  return fetchFn(SYNC_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ events: chunk.map((i) => i.event) }),
  });
}

async function flushOutboxUnlocked(fetchFn: typeof fetch): Promise<FlushSummary> {
  const db = getDb();
  const all = (await db.outbox.toArray()).sort(
    (a, b) => new Date(a.event.timestamp).getTime() - new Date(b.event.timestamp).getTime(),
  );
  const summary: FlushSummary = { sent: 0, issues: 0, remaining: all.length };

  const apply = async (items: OutboxItem[], results: SyncResultRow[]) => {
    const byId = new Map(items.map((i) => [i.id, i]));
    for (const r of results) {
      const item = byId.get(r.id);
      if (!item) continue;
      if (r.status === "RECORDED" || r.status === "DUPLICATE") {
        await db.outbox.delete(item.id);
        summary.sent++;
      } else if (r.status === "CONFLICT" || r.status === "DENIED") {
        await db.outbox.delete(item.id); // the server stored it (flagged) — the guard just needs to know
        await recordIssue(item, r.status, r.message ?? "The server disagreed with this entry.");
        summary.sent++;
        summary.issues++;
      } else {
        const attempts = item.attempts + 1;
        if (r.permanent || attempts >= MAX_ATTEMPTS) {
          await db.outbox.delete(item.id); // quarantine: don't let one bad event block the queue forever
          await recordIssue(item, "ERROR", r.message ?? "Could not be saved on the server.");
          summary.issues++;
        } else {
          await db.outbox.update(item.id, { attempts, lastError: r.message });
        }
      }
    }
  };

  for (let i = 0; i < all.length; i += CHUNK) {
    const chunk = all.slice(i, i + CHUNK);
    const res = await postChunk(chunk, fetchFn);
    await checkResponse(res);

    if (res.status === 400 && chunk.length > 1) {
      // One malformed event rejects the whole batch — retry one by one to isolate it.
      for (const single of chunk) {
        const r1 = await postChunk([single], fetchFn);
        await checkResponse(r1);
        if (r1.ok) await apply([single], ((await r1.json()) as { results: SyncResultRow[] }).results);
        else await apply([single], [{ id: single.id, status: "ERROR", permanent: r1.status === 400, message: `Rejected by server (${r1.status})` }]);
      }
      continue;
    }
    if (res.status === 400) {
      await apply(chunk, [{ id: chunk[0]!.id, status: "ERROR", permanent: true, message: "Rejected by server (invalid event)" }]);
      continue;
    }
    if (!res.ok) throw new Error(`Sync failed (${res.status})`);
    await apply(chunk, ((await res.json()) as { results: SyncResultRow[] }).results);
  }

  summary.remaining = await db.outbox.count();
  if (summary.sent > 0) setState({ lastFlushAt: Date.now() });
  return summary;
}

/**
 * Uploads the outbox (oldest first). Safe to call repeatedly: events carry client ids, the server
 * ignores ones it has seen, and network failures simply leave items queued.
 */
export async function flushOutbox(fetchFn: typeof fetch = fetch): Promise<FlushSummary | null> {
  return withLock(() => flushOutboxUnlocked(fetchFn));
}

/* ------------------------------------------------------------------ */
/*  Engine: probe, loop, listeners                                     */
/* ------------------------------------------------------------------ */

async function probe(): Promise<boolean> {
  try {
    const res = await fetch(HEALTH_URL, { cache: "no-store", signal: AbortSignal.timeout(4000) });
    return res.ok;
  } catch {
    return false;
  }
}

let runner: ((opts?: { force?: boolean }) => Promise<void>) | null = null;

/** Ask the engine to sync soon (e.g. after a live event says passes changed). */
export function requestSync(opts?: { force?: boolean }): Promise<void> {
  return runner ? runner(opts) : Promise.resolve();
}

export function startSyncEngine(): () => void {
  if (typeof window === "undefined") return () => {};
  let stopped = false;
  setState({ browserOnline: navigator.onLine });
  void getMeta<number>("lastCacheAt").then((t) => t && !stopped && setState({ lastCacheAt: t }));

  const run = async (opts?: { force?: boolean }) => {
    if (stopped) return;
    if (!navigator.onLine) return setState({ browserOnline: false, reachable: false });
    setState({ browserOnline: true });

    const reachable = await probe();
    setState({ reachable });
    if (!reachable || stopped) return;

    setState({ syncing: true });
    try {
      const pending = await outboxCount();
      if (pending > 0) await flushOutbox();
      const stale = !state.lastCacheAt || Date.now() - state.lastCacheAt > CACHE_TTL_MS;
      if (opts?.force || pending > 0 || stale) await refreshCache();
      setState({ lastError: null, authExpired: false });
    } catch (e) {
      if (e instanceof SyncAuthError) setState({ authExpired: true, lastError: "Session expired — sign in again to sync" });
      else setState({ lastError: e instanceof Error ? e.message : "Sync failed" });
    } finally {
      setState({ syncing: false });
    }
  };
  runner = run;

  const onOnline = () => void run({ force: true });
  const onOffline = () => setState({ browserOnline: false, reachable: false });
  const onVisible = () => !document.hidden && void run();
  window.addEventListener("online", onOnline);
  window.addEventListener("offline", onOffline);
  document.addEventListener("visibilitychange", onVisible);
  const timer = setInterval(() => void run(), LOOP_MS);
  void run({ force: true });

  return () => {
    stopped = true;
    runner = null;
    clearInterval(timer);
    window.removeEventListener("online", onOnline);
    window.removeEventListener("offline", onOffline);
    document.removeEventListener("visibilitychange", onVisible);
  };
}
