"use client";
import { useEffect, useState } from "react";
import { HardHat, LogOut, Package, User } from "lucide-react";
import type { ToastTone } from "@/components/ui/Toasts";
import { useNow } from "@/hooks/useNow";
import type { VisitorType } from "@/lib/constants";
import { timeAgo, VISITOR_LABEL } from "@/lib/format";
import { logEvent } from "@/lib/guard-api";
import { normalizePlate } from "@/lib/plate";
import type { OnSiteView } from "@/lib/view-types";
import { GuardPagination } from "./GuardPagination";
import { unitLabel } from "./UnitPicker";

const PAGE_SIZE = 5;
const ICON: Record<VisitorType, typeof User> = { GUEST: User, DELIVERY: Package, CONTRACTOR: HardHat };

export function OnSiteList({
  items,
  notify,
  onLogged,
}: {
  items: OnSiteView[];
  notify: (tone: ToastTone, text: string) => void;
  onLogged: () => void;
}) {
  const now = useNow(30_000);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  async function exit(item: OnSiteView) {
    if (confirm !== item.passId) {
      setConfirm(item.passId);
      setTimeout(() => setConfirm((c) => (c === item.passId ? null : c)), 4000);
      return;
    }
    setConfirm(null);
    setBusy(item.passId);
    const plate = normalizePlate(item.plate);
    const res = await logEvent({
      id: crypto.randomUUID(),
      passId: item.passId,
      action: "EXIT",
      verificationMethod: "MANUAL_OVERRIDE",
      capturedPlate: plate.length >= 2 ? plate : null,
      notes: "Exit logged from on-site list",
      timestamp: new Date().toISOString(),
    });
    setBusy(null);
    if (!res.ok) return notify("error", res.error);
    notify("success", `${item.visitorName} marked as left`);
    onLogged();
  }

  if (items.length === 0) {
    return <p className="rounded-3xl border-4 border-dashed border-slate-400 p-8 text-center text-xl font-semibold text-slate-600">Nobody is on site right now.</p>;
  }

  const start = (currentPage - 1) * PAGE_SIZE;
  const visibleItems = items.slice(start, start + PAGE_SIZE);

  return (
    <div>
      <ul className="grid gap-3">
        {visibleItems.map((i) => {
          const Icon = ICON[i.visitorType];
          return (
            <li key={i.passId} className="rounded-3xl border-4 border-black bg-white p-4">
              <div className="flex items-start gap-3">
                <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-black text-white"><Icon size={28} /></div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-2xl font-black">{i.visitorName}</p>
                  <p className="text-lg font-semibold">{unitLabel(i)} · {i.residentName}</p>
                  <p className="text-base text-slate-700">
                    {VISITOR_LABEL[i.visitorType]}
                    {i.plate ? <> · <span className="font-mono font-bold">{i.plate}</span></> : ""}
                    {i.lastEntryAt && now !== null ? ` · in ${timeAgo(i.lastEntryAt, now).replace(" ago", "")}` : ""}
                  </p>
                </div>
              </div>
              <button
                onClick={() => void exit(i)}
                disabled={busy === i.passId}
                className={`mt-3 flex h-16 w-full items-center justify-center gap-2 rounded-2xl text-xl font-black disabled:opacity-50 ${
                  confirm === i.passId ? "bg-red-700 text-white" : "bg-black text-white active:bg-slate-700"
                }`}
              >
                <LogOut /> {busy === i.passId ? "Logging…" : confirm === i.passId ? "TAP AGAIN TO CONFIRM EXIT" : "LOG EXIT"}
              </button>
            </li>
          );
        })}
      </ul>

      <GuardPagination
        label="On-site visitors pagination"
        page={currentPage}
        totalItems={items.length}
        pageSize={PAGE_SIZE}
        onPageChange={setPage}
      />
    </div>
  );
}
