import { createHmac } from "node:crypto";
import { signPassToken, verifyPassToken } from "../src/lib/pass-crypto";
import { evaluatePass } from "../src/lib/pass-status";
import { generatePin } from "../src/lib/pin";
import { normalizePlate } from "../src/lib/plate";
import { editDistance, extractPlateCandidates, matchPlate, readPlate, ScriptedOcr, searchPlate } from "../src/lib/anpr";
import { squareGuideRect } from "../src/lib/anpr-capture";
import { createPassSchema, gateEventSchema, logPackageSchema, verifyPassSchema } from "../src/lib/validation";

let failed = 0;
const t = (name: string, ok: boolean) => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}`); if (!ok) failed++; };
const S = "test-secret";
const now = Date.now();
const sec = (ms: number) => Math.floor(ms / 1000);

(async () => {
  const p = { pid: "p1", uid: "u1", nbf: sec(now - 1000), exp: sec(now + 3600_000) };
  const tok = await signPassToken(p, S);
  t("valid token verifies", (await verifyPassToken(tok, S, now)).ok);
  t("wrong secret rejected", (await verifyPassToken(tok, "other", now)).ok === false);
  const [b, s] = tok.split(".");
  const forged = Buffer.from(JSON.stringify({ ...p, exp: p.exp + 99999 })).toString("base64url") + "." + s;
  const fr = await verifyPassToken(forged, S, now);
  t("tampered payload rejected", !fr.ok && fr.reason === "BAD_SIGNATURE");
  const ex = await verifyPassToken(tok, S, now + 2 * 3600_000);
  t("expired token reports EXPIRED", !ex.ok && ex.reason === "EXPIRED");
  t("garbage is MALFORMED", (await verifyPassToken("abc", S, now)) .ok === false);

  // Phase-1 seed signer (node createHmac) must be accepted by the Web Crypto verifier
  const body = Buffer.from(JSON.stringify(p)).toString("base64url");
  const seedTok = `${body}.${createHmac("sha256", S).update(body).digest().toString("base64url")}`;
  t("seed-format token verifies", (await verifyPassToken(seedTok, S, now)).ok);

  const base = { validFrom: new Date(now - 1000), expiresAt: new Date(now + 3600_000), maxUses: 4, usedCount: 0, status: "ACTIVE" as const };
  t("GREEN multi-use", evaluatePass(base, now).state === "GREEN");
  t("AMBER single-use", evaluatePass({ ...base, maxUses: 1 }, now).state === "AMBER");
  t("AMBER expiring soon", evaluatePass({ ...base, expiresAt: new Date(now + 10 * 60_000) }, now).state === "AMBER");
  t("RED revoked", evaluatePass({ ...base, status: "REVOKED" }, now).reason === "REVOKED");
  t("RED exhausted", evaluatePass({ ...base, usedCount: 4 }, now).reason === "USES_EXHAUSTED");
  t("RED expired", evaluatePass({ ...base, expiresAt: new Date(now - 1) }, now).reason === "EXPIRED");
  t("RED not yet valid", evaluatePass({ ...base, validFrom: new Date(now + 1000) }, now).reason === "NOT_YET_VALID");

  t("pin is 6 digits x1000", Array.from({ length: 1000 }, generatePin).every((x) => /^\d{6}$/.test(x)));
  t("plate normalises", normalizePlate(" kda 123-a ") === "KDA123A");

  const ok = createPassSchema.safeParse({ visitorName: "Kev", visitorType: "GUEST", vehiclePlate: "kda 111-x", visitorPhone: "", expiresAt: new Date(now + 3600_000).toISOString() });
  t("createPass parses + normalises plate", ok.success && ok.data.vehiclePlate === "KDA111X" && ok.data.visitorPhone === undefined && ok.data.maxUses === 1);
  t("createPass rejects past expiry", !createPassSchema.safeParse({ visitorName: "Kev", visitorType: "GUEST", expiresAt: new Date(now - 1000).toISOString() }).success);
  t("createPass rejects >31 days", !createPassSchema.safeParse({ visitorName: "Kev", visitorType: "GUEST", expiresAt: new Date(now + 40 * 864e5).toISOString() }).success);
  t("verify needs exactly one of qr/pin", !verifyPassSchema.safeParse({}).success && !verifyPassSchema.safeParse({ pin: "123456", qrToken: "x".repeat(30) }).success && verifyPassSchema.safeParse({ pin: "123456" }).success);
  const id = crypto.randomUUID();
  t("ENTRY w/o pass rejected", !gateEventSchema.safeParse({ id, action: "ENTRY", verificationMethod: "QR_SCAN", timestamp: new Date().toISOString() }).success);
  t("ENTRY with pass accepted", gateEventSchema.safeParse({ id, passId: crypto.randomUUID(), action: "ENTRY", verificationMethod: "PIN_ENTRY", timestamp: new Date().toISOString() }).success);

  // ---- ANPR ----
  const top = (raw: string) => extractPlateCandidates(raw, 90)[0]?.plate;
  t("ANPR: clean read", top("KDA 123A") === "KDA123A");
  t("ANPR: noisy line", top("  |KDA-123A.\n") === "KDA123A");
  t("ANPR: fixes 0→O / 5→S in letter slots", top("KD0123A") === "KDO123A" || top("K0A123A") === "KOA123A");
  t("ANPR: fixes O→0 / B→8 in digit slots", top("KDAI2BA") === "KDA128A" || top("KDAO23A") === "KDA023A");
  t("ANPR: finds plate inside junk", top("XX KCZ456B YY") === "KCZ456B");
  t("ANPR: legacy 6-char format", extractPlateCandidates("KAA123", 90)[0]?.format === "KE_LEGACY");
  t("ANPR: modern beats legacy", extractPlateCandidates("KDA123A", 90)[0]?.format === "KE_MODERN");
  t("ANPR: non-Kenyan kept as OTHER", extractPlateCandidates("ZZ9876", 80)[0]?.format === "OTHER");
  t("ANPR: garbage → none", extractPlateCandidates("!!", 80).length === 0);
  t("ANPR: two-row rear plate (KDA / 123A)", top("KDA\n123A") === "KDA123A" && top("KDA \n 123 A\n") === "KDA123A");
  t("ANPR: two-row plate with OCR slips", top("KDA\nI23A") === "KDA123A");
  // photo search: whole photo finds nothing useful, tiles disagree on one character → the majority reading wins
  const photo = await searchPlate(
    new ScriptedOcr([
      { text: "TOYOTA", confidence: 80 },
      { text: "KDA\n123F", confidence: 70 },
      { text: "", confidence: 0 },
      { text: "KDA\n123A", confidence: 65 },
      { text: "KDA\n123A", confidence: 66 },
    ]),
    Array.from({ length: 5 }, () => ({ image: null as never, layout: "block" as const })),
  );
  t("searchPlate: majority reading beats a one-off OCR slip", photo.candidates[0]?.plate === "KDA123A" && photo.candidates[0]?.support === 2 && photo.candidates.some((c) => c.plate === "KDA123F"));
  const early = new ScriptedOcr([{ text: "KDA 123A", confidence: 90 }, { text: "SHOULD NOT BE READ", confidence: 90 }]);
  const earlyRead = await searchPlate(early, Array.from({ length: 3 }, () => ({ image: null as never, layout: "sparse" as const })));
  t("searchPlate: stops after a clear whole-photo read", earlyRead.candidates[0]?.plate === "KDA123A");
  t("editDistance", editDistance("KDA123A", "KDA128A") === 1 && editDistance("a", "a") === 0);

  const refData = {
    vehicles: [{ id: "v1", unitId: "u1", plateNumber: "KDA123A", makeModel: "Prado", color: "White" }],
    passes: [
      { id: "p1", unitId: "u2", visitorName: "Kev", vehiclePlate: "KCZ456B", status: "ACTIVE" as const, validFrom: now - 1000, expiresAt: now + 3600_000, maxUses: 2, usedCount: 0, insideCount: 0 },
      { id: "p2", unitId: "u2", visitorName: "Old", vehiclePlate: "KBX999Z", status: "REVOKED" as const, validFrom: now - 1000, expiresAt: now + 3600_000, maxUses: 2, usedCount: 0, insideCount: 0 },
    ],
  };
  const m1 = matchPlate("kda 123a", refData, now);
  t("match: resident vehicle exact", m1.length === 1 && m1[0]!.kind === "RESIDENT_VEHICLE" && m1[0]!.exact);
  const m2 = matchPlate("KCZ456B", refData, now);
  t("match: pass exact + evaluation", m2[0]!.kind === "PASS" && m2[0]!.exact && m2[0]!.kind === "PASS" && m2[0]!.evaluation.state === "GREEN");
  const m3 = matchPlate("KDA128A", refData, now);
  t("match: one-edit fuzzy flagged not exact", m3.length === 1 && !m3[0]!.exact && m3[0]!.distance === 1);
  t("match: two edits → no match", matchPlate("KDA188A", refData, now).length === 0);
  t("match: revoked pass → RED evaluation", (matchPlate("KBX999Z", refData, now)[0] as { evaluation: { state: string } }).evaluation.state === "RED");
  t("match: short plates never fuzzy", matchPlate("KD12", refData, now).length === 0);
  const read = await readPlate(new ScriptedOcr([{ text: "k d a 1 2 3 a\n", confidence: 71 }]), null as never, "block");
  const readUp = await readPlate(new ScriptedOcr([{ text: "WELCOME\nKCZ\n456B\nTOYOTA", confidence: 60 }]), null as never, "sparse");
  t("readPlate sparse upload finds a two-row plate among other text", readUp.candidates[0]?.plate === "KCZ456B");
  t("readPlate via ScriptedOcr", read.candidates[0]?.plate === "KDA123A" && read.ocrConfidence === 71);
  const sqLand = squareGuideRect(1280, 720);
  const sqPort = squareGuideRect(720, 1280);
  t("squareGuideRect stays inside frame in landscape and portrait", sqLand.size === 504 && sqLand.x >= 0 && sqLand.y >= 0 && sqLand.x + sqLand.size <= 1280 && sqLand.y + sqLand.size <= 720 && sqPort.size === 504 && sqPort.x >= 0 && sqPort.y >= 0 && sqPort.x + sqPort.size <= 720 && sqPort.y + sqPort.size <= 1280);
  t("gate event: ANPR without pass but with plate ok", gateEventSchema.safeParse({ id, unitId: crypto.randomUUID(), action: "ENTRY", verificationMethod: "ANPR", capturedPlate: "KDA123A", timestamp: new Date().toISOString() }).success);
  t("gate event: ANPR without plate rejected", !gateEventSchema.safeParse({ id, unitId: crypto.randomUUID(), action: "ENTRY", verificationMethod: "ANPR", timestamp: new Date().toISOString() }).success);

  // ---- regression: clients send null (not undefined) for "no note / no plate" ----
  const evBase = { id: crypto.randomUUID(), passId: crypto.randomUUID(), unitId: crypto.randomUUID(), action: "ENTRY", verificationMethod: "QR_SCAN", timestamp: new Date().toISOString(), offline: false };
  const nullish = gateEventSchema.safeParse({ ...evBase, notes: null, capturedPlate: null });
  t("gate event accepts notes:null and capturedPlate:null", nullish.success && nullish.data.notes === undefined && nullish.data.capturedPlate === undefined);
  t("gate event still trims/keeps real notes", (() => { const r = gateEventSchema.safeParse({ ...evBase, notes: "  hello ", capturedPlate: "kda 123a" }); return r.success && r.data.notes === "hello" && r.data.capturedPlate === "KDA123A"; })());
  t("package schema accepts trackingRef:null", logPackageSchema.safeParse({ unitId: crypto.randomUUID(), courierName: "DHL", trackingRef: null }).success);

  console.log(failed ? `\n${failed} FAILED` : "\nAll checks passed");
  process.exit(failed ? 1 : 0);
})();