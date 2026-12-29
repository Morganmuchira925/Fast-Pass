"use client";
import { useState } from "react";
import { Ban, ChevronLeft, ChevronRight, LogIn, LogOut, Package } from "lucide-react";
import { useNow } from "@/hooks/useNow";
import { timeAgo } from "@/lib/format";
import type { GateAction } from "@/lib/constants";
import type { UnitLogView } from "@/lib/view-types";

const PAGE_SIZE = 5;

const META: Record<GateAction, { label: string; Icon: typeof LogIn; tone: string }> = {
  ENTRY: { label: "Entered", Icon: LogIn, tone: "bg-emerald-100 text-emerald-800" },
  EXIT: { label: "Left", Icon: LogOut, tone: "bg-slate-200 text-slate-700" },
  DENIED: { label: "Denied", Icon: Ban, tone: "bg-red-100 text-red-800" },
  PACKAGE_DROPPED: { label: "Package dropped", Icon: Package, tone: "bg-amber-100 text-amber-900" },
};

export function ActivityFeed({ logs }: { logs: UnitLogView[] }) {
  const now = useNow(30_000);
  const [page, setPage] = useState(1);

  if (logs.length === 0) {
    return <p className="rounded-2xl border-2 border-dashed border-slate-300 p-6 text-center text-slate-500">No gate activity yet.</p>;
  }

  const totalPages = Math.max(1, Math.ceil(logs.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const start = (currentPage - 1) * PAGE_SIZE;
  const visibleLogs = logs.slice(start, start + PAGE_SIZE);

  return (
    <div>
      <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
        {visibleLogs.map((l) => {
          const { label, Icon, tone } = META[l.action];
          return (
            <li key={l.id} className="flex items-center gap-3 p-3">
              <div className={`flex size-11 shrink-0 items-center justify-center rounded-full ${tone}`}>
                <Icon size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{l.visitorName ?? l.notes ?? "Unknown visitor"}</p>
                <p className="truncate text-sm text-slate-600">
                  {label}
                  {l.capturedPlate ? ` · ${l.capturedPlate}` : ""}
                </p>
              </div>
              <span className="shrink-0 text-sm text-slate-500" suppressHydrationWarning>
                {now === null ? "" : timeAgo(l.timestamp, now)}
              </span>
            </li>
          );
        })}
      </ul>

      {totalPages > 1 && (
        <nav aria-label="Gate activity pagination" className="mt-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={currentPage <= 1}
            className="inline-flex h-10 items-center gap-1 rounded-xl bg-white px-3 text-sm font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200 active:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft size={16} /> Prev
          </button>
          <span className="text-sm font-medium text-slate-600">
            Page {currentPage} of {totalPages}{" "}
            <span className="hidden text-slate-400 sm:inline">
              ({start + 1}–{Math.min(start + PAGE_SIZE, logs.length)} of {logs.length})
            </span>
          </span>
          <button
            type="button"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage >= totalPages}
            className="inline-flex h-10 items-center gap-1 rounded-xl bg-white px-3 text-sm font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200 active:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next <ChevronRight size={16} />
          </button>
        </nav>
      )}
    </div>
  );
}
