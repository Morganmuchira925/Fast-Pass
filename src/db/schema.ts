import { relations, sql, type InferInsertModel, type InferSelectModel } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import {
  GATE_ACTIONS,
  PACKAGE_STATUSES,
  PASS_STATUSES,
  USER_ROLES,
  VERIFICATION_METHODS,
  VISITOR_TYPES,
} from "../lib/constants";

/* -------------------------------------------------------------------------- */
/*  Enums                                                                     */
/* -------------------------------------------------------------------------- */

export const userRoleEnum = pgEnum("user_role", USER_ROLES);
export const visitorTypeEnum = pgEnum("visitor_type", VISITOR_TYPES);
export const passStatusEnum = pgEnum("pass_status", PASS_STATUSES);
export const gateActionEnum = pgEnum("gate_action", GATE_ACTIONS);
export const verificationMethodEnum = pgEnum("verification_method", VERIFICATION_METHODS);
export const packageStatusEnum = pgEnum("package_status", PACKAGE_STATUSES);

const tz = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

/* -------------------------------------------------------------------------- */
/*  units                                                                     */
/* -------------------------------------------------------------------------- */

export const units = pgTable(
  "units",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    unitNumber: varchar("unit_number", { length: 20 }).notNull(),
    block: varchar("block", { length: 20 }).notNull().default(""),
    residentName: varchar("resident_name", { length: 120 }).notNull(),
    phone: varchar("phone", { length: 32 }),
    email: varchar("email", { length: 255 }),
    createdAt: tz("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("units_block_number_uq").on(t.block, t.unitNumber)],
);

/* -------------------------------------------------------------------------- */
/*  users                                                                     */
/* -------------------------------------------------------------------------- */

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 120 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    passwordHash: text("password_hash").notNull(),
    role: userRoleEnum("role").notNull(),
    unitId: uuid("unit_id").references(() => units.id, { onDelete: "set null" }),
    isActive: integer("is_active").notNull().default(1),
    createdAt: tz("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("users_email_uq").on(t.email),
    index("users_unit_idx").on(t.unitId),
    // A RESIDENT must always be tied to a unit.
    check("users_resident_has_unit", sql`${t.role} <> 'RESIDENT' OR ${t.unitId} IS NOT NULL`),
  ],
);

/* -------------------------------------------------------------------------- */
/*  vehicles (pre-registered resident vehicles)                               */
/* -------------------------------------------------------------------------- */

