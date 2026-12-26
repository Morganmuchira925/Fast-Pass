import type { VisitorType } from "./constants";

export const PASS_PRESETS = {
  DELIVERY_2H: { label: "Delivery (2-hour window)", visitorType: "DELIVERY", maxUses: 1, durationMs: 2 * 3600_000 },
  GUEST_DAY: { label: "Guest (full day)", visitorType: "GUEST", maxUses: 4, durationMs: 24 * 3600_000 },
  CONTRACTOR_MULTI: { label: "Contractor (3 days)", visitorType: "CONTRACTOR", maxUses: 10, durationMs: 72 * 3600_000 },
} as const satisfies Record<string, { label: string; visitorType: VisitorType; maxUses: number; durationMs: number }>;

export type PassPresetKey = keyof typeof PASS_PRESETS;

export function presetWindow(key: PassPresetKey, from: Date = new Date()) {
  const p = PASS_PRESETS[key];
  return {
    visitorType: p.visitorType,
    maxUses: p.maxUses,
    validFrom: from,
    expiresAt: new Date(from.getTime() + p.durationMs),
  };
}
