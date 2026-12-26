import type { GateAction, PassStatus, VerificationMethod, VisitorType } from "./constants";
import type { DenyReason, VerificationState } from "./pass-status";

export interface VerificationResult {
  state: VerificationState;
  reason?: DenyReason;
  warnings: string[];
  pass?: {
    id: string;
    visitorName: string;
    visitorType: VisitorType;
    vehiclePlate: string | null;
    validFrom: Date;
    expiresAt: Date;
    maxUses: number;
    usedCount: number;
    remainingUses: number;
    status: PassStatus;
  };
  unit?: { id: string; unitNumber: string; block: string; residentName: string };
  /** Entries minus exits for this pass. > 0 means the visitor is on site, so "Log Exit" applies. */
  insideCount: number;
  /** True when decided from the on-device cache instead of the server. */
  offline?: boolean;
}

export type GateEventStatus = "RECORDED" | "DUPLICATE" | "CONFLICT" | "DENIED";
export interface GateEventResult {
  id: string;
  status: GateEventStatus;
  message?: string;
  usedCount?: number;
  /** True when saved to the local outbox and not yet confirmed by the server. */
  queued?: boolean;
}

/** What the guard UI sends when logging a gate event. */
export interface ClientGateEvent {
  /** Generated once per intent; re-sending is idempotent. */
  id: string;
  passId?: string | null;
  unitId?: string | null;
  action: GateAction;
  verificationMethod: VerificationMethod;
  capturedPlate?: string | null;
  notes?: string | null;
  timestamp: string;
  offline?: boolean;
}
