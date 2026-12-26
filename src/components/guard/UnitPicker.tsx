"use client";
import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import type { UnitInfo } from "@/lib/view-types";

export const unitLabel = (u: { block: string; unitNumber: string }) =>
  `${u.block ? `Block ${u.block} · ` : ""}Unit ${u.unitNumber}`;

/** Type-to-filter unit selector (unit number, block or resident name). */
export function UnitPicker({
  units,
  value,
  onChange,
}: {
  units: UnitInfo[];
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  const [q, setQ] = useState("");
  const selected = units.find((u) => u.id === value) ?? null;

  const matches = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return units.slice(0, 8);
    return units
      .filter((u) => `${u.block} ${u.unitNumber} ${u.residentName}`.toLowerCase().includes(needle))
      .slice(0, 8);
  }, [q, units]);

  if (selected) {
    return (
      <div className="flex items-center justify-between rounded-xl border-4 border-black bg-slate-100 p-3">
        <div>
          <p className="text-lg font-black">{unitLabel(selected)}</p>
          <p className="text-slate-700">{selected.residentName}</p>
        </div>
        <button onClick={() => onChange(null)} aria-label="Change unit" className="flex size-12 items-center justify-center rounded-full bg-black text-white">
          <X />
        </button>
      </div>
    );
  }

  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search unit or resident"
          autoComplete="off"
          className="h-14 w-full rounded-xl border-4 border-black bg-white pl-12 pr-4 text-lg outline-none"
        />
      </div>
      <ul className="mt-2 grid gap-2">
        {matches.map((u) => (
          <li key={u.id}>
            <button onClick={() => onChange(u.id)} className="flex min-h-14 w-full items-center justify-between rounded-xl border-2 border-slate-400 bg-white px-4 text-left active:bg-slate-200">
              <span className="text-lg font-bold">{unitLabel(u)}</span>
              <span className="truncate pl-3 text-slate-600">{u.residentName}</span>
            </button>
          </li>
        ))}
        {matches.length === 0 && <li className="p-3 text-slate-600">No matching unit.</li>}
      </ul>
    </div>
  );
}
