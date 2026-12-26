"use client";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";

export type ToastTone = "success" | "info" | "warn" | "error";
export interface Toast {
  id: number;
  tone: ToastTone;
  text: string;
}

const STYLE: Record<ToastTone, { box: string; Icon: typeof Info }> = {
  success: { box: "bg-emerald-600 text-white", Icon: CheckCircle2 },
  info: { box: "bg-slate-900 text-white", Icon: Info },
  warn: { box: "bg-amber-500 text-slate-950", Icon: AlertTriangle },
  error: { box: "bg-red-600 text-white", Icon: XCircle },
};

export function Toasts({ toasts, dismiss }: { toasts: Toast[]; dismiss: (id: number) => void }) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex flex-col items-center gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]"
    >
      {toasts.map((t) => {
        const { box, Icon } = STYLE[t.tone];
        return (
          <button
            key={t.id}
            onClick={() => dismiss(t.id)}
            className={`pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl px-4 py-3 text-left font-medium shadow-lg ${box}`}
          >
            <Icon size={22} className="shrink-0" />
            <span>{t.text}</span>
          </button>
        );
      })}
    </div>
  );
}