export const vehicles = pgTable(
  "vehicles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    unitId: uuid("unit_id")
      .notNull()
      .references(() => units.id, { onDelete: "cascade" }),
    /** Normalised: uppercase, A–Z0–9 only (e.g. "KDA123A"). See src/lib/anpr.ts in Phase 5. */
    plateNumber: varchar("plate_number", { length: 16 }).notNull(),
    makeModel: varchar("make_model", { length: 80 }),
    color: varchar("color", { length: 32 }),
    createdAt: tz("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("vehicles_plate_uq").on(t.plateNumber), index("vehicles_unit_idx").on(t.unitId)],
);

/* -------------------------------------------------------------------------- */
/*  passes                                                                    */
/* -------------------------------------------------------------------------- */

export const passes = pgTable(
  "passes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    unitId: uuid("unit_id")
      .notNull()
      .references(() => units.id, { onDelete: "cascade" }),
    createdByUserId: uuid("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
    visitorName: varchar("visitor_name", { length: 120 }).notNull(),
    visitorPhone: varchar("visitor_phone", { length: 32 }),
    visitorType: visitorTypeEnum("visitor_type").notNull().default("GUEST"),
    /** Normalised plate (optional). */
    vehiclePlate: varchar("vehicle_plate", { length: 16 }),
    /** 6-digit backup PIN. Unique among ACTIVE passes (partial index below) so PINs can be recycled. */
    pinCode: varchar("pin_code", { length: 6 }).notNull(),
    /** Signed token embedded in the QR code (HMAC-SHA256, see Phase 2). */
    qrToken: text("qr_token").notNull(),
    validFrom: tz("valid_from").notNull().defaultNow(),
    expiresAt: tz("expires_at").notNull(),
    maxUses: integer("max_uses").notNull().default(1),
    usedCount: integer("used_count").notNull().default(0),
    status: passStatusEnum("status").notNull().default("ACTIVE"),
    revokedAt: tz("revoked_at"),
    createdAt: tz("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("passes_qr_token_uq").on(t.qrToken),
    uniqueIndex("passes_active_pin_uq").on(t.pinCode).where(sql`${t.status} = 'ACTIVE'`),
    index("passes_unit_idx").on(t.unitId),
    index("passes_status_expiry_idx").on(t.status, t.expiresAt),
    index("passes_plate_idx").on(t.vehiclePlate),
    check("passes_pin_format", sql`${t.pinCode} ~ '^[0-9]{6}$'`),
    check("passes_window_valid", sql`${t.expiresAt} > ${t.validFrom}`),
    check("passes_uses_valid", sql`${t.maxUses} >= 1 AND ${t.usedCount} >= 0 AND ${t.usedCount} <= ${t.maxUses}`),
  ],
);

/* -------------------------------------------------------------------------- */
/*  gate_logs (append-only audit trail)                                       */
/* -------------------------------------------------------------------------- */

export const gateLogs = pgTable(
  "gate_logs",
  {
    /**
     * Client-generated UUID when logged offline. Re-sending the same event is
     * therefore idempotent (INSERT ... ON CONFLICT DO NOTHING) — the basis of safe reconciliation.
     */
    id: uuid("id").primaryKey().defaultRandom(),
    passId: uuid("pass_id").references(() => passes.id, { onDelete: "restrict" }),
    unitId: uuid("unit_id").references(() => units.id, { onDelete: "restrict" }),
    guardId: uuid("guard_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    action: gateActionEnum("action").notNull(),
    verificationMethod: verificationMethodEnum("verification_method").notNull(),
    capturedPlate: varchar("captured_plate", { length: 16 }),
    notes: text("notes"),
    /** When the event really happened (device clock; may be earlier than syncedAt if offline). */
    timestamp: tz("timestamp").notNull().defaultNow(),
    /** When the server received it. */
    syncedAt: tz("synced_at").notNull().defaultNow(),
  },
  (t) => [
    index("gate_logs_ts_idx").on(t.timestamp),
    index("gate_logs_pass_idx").on(t.passId),
    index("gate_logs_unit_idx").on(t.unitId, t.timestamp),
    index("gate_logs_guard_idx").on(t.guardId),
  ],
);

/* -------------------------------------------------------------------------- */
/*  packages                                                                  */
/* -------------------------------------------------------------------------- */

export const packages = pgTable(
  "packages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    unitId: uuid("unit_id")
      .notNull()
      .references(() => units.id, { onDelete: "cascade" }),
    courierName: varchar("courier_name", { length: 80 }).notNull(),
    trackingRef: varchar("tracking_ref", { length: 80 }),
    status: packageStatusEnum("status").notNull().default("AT_GATE"),
    loggedByGuardId: uuid("logged_by_guard_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    loggedAt: tz("logged_at").notNull().defaultNow(),
    collectedAt: tz("collected_at"),
  },
  (t) => [
    index("packages_unit_status_idx").on(t.unitId, t.status),
    check(
      "packages_collected_consistent",
      sql`(${t.status} = 'COLLECTED') = (${t.collectedAt} IS NOT NULL)`,
    ),
  ],
);

/* -------------------------------------------------------------------------- */
/*  Relations (for db.query.* relational API)                                 */
/* -------------------------------------------------------------------------- */

export const unitsRelations = relations(units, ({ many }) => ({
  users: many(users),
  vehicles: many(vehicles),
  passes: many(passes),
  gateLogs: many(gateLogs),
  packages: many(packages),
}));

export const usersRelations = relations(users, ({ one }) => ({
  unit: one(units, { fields: [users.unitId], references: [units.id] }),
}));

export const vehiclesRelations = relations(vehicles, ({ one }) => ({
  unit: one(units, { fields: [vehicles.unitId], references: [units.id] }),
}));

export const passesRelations = relations(passes, ({ one, many }) => ({
  unit: one(units, { fields: [passes.unitId], references: [units.id] }),
  createdBy: one(users, { fields: [passes.createdByUserId], references: [users.id] }),
  logs: many(gateLogs),
}));

export const gateLogsRelations = relations(gateLogs, ({ one }) => ({
  pass: one(passes, { fields: [gateLogs.passId], references: [passes.id] }),
  unit: one(units, { fields: [gateLogs.unitId], references: [units.id] }),
  guard: one(users, { fields: [gateLogs.guardId], references: [users.id] }),
}));

export const packagesRelations = relations(packages, ({ one }) => ({
  unit: one(units, { fields: [packages.unitId], references: [units.id] }),
  loggedBy: one(users, { fields: [packages.loggedByGuardId], references: [users.id] }),
}));

/* -------------------------------------------------------------------------- */
/*  Inferred types                                                            */
/* -------------------------------------------------------------------------- */

export type Unit = InferSelectModel<typeof units>;
export type NewUnit = InferInsertModel<typeof units>;
export type User = InferSelectModel<typeof users>;
export type NewUser = InferInsertModel<typeof users>;
export type Vehicle = InferSelectModel<typeof vehicles>;
export type NewVehicle = InferInsertModel<typeof vehicles>;
export type Pass = InferSelectModel<typeof passes>;
export type NewPass = InferInsertModel<typeof passes>;
export type GateLog = InferSelectModel<typeof gateLogs>;
export type NewGateLog = InferInsertModel<typeof gateLogs>;
export type PackageRow = InferSelectModel<typeof packages>;
export type NewPackageRow = InferInsertModel<typeof packages>;

export type UserRole = (typeof userRoleEnum.enumValues)[number];
export type VisitorType = (typeof visitorTypeEnum.enumValues)[number];
export type PassStatus = (typeof passStatusEnum.enumValues)[number];
export type GateAction = (typeof gateActionEnum.enumValues)[number];
export type VerificationMethod = (typeof verificationMethodEnum.enumValues)[number];
export type PackageStatus = (typeof packageStatusEnum.enumValues)[number];
