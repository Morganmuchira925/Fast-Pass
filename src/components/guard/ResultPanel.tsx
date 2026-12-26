"use client";
import { AlertTriangle, Ban, CheckCircle2, LogIn, LogOut, Package, ScanLine } from "lucide-react";
import { LocalTime } from "@/components/ui/LocalTime";
import { VISITOR_LABEL } from "@/lib/format";
import { DENY_MESSAGES } from "@/lib/pass-status";
import type { VerificationResult } from "@/lib/verification-types";
import { unitLabel } from "./UnitPicker";

const BANNER = {
  GREEN: { cls: "bg-green-600 text-white", word: "AUTHORIZED", Icon: CheckCircle2 },
  AMBER: { cls: "bg-amber-400 text-black", word: "CAUTION", Icon: AlertTriangle },
  RED: { cls: "bg-red-700 text-white", word: "DENIED", Icon: Ban },
} as const;

const act = "flex h-20 w-full items-center justify-center gap-3 rounded-2xl text-2xl font-black disabled:opacity-40";

export function ResultPanel({
  result,
  plate,
  onPlate,
  pending,
  onEntry,
  onExit,
  onDeny,
  onPackage,
  onDismiss,
}: {
  result: VerificationResult;
  plate: string;
  onPlate: (v: string) => void;
  pending: boolean;
  onEntry: () => void;
  onExit: () => void;
  onDeny: () => void;
  onPackage: () => void;
  onDismiss: () => void;
}) {
  const { state, pass, unit, warnings, insideCount } = result;
  const { cls, word, Icon } = BANNER[state];
  const canEnter = state !== "RED";
  const canExit = insideCount > 0;

  return (
    <div className="flex flex-col gap-4" role="alert">
      {result.offline && (
        <p className="rounded-xl bg-black p-2 text-center text-sm font-black tracking-wide text-white">
          OFFLINE CHECK · decided from data saved on this device
        </p>
      )}
      <div className={`flex flex-col items-center gap-1 rounded-3xl p-5 text-center ${cls}`}>
        <Icon size={64} strokeWidth={2.5} />
        <p className="text-5xl font-black tracking-wide">{word}</p>
        {state === "RED" && <p className="text-2xl font-bold">{DENY_MESSAGES[result.reason ?? "NOT_FOUND"]}</p>}
        {warnings.map((w) => (
          <p key={w} className="text-2xl font-bold">{w}</p>
        ))}
        {insideCount > 0 && <p className="text-xl font-bold">Already inside ({insideCount})</p>}
      </div>

      {pass && unit && (
        <div className="rounded-3xl border-4 border-black p-4">
          <p className="text-3xl font-black leading-tight">{pass.visitorName}</p>
          <p className="text-xl font-semibold text-slate-700">{VISITOR_LABEL[pass.visitorType]}</p>
          <hr className="my-3 border-2 border-black" />
          <p className="text-3xl font-black">{unitLabel(unit)}</p>
          <p className="text-xl font-semibold">{unit.residentName}</p>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-lg">
            <div>
              <dt className="font-semibold text-slate-600">Vehicle</dt>
              <dd className="font-mono text-2xl font-black">{pass.vehiclePlate ?? "—"}</dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-600">Entries left</dt>
              <dd className="text-2xl font-black">{pass.remainingUses} of {pass.maxUses}</dd>
            </div>
            <div className="col-span-2">
              <dt className="font-semibold text-slate-600">Valid until</dt>
              <dd className="font-bold"><LocalTime value={pass.expiresAt} /></dd>
            </div>
          </dl>
        </div>
      )}

      {(canEnter || canExit) && (
        <div>
          <label htmlFor="plate" className="mb-1 block text-sm font-bold">Plate seen at gate <span className="font-normal text-slate-600">(optional)</span></label>
          <input
            id="plate"
            value={plate}
            onChange={(e) => onPlate(e.target.value.toUpperCase())}
            autoCapitalize="characters"
            autoComplete="off"
            className="h-14 w-full rounded-xl border-4 border-black px-4 font-mono text-2xl font-black uppercase outline-none"
          />
        </div>
      )}

      <div className="grid gap-3">
        {canEnter && (
          <button onClick={onEntry} disabled={pending} className={`${act} bg-green-600 text-white active:bg-green-800`}>
            <LogIn size={32} /> LOG ENTRY
          </button>
        )}
        {canExit && (
          <button onClick={onExit} disabled={pending} className={`${act} bg-black text-white active:bg-slate-700`}>
            <LogOut size={32} /> LOG EXIT
          </button>
        )}
        {canEnter && pass && (
          <button onClick={onPackage} disabled={pending} className={`${act} bg-amber-400 text-black active:bg-amber-500`}>
            <Package size={32} /> LOG PACKAGE DROP-OFF
          </button>
        )}
        {state === "RED" && (
          <button onClick={onDeny} disabled={pending} className={`${act} bg-red-700 text-white active:bg-red-900`}>
            <Ban size={32} /> LOG DENIED ENTRY
          </button>
        )}
        <button onClick={onDismiss} disabled={pending} className={`${act} border-4 border-black bg-white text-black active:bg-slate-200`}>
          <ScanLine size={32} /> SCAN NEXT
        </button>
      </div>
    </div>
  );
}
