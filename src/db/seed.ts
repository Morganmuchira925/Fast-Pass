import { createHmac, randomInt } from "node:crypto";
import { sql } from "drizzle-orm";
import { db, queryClient, units, users, vehicles, passes, gateLogs, packages } from "./index";
import type { NewPass, VisitorType, PassStatus } from "./schema";
import { hashPassword } from "../lib/password";

if (process.env.NODE_ENV === "production") {
  throw new Error("Refusing to seed in production.");
}

const SECRET = process.env.PASS_SIGNING_SECRET;
if (!SECRET) throw new Error("PASS_SIGNING_SECRET is not set.");

/* ------------------------------ helpers ---------------------------------- */

const b64url = (buf: Buffer | string) => Buffer.from(buf).toString("base64url");

/**
 * Seed-local token signer. Format: base64url(payload).base64url(HMAC-SHA256).
 * Phase 2 moves this into src/lib/pass-crypto.ts (shared with the offline verifier)
 * using the exact same format, so these seeded tokens stay valid.
 */
function signToken(payload: { pid: string; uid: string; nbf: number; exp: number }): string {
  const body = b64url(JSON.stringify(payload));
  const sig = createHmac("sha256", SECRET!).update(body).digest();
  return `${body}.${b64url(sig)}`;
}

const usedPins = new Set<string>();
function uniquePin(): string {
  for (;;) {
    const pin = String(randomInt(0, 1_000_000)).padStart(6, "0");
    if (!usedPins.has(pin)) {
      usedPins.add(pin);
      return pin;
    }
  }
}

const H = 60 * 60 * 1000;
const now = Date.now();
const at = (offsetMs: number) => new Date(now + offsetMs);

/* -------------------------------- seed ----------------------------------- */

