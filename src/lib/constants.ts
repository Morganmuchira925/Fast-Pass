/** Plain constants — safe to import from client, server, edge and service-worker code. */
export const USER_ROLES = ["RESIDENT", "GUARD", "ADMIN"] as const;
export const VISITOR_TYPES = ["GUEST", "DELIVERY", "CONTRACTOR"] as const;
export const PASS_STATUSES = ["ACTIVE", "USED", "EXPIRED", "REVOKED"] as const;
export const GATE_ACTIONS = ["ENTRY", "EXIT", "DENIED", "PACKAGE_DROPPED"] as const;
export const VERIFICATION_METHODS = ["QR_SCAN", "PIN_ENTRY", "MANUAL_OVERRIDE", "ANPR"] as const;
export const PACKAGE_STATUSES = ["AT_GATE", "COLLECTED"] as const;

export type UserRole = (typeof USER_ROLES)[number];
export type VisitorType = (typeof VISITOR_TYPES)[number];
export type PassStatus = (typeof PASS_STATUSES)[number];
export type GateAction = (typeof GATE_ACTIONS)[number];
export type VerificationMethod = (typeof VERIFICATION_METHODS)[number];
export type PackageStatus = (typeof PACKAGE_STATUSES)[number];

export const MAX_PASS_WINDOW_MS = 31 * 24 * 60 * 60 * 1000;
export const EXPIRING_SOON_MS = 30 * 60 * 1000;
