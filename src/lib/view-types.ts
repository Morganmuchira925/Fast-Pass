import type { GateAction, VerificationMethod, VisitorType } from "./constants";

export interface UnitInfo {
  id: string;
  unitNumber: string;
  block: string;
  residentName: string;
}

export interface UnitLogView {
  id: string;
  action: GateAction;
  verificationMethod: VerificationMethod;
  capturedPlate: string | null;
  notes: string | null;
  timestamp: Date;
  visitorName: string | null;
  visitorType: VisitorType | null;
}

/** Mirrors GateEventMessage in src/server/events.ts (kept separate so client code never imports server code). */
export interface LiveMessage {
  type: "GATE_EVENT" | "PASS_CREATED" | "PASS_REVOKED" | "PACKAGE_LOGGED" | "PACKAGE_COLLECTED";
  unitId: string | null;
  at: string;
  data: Record<string, unknown>;
}

export interface OnSiteView {
  passId: string;
  visitorName: string;
  visitorType: VisitorType;
  vehiclePlate: string | null;
  plate: string | null;
  unitNumber: string;
  block: string;
  residentName: string;
  lastEntryAt: Date | null;
}

export interface GuardLogView {
  id: string;
  action: GateAction;
  verificationMethod: VerificationMethod;
  capturedPlate: string | null;
  notes: string | null;
  timestamp: Date;
  visitorName: string | null;
  unitNumber: string | null;
  block: string | null;
}

export interface GatePackageView {
  id: string;
  courierName: string;
  trackingRef: string | null;
  loggedAt: Date;
  unitNumber: string;
  block: string;
  residentName: string;
}
