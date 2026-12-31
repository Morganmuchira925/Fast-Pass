"use client";
import { useEffect, useState } from "react";
import { CheckCheck, Package, Plus } from "lucide-react";
import { collectPackageAction } from "@/app/actions/packages";
import type { ToastTone } from "@/components/ui/Toasts";
import { useNow } from "@/hooks/useNow";
import { timeAgo } from "@/lib/format";
import type { GatePackageView, UnitInfo } from "@/lib/view-types";
import { GuardPagination } from "./GuardPagination";
import { PackageSheet } from "./PackageSheet";
import { unitLabel } from "./UnitPicker";

const PAGE_SIZE = 5;

export function PackagesPanel({
  packages,
  units,
  notify,
  onLogged,
}: {
  packages: GatePackageView[];
  units: UnitInfo[];
  notify: (tone: ToastTone, text: string) => void;
  onLogged: () => void;
}) {
  const now = useNow(60_000);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const totalPages = Math.max(1, Math.ceil(packages.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const start = (currentPage - 1) * PAGE_SIZE;
  const visiblePackages = packages.slice(start, start + PAGE_SIZE);

  async function collect(p: GatePackageView) {
    setBusy(p.id);
    try {
      const res = await collectPackageAction({ packageId: p.id });
      if (!res.ok) return notify("error", res.error);
      notify("success", `Package handed to ${unitLabel(p)}`);
      onLogged();
    } catch {
      notify("error", "No connection to the gate server.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <button onClick={() => setOpen(true)} className="flex h-20 items-center justify-center gap-3 rounded-2xl bg-amber-400 text-2xl font-black text-black active:bg-amber-500">
        <Plus size={30} /> LOG NEW PACKAGE
      </button>

      {packages.length === 0 ? (
        <p className="rounded-3xl border-4 border-dashed border-slate-400 p-8 text-center text-xl font-semibold text-slate-600">No packages waiting at the gate.</p>
      ) : (
        <div>
          <ul className="grid gap-3">
            {visiblePackages.map((p) => (
              <li key={p.id} className="rounded-3xl border-4 border-black bg-white p-4">
                <div className="flex items-start gap-3">
                  <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-amber-400"><Package size={28} /></div>
                  <div className="min-w-0 flex-1">
                    <p className="text-2xl font-black">{unitLabel(p)}</p>
                    <p className="text-lg font-semibold">{p.residentName}</p>
                    <p className="truncate text-base text-slate-700">
                      {p.courierName}{p.trackingRef ? <> · <span className="font-mono">{p.trackingRef}</span></> : ""}
                      {now !== null ? ` · ${timeAgo(p.loggedAt, now)}` : ""}
                    </p>
                  </div>
                </div>
                <button onClick={() => void collect(p)} disabled={busy === p.id} className="mt-3 flex h-16 w-full items-center justify-center gap-2 rounded-2xl bg-black text-xl font-black text-white active:bg-slate-700 disabled:opacity-50">
                  <CheckCheck /> {busy === p.id ? "Saving…" : "HANDED TO RESIDENT"}
                </button>
              </li>
            ))}
          </ul>

          <GuardPagination
            label="Packages pagination"
            page={currentPage}
            totalItems={packages.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      )}

      <PackageSheet open={open} onClose={() => setOpen(false)} units={units} notify={notify} onLogged={onLogged} />
    </div>
  );
}
