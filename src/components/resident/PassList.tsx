"use client";
import { useRef, useState, useTransition } from "react";
import { Eye, HardHat, Package, Trash2, User } from "lucide-react";
import { revokePassAction } from "@/app/actions/passes";
import { useNow } from "@/hooks/useNow";
import { formatCountdown, VISITOR_LABEL } from "@/lib/format";
import type { VisitorType } from "@/lib/constants";
import type { Pass } from "@/db";
import type { ToastTone } from "@/components/ui/Toasts";

const ICON: Record<VisitorType, typeof User> = { GUEST: User, DELIVERY: Package, CONTRACTOR: HardHat };

const STATUS_STYLE: Record<string, string> = {
  ACTIVE: "bg-emerald-100 text-emerald-900",
  USED: "bg-slate-200 text-slate-700",
  EXPIRED: "bg-slate-200 text-slate-700",
  REVOKED: "bg-red-100 text-red-800",
};

export function PassList({
  passes,
  mode,
  onShow,
  notify,
}: {
  passes: Pass[];
  mode: "active" | "history";
  onShow: (p: Pass) => void;
  notify: (tone: ToastTone, text: string) => void;
}) {
  const now = useNow(1000);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const confirmTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  function revoke(p: Pass) {
    if (confirmId !== p.id) {
      setConfirmId(p.id);
      clearTimeout(confirmTimer.current);
      confirmTimer.current = setTimeout(() => setConfirmId(null), 4000);
      return;
    }
    setConfirmId(null);
    setBusyId(p.id);
    startTransition(async () => {
      const res = await revokePassAction({ passId: p.id });
      setBusyId(null);
      notify(res.ok ? "success" : "error", res.ok ? `Pass for ${p.visitorName} revoked` : res.error);
    });
  }

  if (passes.length === 0) {
    return (
      <p className="rounded-2xl border-2 border-dashed border-slate-300 p-6 text-center text-slate-500">
        {mode === "active" ? "No active passes. Tap “New pass” to invite someone." : "Nothing here yet."}
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {passes.map((p) => {
        const Icon = ICON[p.visitorType];
        const msLeft = now === null ? null : new Date(p.expiresAt).getTime() - now;
        const effectiveStatus = p.status === "ACTIVE" && msLeft !== null && msLeft <= 0 ? "EXPIRED" : p.status;
        return (
          <li key={p.id} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
            <div className="flex items-start gap-3">
              <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-slate-100">
                <Icon size={24} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg font-bold">{p.visitorName}</p>
                <p className="text-sm text-slate-600">
                  {VISITOR_LABEL[p.visitorType]}
                  {p.vehiclePlate ? ` · ${p.vehiclePlate}` : ""} · {p.usedCount}/{p.maxUses} used
                </p>
              </div>
              <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${STATUS_STYLE[effectiveStatus]}`}>
                {effectiveStatus === "ACTIVE" && msLeft !== null ? formatCountdown(msLeft) : effectiveStatus}
              </span>
            </div>

            {mode === "active" && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button onClick={() => onShow(p)}
                  className="flex h-12 items-center justify-center gap-2 rounded-xl bg-slate-900 font-semibold text-white active:bg-slate-700">
                  <Eye size={18} /> QR / PIN
                </button>
                <button onClick={() => revoke(p)} disabled={busyId === p.id}
                  className={`flex h-12 items-center justify-center gap-2 rounded-xl font-semibold disabled:opacity-50 ${
                    confirmId === p.id ? "bg-red-600 text-white" : "bg-red-50 text-red-700 active:bg-red-100"
                  }`}>
                  <Trash2 size={18} /> {busyId === p.id ? "Revoking…" : confirmId === p.id ? "Tap again to confirm" : "Revoke"}
                </button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
