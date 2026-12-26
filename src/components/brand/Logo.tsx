import { ShieldCheck } from "lucide-react";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <span className="flex size-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-slate-950 shadow-lg shadow-emerald-500/30">
        <ShieldCheck size={22} strokeWidth={2.5} />
      </span>
      <span className="text-lg font-extrabold tracking-tight">
        Fast<span className="text-emerald-400"> Pass</span>
      </span>
    </span>
  );
}