"use client";
import { useEffect, useRef, useState } from "react";
import { Loader2, Package } from "lucide-react";
import { logPackageAction } from "@/app/actions/packages";
import { Sheet } from "@/components/ui/Sheet";
import type { ToastTone } from "@/components/ui/Toasts";
import type { VerificationMethod } from "@/lib/constants";
import type { UnitInfo } from "@/lib/view-types";
import { UnitPicker } from "./UnitPicker";

const COURIERS = ["DHL", "Jumia", "Glovo", "Bolt Food", "Sendy"];
const field = "h-14 w-full rounded-xl border-4 border-black bg-white px-4 text-lg outline-none";

export function PackageSheet({
  open,
  onClose,
  units,
  fixedUnitId,
  initialCourier,
  passId,
  method = "MANUAL_OVERRIDE",
  notify,
  onLogged,
}: {
  open: boolean;
  onClose: () => void;
  units: UnitInfo[];
  /** Set when launched from a verified delivery pass (unit already known). */
  fixedUnitId?: string | null;
  initialCourier?: string;
  passId?: string | null;
  method?: VerificationMethod;
  notify: (tone: ToastTone, text: string) => void;
  onLogged: () => void;
}) {
  const [unitId, setUnitId] = useState<string | null>(fixedUnitId ?? null);
  const [courier, setCourier] = useState(initialCourier ?? "");
  const [tracking, setTracking] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wasOpen = useRef(false);

  // Reset the form each time the sheet opens.
  useEffect(() => {
    if (open && !wasOpen.current) {
      setUnitId(fixedUnitId ?? null);
      setCourier(initialCourier ?? "");
      setTracking("");
      setError(null);
    }
    wasOpen.current = open;
  }, [open, fixedUnitId, initialCourier]);

  async function submit() {
    if (!unitId) return setError("Choose the unit the package is for.");
    setPending(true);
    setError(null);
    try {
      const res = await logPackageAction({
        unitId,
        courierName: courier,
        trackingRef: tracking,
        passId: passId ?? null,
        verificationMethod: method,
      });
      if (!res.ok) return setError(res.fieldErrors?.courierName?.[0] ?? res.error);
      notify("success", "Package logged — resident notified");
      onLogged();
      onClose();
    } catch {
      setError("Logging a package needs a connection. Write it down and log it once online.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Log package drop-off">
      <div className="flex flex-col gap-4">
        {!fixedUnitId && <UnitPicker units={units} value={unitId} onChange={setUnitId} />}
        <div>
          <label htmlFor="courier" className="mb-1 block text-sm font-bold">Courier</label>
          <input id="courier" value={courier} onChange={(e) => setCourier(e.target.value)} className={field} placeholder="e.g. DHL" />
          <div className="mt-2 flex flex-wrap gap-2">
            {COURIERS.map((c) => (
              <button key={c} onClick={() => setCourier(c)} className="h-11 rounded-full border-2 border-black px-4 font-bold active:bg-black active:text-white">
                {c}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label htmlFor="tracking" className="mb-1 block text-sm font-bold">Tracking / reference <span className="font-normal text-slate-600">(optional)</span></label>
          <input id="tracking" value={tracking} onChange={(e) => setTracking(e.target.value)} className={`${field} font-mono`} />
        </div>
        {error && <p role="alert" className="rounded-xl bg-red-700 p-3 font-bold text-white">{error}</p>}
        <button onClick={submit} disabled={pending} className="flex h-20 items-center justify-center gap-3 rounded-2xl bg-amber-400 text-2xl font-black text-black active:bg-amber-500 disabled:opacity-60">
          {pending ? <Loader2 className="animate-spin" /> : <Package />} Log package
        </button>
      </div>
    </Sheet>
  );
}
