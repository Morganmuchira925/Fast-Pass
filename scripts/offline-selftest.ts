import "fake-indexeddb/auto";
import { signPassToken } from "../src/lib/pass-crypto";
import { clearOfflineData, getDb } from "../src/lib/offline-db";
import { enqueueEvent, flushOutbox, refreshCache, verifyOffline, OfflineCacheEmptyError } from "../src/lib/offline-sync";
import type { ClientGateEvent } from "../src/lib/verification-types";

let failed = 0;
const t = (name: string, ok: boolean, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  " + extra}`); if (!ok) failed++; };

const KEY = "offline-test-key";
const now = Date.now();
const sec = (ms: number) => Math.floor(ms / 1000);
const U1 = "11111111-1111-4111-8111-111111111111";
const P_MULTI = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const P_SINGLE = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const P_INSIDE = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const P_UNKNOWN = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

async function mkPass(id: string, over: Record<string, unknown> = {}) {
  const from = now - 3600_000, to = now + 3600_000;
  return {
    id, unitId: U1, visitorName: `Visitor ${id.slice(0, 2)}`, visitorType: "GUEST", vehiclePlate: null,
    pinCode: String(Math.floor(Math.random() * 900000) + 100000), qrToken: await signPassToken({ pid: id, uid: U1, nbf: sec(from), exp: sec(to) }, KEY),
    validFrom: new Date(from).toISOString(), expiresAt: new Date(to).toISOString(), maxUses: 3, usedCount: 0, status: "ACTIVE",
    insideCount: 0, lastEntryAt: null, lastPlate: null, ...over,
  };
}

// ---- fake server -------------------------------------------------------------------------
let snapshotPasses: Awaited<ReturnType<typeof mkPass>>[] = [];
let serverDown = false;
const received: string[] = [];
let syncBehaviour: (ev: ClientGateEvent) => { status: string; message?: string } = () => ({ status: "RECORDED" });

globalThis.fetch = (async (url: string, init?: RequestInit) => {
  if (serverDown) throw new TypeError("Failed to fetch");
  if (url === "/api/sync/snapshot") {
    return Response.json({
      serverTime: new Date().toISOString(), verificationKey: KEY,
      units: [{ id: U1, unitNumber: "A1", block: "A", residentName: "Amina" }],
      vehicles: [{ id: "v1", unitId: U1, plateNumber: "KDA123A", makeModel: "Prado", color: "White" }],
      passes: snapshotPasses,
    });
  }
  if (url === "/api/sync") {
    const { events } = JSON.parse(String(init?.body)) as { events: ClientGateEvent[] };
    if (events.some((e) => e.id === "bad-event")) return new Response("{}", { status: 400 });
    return Response.json({ results: events.map((e) => { received.push(e.id); return { id: e.id, ...syncBehaviour(e) }; }) });
  }
  return new Response("nope", { status: 404 });
}) as typeof fetch;

const ev = (over: Partial<ClientGateEvent>): ClientGateEvent => ({
  id: crypto.randomUUID(), passId: P_MULTI, action: "ENTRY", verificationMethod: "QR_SCAN",
  timestamp: new Date().toISOString(), offline: true, ...over,
});

(async () => {
  // 0. empty cache
  try { await verifyOffline({ pin: "123456" }); t("empty cache throws", false); } catch (e) { t("empty cache throws OfflineCacheEmptyError", e instanceof OfflineCacheEmptyError); }

  const multi = await mkPass(P_MULTI, { pinCode: "111111" });
  const single = await mkPass(P_SINGLE, { pinCode: "222222", maxUses: 1 });
  const inside = await mkPass(P_INSIDE, { pinCode: "333333", maxUses: 1, usedCount: 1, status: "USED", insideCount: 1, lastEntryAt: new Date(now - 600_000).toISOString() });
  snapshotPasses = [multi, single, inside];

  // 1. download
  t("refreshCache downloads", await refreshCache());
  const db = getDb();
  t("cache holds passes/units/vehicles", (await db.passes.count()) === 3 && (await db.units.count()) === 1 && (await db.vehicles.count()) === 1);

  // 2. verification
  const byPin = await verifyOffline({ pin: "111111" }, now);
  t("PIN → GREEN, offline flag, unit info", byPin.state === "GREEN" && byPin.offline === true && byPin.unit?.unitNumber === "A1");
  t("QR → GREEN", (await verifyOffline({ qrToken: multi.qrToken }, now)).state === "GREEN");
  t("unknown PIN → NOT_FOUND", (await verifyOffline({ pin: "999999" }, now)).reason === "NOT_FOUND");
  const forged = multi.qrToken.split(".")[0] + ".AAAA";
  t("forged QR → INVALID_QR", (await verifyOffline({ qrToken: forged }, now)).reason === "INVALID_QR");
  t("single-use → AMBER", (await verifyOffline({ pin: "222222" }, now)).state === "AMBER");
  const exhausted = await verifyOffline({ pin: "333333" }, now);
  t("used-up pass → RED but insideCount=1 (Exit possible)", exhausted.state === "RED" && exhausted.reason === "USES_EXHAUSTED" && exhausted.insideCount === 1);
  t("expired by time → RED EXPIRED", (await verifyOffline({ pin: "111111" }, now + 2 * 3600_000)).reason === "EXPIRED");

  const unknownTok = await signPassToken({ pid: P_UNKNOWN, uid: U1, nbf: sec(now - 1000), exp: sec(now + 3600_000) }, KEY);
  const unk = await verifyOffline({ qrToken: unknownTok }, now);
  t("genuine QR not in cache → AMBER w/ warning", unk.state === "AMBER" && unk.warnings.length > 0 && unk.unit?.unitNumber === "A1");
  const unkExp = await signPassToken({ pid: P_UNKNOWN, uid: U1, nbf: sec(now - 9000_000), exp: sec(now - 1000) }, KEY);
  t("genuine-but-expired QR not in cache → RED EXPIRED", (await verifyOffline({ qrToken: unkExp }, now)).reason === "EXPIRED");

  // 3. offline entries update local state
  const e1 = ev({ passId: P_SINGLE, verificationMethod: "PIN_ENTRY" });
  await enqueueEvent(e1);
  await enqueueEvent(e1); // retry of same intent
  t("enqueue is idempotent", (await db.outbox.count()) === 1 && (await db.passes.get(P_SINGLE))!.usedCount === 1);
  const again = await verifyOffline({ pin: "222222" }, now);
  t("single-use pass can't be reused offline", again.state === "RED" && again.reason === "USES_EXHAUSTED" && again.insideCount === 1);

  const eExit = ev({ passId: P_INSIDE, action: "EXIT", verificationMethod: "MANUAL_OVERRIDE" });
  await enqueueEvent(eExit);
  t("offline exit clears inside count", (await db.passes.get(P_INSIDE))!.insideCount === 0);
  await enqueueEvent(ev({ passId: P_MULTI })); // multi: 1 use

  // 4. refresh while events pending must not un-use passes
  await refreshCache();
  const afterRefresh = await db.passes.get(P_SINGLE);
  t("refresh re-applies pending effects", afterRefresh!.usedCount === 1 && afterRefresh!.status === "USED" && (await db.passes.get(P_MULTI))!.usedCount === 1 && (await db.passes.get(P_INSIDE))!.insideCount === 0);

  // 5. flush fails while server is down → items stay
  serverDown = true;
  let threw = false;
  try { await flushOutbox(); } catch { threw = true; }
  t("flush with server down throws and keeps queue", threw && (await db.outbox.count()) === 3);
  serverDown = false;

  // 6. flush succeeds, one conflict
  syncBehaviour = (e) => (e.id === e1.id ? { status: "CONFLICT", message: "Pass already used up" } : { status: "RECORDED" });
  const sum = await flushOutbox();
  t("flush empties outbox", sum !== null && sum.sent === 3 && sum.remaining === 0, JSON.stringify(sum));
  const issues = await db.issues.toArray();
  t("conflict surfaced as an issue", issues.length === 1 && issues[0]!.status === "CONFLICT" && issues[0]!.seen === 0 && issues[0]!.label.includes("Visitor"));
  t("events sent oldest-first", received.length === 3 && received[0] === e1.id, received.join(","));

  // 7. duplicate + error handling
  syncBehaviour = () => ({ status: "DUPLICATE" });
  await enqueueEvent(ev({ passId: P_MULTI }));
  await flushOutbox();
  t("DUPLICATE just clears", (await db.outbox.count()) === 0);

  syncBehaviour = () => ({ status: "ERROR", message: "Unknown pass." });
  const bad = ev({ passId: P_MULTI });
  await enqueueEvent(bad);
  await flushOutbox(); await flushOutbox();
  t("ERROR retried, still queued after 2 attempts", (await db.outbox.get(bad.id))?.attempts === 2);
  await flushOutbox();
  t("ERROR quarantined after 3 attempts", (await db.outbox.count()) === 0 && (await db.issues.get(bad.id))?.status === "ERROR");

  // 8. poison pill: one invalid event in a batch must not block the others
  syncBehaviour = () => ({ status: "RECORDED" });
  const good = ev({ passId: P_MULTI });
  await enqueueEvent(good);
  await db.outbox.add({ id: "bad-event", event: ev({ id: "bad-event" }), createdAt: Date.now(), attempts: 0 });
  await flushOutbox();
  t("poison pill isolated; good event delivered", (await db.outbox.count()) === 0 && (await db.issues.get("bad-event"))?.status === "ERROR" && received.includes(good.id));

  // 9. wipe on sign-out
  await clearOfflineData();
  t("clearOfflineData wipes the device", (await db.passes.count()) === 0 && (await db.meta.count()) === 0);

  console.log(failed ? `\n${failed} FAILED` : "\nAll offline checks passed");
  process.exit(failed ? 1 : 0);
})();
