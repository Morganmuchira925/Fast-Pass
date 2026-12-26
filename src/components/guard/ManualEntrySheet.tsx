"use client";
import { useEffect, useRef, useState } from "react";
import { Loader2, ShieldAlert } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import type { ToastTone } from "@/components/ui/Toasts";
import { logEvent } from "@/lib/guard-api";
import { normalizePlate } from "@/lib/plate";
import type { UnitInfo } from "@/lib/view-types";
import { UnitPicker } from "./UnitPicker";

const field = "h-14 w-full rounded-xl border-4 border-black bg-white px-4 text-lg outline-none";

/** Walk-in visitor with no pass: guard phones the resident, then records a manual override entry. */
export function ManualEntrySheet({
  open,
  onClose,
  units,
  notify,
  onLogged,
}: {
  open: boolean;
  onClose: () => void;
  units: UnitInfo[];
  notify: (tone: ToastTone, text: string) => void;
  onLogged: () => void;
}) {
  const [unitId, setUnitId] = useState<string | null>(null);
  const [who, setWho] = useState("");
  const [plate, setPlate] = useState("");
  const [approvedBy, setApprovedBy] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const eventId = useRef(crypto.randomUUID());
  const wasOpen = useRef(false);

  useEffect(() => {
    if (open && !wasOpen.current) {
      setUnitId(null);
      setWho("");
      setPlate("");
      setApprovedBy("");
      setError(null);
      eventId.current = crypto.randomUUID();
    }
    wasOpen.current = open;
  }, [open]);

  async function submit() {
    if (!unitId) return setError("Choose the unit being visited.");
    if (who.trim().length < 2) return setError("Enter the visitor's name.");
    if (approvedBy.trim().length < 2) return setError("Record who approved the entry (usually the resident).");
    setPending(true);
    setError(null);
    const p = normalizePlate(plate);
    const res = await logEvent({
      id: eventId.current,
      unitId,
      action: "ENTRY",
      verificationMethod: "MANUAL_OVERRIDE",
      capturedPlate: p.length >= 2 ? p : null,
      notes: `Walk-in: ${who.trim()}. Approved by: ${approvedBy.trim()}.`,
      timestamp: new Date().toISOString(),
    });
    setPending(false);
    if (!res.ok) return setError(res.error);
    notify("success", `Walk-in entry logged for ${who.trim()}`);
    onLogged();
    onClose();
  }

  return (
    <Sheet open={open} onClose={onClose} title="Walk-in (no pass)">
      <div className="flex flex-col gap-4">
        <p className="rounded-xl bg-amber-200 p-3 font-semibold text-black">
          Call the resident to approve before letting anyone in. This is recorded as a manual override.
        </p>
        <UnitPicker units={units} value={unitId} onChange={setUnitId} />
        <input value={who} onChange={(e) => setWho(e.target.value)} placeholder="Visitor name" className={field} />
        <input value={approvedBy} onChange={(e) => setApprovedBy(e.target.value)} placeholder="Approved by (e.g. resident name)" className={field} />
        <input value={plate} onChange={(e) => setPlate(e.target.value.toUpperCase())} placeholder="Vehicle plate (optional)" autoCapitalize="characters" className={`${field} font-mono`} />
        {error && <p role="alert" className="rounded-xl bg-red-700 p-3 font-bold text-white">{error}</p>}
        <button onClick={submit} disabled={pending} className="flex h-20 items-center justify-center gap-3 rounded-2xl bg-black text-2xl font-black text-white active:bg-slate-700 disabled:opacity-60">
          {pending ? <Loader2 className="animate-spin" /> : <ShieldAlert />} Log manual entry
        </button>
      </div>
    </Sheet>
  );
}
