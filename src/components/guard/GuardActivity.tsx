"use client";
import { useEffect, useState } from "react";
import { Ban, LogIn, LogOut, Package } from "lucide-react";
import { useNow } from "@/hooks/useNow";
import type { GateAction } from "@/lib/constants";
import { timeAgo } from "@/lib/format";
import type { GuardLogView } from "@/lib/view-types";
import { GuardPagination } from "./GuardPagination";

const PAGE_SIZE = 10;

const META: Record<GateAction, { label: string; Icon: typeof LogIn; cls: string }> = {
  ENTRY: { label: "ENTRY", Icon: LogIn, cls: "bg-green-600 text-white" },
  EXIT: { label: "EXIT", Icon: LogOut, cls: "bg-black text-white" },
  DENIED: { label: "DENIED", Icon: Ban, cls: "bg-red-700 text-white" },
  PACKAGE_DROPPED: { label: "PACKAGE", Icon: Package, cls: "bg-amber-400 text-black" },
};

export function GuardActivity({ logs }: { logs: GuardLogView[] }) {
  const now = useNow(30_000);
  const [page, setPage] = useState(1);

  const totalPages = Math.max(1, Math.ceil(logs.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  if (logs.length === 0) {
    return <p className="rounded-3xl border-4 border-dashed border-slate-400 p-8 text-center text-xl font-semibold text-slate-600">No activity logged yet.</p>;
  }

  const start = (currentPage - 1) * PAGE_SIZE;
  const visibleLogs = logs.slice(start, start + PAGE_SIZE);

  return (
    <div>
      <ul className="divide-y-2 divide-slate-300 overflow-hidden rounded-3xl border-4 border-black bg-white">
        {visibleLogs.map((l) => {
          const { label, Icon, cls } = META[l.action];
          return (
            <li key={l.id} className="flex items-center gap-3 p-3">
              <span className={`flex h-12 w-24 shrink-0 items-center justify-center gap-1 rounded-xl text-sm font-black ${cls}`}>
                <Icon size={18} /> {label}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg font-bold">{l.visitorName ?? l.notes ?? "Unknown"}</p>
                <p className="truncate text-sm text-slate-700">
                  {l.unitNumber ? `${l.block ? `Block ${l.block} · ` : ""}Unit ${l.unitNumber}` : "—"}
                  {l.capturedPlate ? ` · ${l.capturedPlate}` : ""}
                </p>
              </div>
              <span className="shrink-0 text-sm font-semibold text-slate-600" suppressHydrationWarning>
                {now === null ? "" : timeAgo(l.timestamp, now)}
              </span>
            </li>
          );
        })}
      </ul>

      <GuardPagination
        label="Gate activity pagination"
        page={currentPage}
        totalItems={logs.length}
        pageSize={PAGE_SIZE}
        onPageChange={setPage}
      />
    </div>
  );
}
