"use client";
import { Package } from "lucide-react";
import { useNow } from "@/hooks/useNow";
import { timeAgo } from "@/lib/format";
import type { PackageRow } from "@/db";

export function PackagesCard({ packages }: { packages: PackageRow[] }) {
  const now = useNow(60_000);
  const waiting = packages.filter((p) => p.status === "AT_GATE");
  if (waiting.length === 0) return null;
  return (
    <section aria-label="Packages at the gate" className="rounded-2xl bg-amber-50 p-4 ring-2 ring-amber-300">
      <h2 className="mb-2 flex items-center gap-2 text-lg font-bold text-amber-950">
        <Package /> {waiting.length} {waiting.length === 1 ? "package" : "packages"} waiting at the gate
      </h2>
      <ul className="flex flex-col gap-2">
        {waiting.map((p) => (
          <li key={p.id} className="flex items-center justify-between rounded-xl bg-white px-3 py-2">
            <div className="min-w-0">
              <p className="truncate font-semibold">{p.courierName}</p>
              {p.trackingRef && <p className="truncate font-mono text-xs text-slate-500">{p.trackingRef}</p>}
            </div>
            <span className="shrink-0 text-sm text-slate-500" suppressHydrationWarning>
              {now === null ? "" : timeAgo(p.loggedAt, now)}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm text-amber-900">Show your ID to the guard to collect.</p>
    </section>
  );
}
