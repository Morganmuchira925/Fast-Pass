import { z } from "zod";
import {
  GATE_ACTIONS,
  MAX_PASS_WINDOW_MS,
  VERIFICATION_METHODS,
  VISITOR_TYPES,
} from "./constants";
import { normalizePlate } from "./plate";

/** Forms send "" and API clients send null for "nothing" — treat all of them as absent. */
const blankToUndef = (v: string | null | undefined) => (v && v.length > 0 ? v : undefined);

const optionalText = (max: number) =>
  z.string().trim().max(max).nullish().transform(blankToUndef);

const phone = z
  .string()
  .trim()
  .nullish()
  .transform(blankToUndef)
  .pipe(z.string().regex(/^\+?[0-9 ()-]{7,20}$/, "Enter a valid phone number").optional());

/** Accepts messy input ("kda 123-a"), outputs normalised plate or undefined. */
const plate = z
  .string()
  .trim()
  .max(24)
  .nullish()
  .transform((v) => blankToUndef(normalizePlate(v)))
  .pipe(z.string().min(2, "Plate too short").max(16, "Plate too long").optional());

const pin = z.string().regex(/^\d{6}$/, "PIN must be 6 digits");
const uuid = z.string().uuid();

/* ------------------------------- passes ---------------------------------- */

export const createPassSchema = z
  .object({
    visitorName: z.string().trim().min(2, "Enter the visitor's name").max(120),
    visitorPhone: phone,
    visitorType: z.enum(VISITOR_TYPES),
    vehiclePlate: plate,
    validFrom: z.coerce.date().optional(),
    expiresAt: z.coerce.date(),
    maxUses: z.coerce.number().int().min(1).max(50).default(1),
  })
  .superRefine((v, ctx) => {
    const now = Date.now();
    const from = v.validFrom?.getTime() ?? now;
    if (v.expiresAt.getTime() <= now) {
      ctx.addIssue({ code: "custom", path: ["expiresAt"], message: "Expiry must be in the future" });
    }
    if (v.expiresAt.getTime() <= from) {
      ctx.addIssue({ code: "custom", path: ["expiresAt"], message: "Expiry must be after the start time" });
    }
    if (v.expiresAt.getTime() - from > MAX_PASS_WINDOW_MS) {
      ctx.addIssue({ code: "custom", path: ["expiresAt"], message: "A pass can be valid for at most 31 days" });
    }
  });
export type CreatePassInput = z.output<typeof createPassSchema>;

export const revokePassSchema = z.object({ passId: uuid });

/* ----------------------------- verification ------------------------------ */

export const verifyPassSchema = z
  .object({
    qrToken: z.string().trim().min(20).max(2000).optional(),
    pin: pin.optional(),
  })
  .refine((v) => Boolean(v.qrToken) !== Boolean(v.pin), {
    message: "Provide either a QR token or a PIN",
  });
export type VerifyPassInput = z.output<typeof verifyPassSchema>;

/* ------------------------------- gate logs ------------------------------- */

export const gateEventSchema = z
  .object({
    /** Client-generated UUID — the idempotency key for offline sync. */
    id: uuid,
    passId: uuid.nullish(),
    unitId: uuid.nullish(),
    action: z.enum(GATE_ACTIONS),
    verificationMethod: z.enum(VERIFICATION_METHODS),
    capturedPlate: plate,
    notes: optionalText(500),
    timestamp: z.coerce.date(),
    /** True when the event was queued in the offline outbox. */
    offline: z.boolean().default(false),
  })
  .superRefine((v, ctx) => {
    // Manual overrides and ANPR reads (resident vehicles have no pass) may omit the pass.
    const needsPass =
      (v.action === "ENTRY" || v.action === "EXIT") &&
      v.verificationMethod !== "MANUAL_OVERRIDE" &&
      v.verificationMethod !== "ANPR";
    if (needsPass && !v.passId) {
      ctx.addIssue({ code: "custom", path: ["passId"], message: "A pass is required for this action" });
    }
    if (v.verificationMethod === "ANPR" && !v.passId && !v.capturedPlate) {
      ctx.addIssue({ code: "custom", path: ["capturedPlate"], message: "ANPR entries need the plate that was read" });
    }
    if (!v.passId && !v.unitId && v.action !== "DENIED") {
      ctx.addIssue({ code: "custom", path: ["unitId"], message: "Unit is required when there is no pass" });
    }
    if (v.verificationMethod === "MANUAL_OVERRIDE" && !v.passId && !v.notes) {
      ctx.addIssue({ code: "custom", path: ["notes"], message: "Manual overrides need a note" });
    }
    if (v.timestamp.getTime() > Date.now() + 5 * 60_000) {
      ctx.addIssue({ code: "custom", path: ["timestamp"], message: "Timestamp is in the future" });
    }
  });
export type GateEventInput = z.output<typeof gateEventSchema>;

export const syncPayloadSchema = z.object({
  events: z.array(gateEventSchema).min(1).max(200),
});
export type SyncPayload = z.output<typeof syncPayloadSchema>;

/* -------------------------------- packages ------------------------------- */

export const logPackageSchema = z.object({
  unitId: uuid,
  courierName: z.string().trim().min(2, "Enter the courier").max(80),
  trackingRef: optionalText(80),
  passId: uuid.nullish(),
  verificationMethod: z.enum(VERIFICATION_METHODS).default("MANUAL_OVERRIDE"),
});
export type LogPackageInput = z.output<typeof logPackageSchema>;

export const collectPackageSchema = z.object({ packageId: uuid });

/* --------------------------------- auth ---------------------------------- */

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(200),
});