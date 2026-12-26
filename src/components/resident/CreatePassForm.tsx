"use client";
import { useState, useTransition } from "react";
import { Loader2, Minus, Plus } from "lucide-react";
import { createPassAction } from "@/app/actions/passes";
import { PASS_PRESETS, presetWindow, type PassPresetKey } from "@/lib/pass-presets";
import { VISITOR_TYPES, type VisitorType } from "@/lib/constants";
import { VISITOR_LABEL, toLocalInput } from "@/lib/format";
import type { Pass } from "@/db";

type PresetChoice = PassPresetKey | "CUSTOM";

const inputCls =
  "h-14 w-full rounded-xl border-2 border-slate-300 bg-white px-4 text-lg outline-none focus:border-slate-900";
const labelCls = "mb-1 block text-sm font-semibold text-slate-700";

export function CreatePassForm({ onCreated }: { onCreated: (pass: Pass) => void }) {
  const [preset, setPreset] = useState<PresetChoice>("GUEST_DAY");
  const [visitorName, setVisitorName] = useState("");
  const [visitorPhone, setVisitorPhone] = useState("");
  const [vehiclePlate, setVehiclePlate] = useState("");
  // custom window
  const [type, setType] = useState<VisitorType>("GUEST");
  const [start, setStart] = useState(() => toLocalInput(new Date()));
  const [end, setEnd] = useState(() => toLocalInput(new Date(Date.now() + 4 * 3600_000)));
  const [maxUses, setMaxUses] = useState(1);

  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[] | undefined>>({});
  const [pending, startTransition] = useTransition();

  const fe = (k: string) => fieldErrors[k]?.[0];

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    let win: { visitorType: VisitorType; validFrom: string; expiresAt: string; maxUses: number };
    if (preset === "CUSTOM") {
      win = {
        visitorType: type,
        validFrom: new Date(start).toISOString(),
        expiresAt: new Date(end).toISOString(),
        maxUses,
      };
    } else {
      const w = presetWindow(preset);
      win = {
        visitorType: w.visitorType,
        validFrom: w.validFrom.toISOString(),
        expiresAt: w.expiresAt.toISOString(),
        maxUses: w.maxUses,
      };
    }
    if (Number.isNaN(Date.parse(win.validFrom)) || Number.isNaN(Date.parse(win.expiresAt))) {
      return setFieldErrors({ expiresAt: ["Enter a valid start and end time"] });
    }

    startTransition(async () => {
      const res = await createPassAction({ visitorName, visitorPhone, vehiclePlate, ...win });
      if (!res.ok) {
        setError(res.error);
        setFieldErrors(res.fieldErrors ?? {});
        return;
      }
      onCreated(res.data);
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <fieldset>
        <legend className={labelCls}>Pass type</legend>
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(PASS_PRESETS) as PassPresetKey[]).map((k) => (
            <button
              type="button"
              key={k}
              onClick={() => setPreset(k)}
              aria-pressed={preset === k}
              className={`min-h-14 rounded-xl border-2 px-3 py-2 text-left font-semibold leading-tight ${
                preset === k ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white"
              }`}
            >
              {PASS_PRESETS[k].label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setPreset("CUSTOM")}
            aria-pressed={preset === "CUSTOM"}
            className={`min-h-14 rounded-xl border-2 px-3 py-2 text-left font-semibold ${
              preset === "CUSTOM" ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white"
            }`}
          >
            Custom window
          </button>
        </div>
        {preset !== "CUSTOM" && (
          <p className="mt-2 text-sm text-slate-600">
            Starts now · up to {PASS_PRESETS[preset].maxUses} {PASS_PRESETS[preset].maxUses === 1 ? "entry" : "entries"}
          </p>
        )}
      </fieldset>

      <div>
        <label htmlFor="visitorName" className={labelCls}>Visitor name</label>
        <input id="visitorName" value={visitorName} onChange={(e) => setVisitorName(e.target.value)} required
          autoComplete="off" placeholder="e.g. Kevin Mutua or Jumia rider" className={inputCls} />
        {fe("visitorName") && <p className="mt-1 text-sm text-red-700">{fe("visitorName")}</p>}
      </div>

      <div>
        <label htmlFor="visitorPhone" className={labelCls}>Visitor phone <span className="font-normal text-slate-500">(optional, for WhatsApp)</span></label>
        <input id="visitorPhone" value={visitorPhone} onChange={(e) => setVisitorPhone(e.target.value)} type="tel"
          inputMode="tel" autoComplete="off" placeholder="0712 345 678" className={inputCls} />
        {fe("visitorPhone") && <p className="mt-1 text-sm text-red-700">{fe("visitorPhone")}</p>}
      </div>

      <div>
        <label htmlFor="vehiclePlate" className={labelCls}>Vehicle plate <span className="font-normal text-slate-500">(optional)</span></label>
        <input id="vehiclePlate" value={vehiclePlate} onChange={(e) => setVehiclePlate(e.target.value.toUpperCase())}
          autoComplete="off" autoCapitalize="characters" placeholder="KDA 123A" className={`${inputCls} font-mono uppercase`} />
        {fe("vehiclePlate") && <p className="mt-1 text-sm text-red-700">{fe("vehiclePlate")}</p>}
      </div>

      {preset === "CUSTOM" && (
        <div className="flex flex-col gap-4 rounded-2xl bg-slate-100 p-4">
          <div>
            <span className={labelCls}>Visitor type</span>
            <div className="grid grid-cols-3 gap-2">
              {VISITOR_TYPES.map((t) => (
                <button type="button" key={t} onClick={() => setType(t)} aria-pressed={type === t}
                  className={`h-12 rounded-xl border-2 font-semibold ${type === t ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white"}`}>
                  {VISITOR_LABEL[t]}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label htmlFor="start" className={labelCls}>Valid from</label>
            <input id="start" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} required className={inputCls} />
          </div>
          <div>
            <label htmlFor="end" className={labelCls}>Expires</label>
            <input id="end" type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} required className={inputCls} />
            {fe("expiresAt") && <p className="mt-1 text-sm text-red-700">{fe("expiresAt")}</p>}
          </div>
          <div>
            <span className={labelCls}>Number of entries allowed</span>
            <div className="flex items-center gap-3">
              <button type="button" aria-label="Fewer entries" onClick={() => setMaxUses((n) => Math.max(1, n - 1))}
                className="flex size-14 items-center justify-center rounded-xl border-2 border-slate-300 bg-white active:bg-slate-200"><Minus /></button>
              <span className="w-12 text-center text-3xl font-black" aria-live="polite">{maxUses}</span>
              <button type="button" aria-label="More entries" onClick={() => setMaxUses((n) => Math.min(50, n + 1))}
                className="flex size-14 items-center justify-center rounded-xl border-2 border-slate-300 bg-white active:bg-slate-200"><Plus /></button>
            </div>
          </div>
        </div>
      )}

      {error && <p role="alert" className="rounded-xl bg-red-100 p-3 font-medium text-red-800">{error}</p>}

      <button disabled={pending}
        className="flex h-16 items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-xl font-bold text-white active:bg-emerald-700 disabled:opacity-60">
        {pending ? <><Loader2 className="animate-spin" /> Creating…</> : "Create pass"}
      </button>
    </form>
  );
}