async function main() {
  console.log("🌱 Resetting tables…");
  await db.execute(
    sql`TRUNCATE gate_logs, packages, passes, vehicles, users, units RESTART IDENTITY CASCADE`,
  );

  /* Units */
  const unitRows = await db
    .insert(units)
    .values([
      { block: "A", unitNumber: "A1", residentName: "Amina Wanjiru", phone: "+254712000001", email: "amina@example.com" },
      { block: "A", unitNumber: "A2", residentName: "Brian Otieno", phone: "+254712000002", email: "brian@example.com" },
      { block: "B", unitNumber: "B1", residentName: "Cynthia Mwangi", phone: "+254712000003", email: "cynthia@example.com" },
      { block: "B", unitNumber: "B2", residentName: "David Kiprop", phone: "+254712000004", email: "david@example.com" },
      { block: "C", unitNumber: "C1", residentName: "Esther Njeri", phone: "+254712000005", email: "esther@example.com" },
      { block: "C", unitNumber: "C2", residentName: "Farouk Hassan", phone: "+254712000006", email: "farouk@example.com" },
    ])
    .returning();
  const unit = (n: string) => {
    const u = unitRows.find((x) => x.unitNumber === n);
    if (!u) throw new Error(`Unit ${n} missing`);
    return u;
  };

  /* Users */
  const pw = hashPassword("Password123!");
  const userRows = await db
    .insert(users)
    .values([
      { name: "Estate Admin", email: "admin@gatehouse.test", passwordHash: pw, role: "ADMIN" },
      { name: "Guard Peter", email: "peter.guard@gatehouse.test", passwordHash: pw, role: "GUARD" },
      { name: "Guard Grace", email: "grace.guard@gatehouse.test", passwordHash: pw, role: "GUARD" },
      { name: "Amina Wanjiru", email: "amina@example.com", passwordHash: pw, role: "RESIDENT", unitId: unit("A1").id },
      { name: "Brian Otieno", email: "brian@example.com", passwordHash: pw, role: "RESIDENT", unitId: unit("A2").id },
      { name: "Cynthia Mwangi", email: "cynthia@example.com", passwordHash: pw, role: "RESIDENT", unitId: unit("B1").id },
    ])
    .returning();
  const user = (email: string) => {
    const u = userRows.find((x) => x.email === email);
    if (!u) throw new Error(`User ${email} missing`);
    return u;
  };
  const peter = user("peter.guard@gatehouse.test");
  const amina = user("amina@example.com");
  const brian = user("brian@example.com");

  /* Resident vehicles */
  await db.insert(vehicles).values([
    { unitId: unit("A1").id, plateNumber: "KDA123A", makeModel: "Toyota Prado", color: "White" },
    { unitId: unit("A2").id, plateNumber: "KCZ456B", makeModel: "Mazda CX-5", color: "Grey" },
    { unitId: unit("B1").id, plateNumber: "KDG789C", makeModel: "Subaru Forester", color: "Blue" },
    { unitId: unit("B2").id, plateNumber: "KBX321D", makeModel: "Honda Fit", color: "Red" },
    { unitId: unit("C1").id, plateNumber: "KDD654E", makeModel: "Nissan X-Trail", color: "Black" },
  ]);

  /* Passes */
  type Spec = {
    unitNo: string;
    creator: { id: string };
    name: string;
    phone?: string;
    type: VisitorType;
    plate?: string;
    from: number;
    to: number;
    maxUses: number;
    usedCount?: number;
    status?: PassStatus;
    revoked?: boolean;
  };

  const specs: Spec[] = [
    { unitNo: "A1", creator: amina, name: "Kevin Mutua (guest)", phone: "+254722111001", type: "GUEST", plate: "KDH111X", from: -1 * H, to: 10 * H, maxUses: 4 },
    { unitNo: "A1", creator: amina, name: "Jumia Rider", phone: "+254722111002", type: "DELIVERY", from: -0.25 * H, to: 1.75 * H, maxUses: 1 },
    { unitNo: "A2", creator: brian, name: "Joseph Kamau (plumber)", phone: "+254722111003", type: "CONTRACTOR", plate: "KCP222Y", from: -2 * H, to: 72 * H, maxUses: 10, usedCount: 2 },
    { unitNo: "A2", creator: brian, name: "Glovo Rider", type: "DELIVERY", from: -0.5 * H, to: 1.5 * H, maxUses: 1 },
    { unitNo: "B1", creator: amina, name: "Mary Achieng (guest)", phone: "+254722111004", type: "GUEST", from: 1 * H, to: 6 * H, maxUses: 2 },
    // Terminal states, for UI/state testing
    { unitNo: "A1", creator: amina, name: "Old Delivery", type: "DELIVERY", from: -30 * H, to: -28 * H, maxUses: 1, status: "EXPIRED" },
    { unitNo: "A2", creator: brian, name: "Revoked Guest", type: "GUEST", from: -3 * H, to: 5 * H, maxUses: 1, status: "REVOKED", revoked: true },
    { unitNo: "A1", creator: amina, name: "Used-up Courier", type: "DELIVERY", from: -4 * H, to: 2 * H, maxUses: 1, usedCount: 1, status: "USED" },
  ];

  const passValues: NewPass[] = specs.map((s) => {
    const id = crypto.randomUUID();
    const validFrom = at(s.from);
    const expiresAt = at(s.to);
    return {
      id,
      unitId: unit(s.unitNo).id,
      createdByUserId: s.creator.id,
      visitorName: s.name,
      visitorPhone: s.phone ?? null,
      visitorType: s.type,
      vehiclePlate: s.plate ?? null,
      pinCode: uniquePin(),
      qrToken: signToken({
        pid: id,
        uid: unit(s.unitNo).id,
        nbf: Math.floor(validFrom.getTime() / 1000),
        exp: Math.floor(expiresAt.getTime() / 1000),
      }),
      validFrom,
      expiresAt,
      maxUses: s.maxUses,
      usedCount: s.usedCount ?? 0,
      status: s.status ?? "ACTIVE",
      revokedAt: s.revoked ? at(-1 * H) : null,
    };
  });
  const passRows = await db.insert(passes).values(passValues).returning();

  /* A few historic gate logs (contractor already entered twice) */
  const contractor = passRows.find((p) => p.visitorName.startsWith("Joseph"));
  if (contractor) {
    await db.insert(gateLogs).values([
      { passId: contractor.id, unitId: contractor.unitId, guardId: peter.id, action: "ENTRY", verificationMethod: "QR_SCAN", capturedPlate: "KCP222Y", timestamp: at(-2 * H) },
      { passId: contractor.id, unitId: contractor.unitId, guardId: peter.id, action: "EXIT", verificationMethod: "QR_SCAN", capturedPlate: "KCP222Y", timestamp: at(-1 * H) },
    ]);
  }

  /* Packages at the gate */
  await db.insert(packages).values([
    { unitId: unit("A1").id, courierName: "DHL", trackingRef: "DHL-77310-KE", loggedByGuardId: peter.id },
    { unitId: unit("B2").id, courierName: "Jumia", trackingRef: "JMA-889120", loggedByGuardId: peter.id },
    { unitId: unit("A2").id, courierName: "Sendy", status: "COLLECTED", loggedByGuardId: peter.id, loggedAt: at(-6 * H), collectedAt: at(-5 * H) },
  ]);

  console.log("✅ Seed complete.\n");
  console.log("Logins (password for all: Password123!)");
  console.log("  admin    admin@gatehouse.test");
  console.log("  guard    peter.guard@gatehouse.test");
  console.log("  resident amina@example.com (A1)\n");
  console.log("Sample ACTIVE pass PINs:");
  for (const p of passRows.filter((x) => x.status === "ACTIVE")) {
    console.log(`  ${p.pinCode}  ${p.visitorType.padEnd(10)} ${p.visitorName}`);
  }

  await queryClient.end();
}

main().catch(async (err) => {
  console.error(err);
  await queryClient.end();
  process.exit(1);
});
