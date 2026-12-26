"use client";
import type { RefObject } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Clock } from "lucide-react";
import { useNow } from "@/hooks/useNow";
import { formatCountdown, pinSpaced } from "@/lib/format";

export function PassQr({
  qrToken,
  pinCode,
  expiresAt,
  blockedReason,
  qrWrapRef,
}: {
  qrToken: string;
  pinCode: string;
  expiresAt: Date | string;
  /** e.g. "Revoked" — greys out the QR. Time-based expiry is detected automatically. */
  blockedReason?: string | null;
  qrWrapRef?: RefObject<HTMLDivElement | null>;
}) {
  const now = useNow(1000);
  const msLeft = now === null ? null : new Date(expiresAt).getTime() - now;
  const blocked = blockedReason ?? (msLeft !== null && msLeft <= 0 ? "Expired" : null);

  return (
    <div className="flex flex-col items-center gap-4">
      <div ref={qrWrapRef} className="relative rounded-3xl border-4 border-slate-900 bg-white p-2">
        <QRCodeSVG value={qrToken} size={240} level="M" marginSize={2} fgColor="#0f172a" bgColor="#ffffff" />
        {blocked && (
          <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-white/90">
            <span className="rotate-[-12deg] rounded-xl border-4 border-red-600 px-4 py-1 text-3xl font-black uppercase text-red-600">
              {blocked}
            </span>
          </div>
        )}
      </div>

      <div className="text-center">
        <p className="text-sm font-medium uppercase tracking-widest text-slate-500">Backup PIN</p>
        <p className="font-mono text-5xl font-black tracking-[0.15em] text-slate-900" aria-label={`PIN ${pinCode.split("").join(" ")}`}>
          {pinSpaced(pinCode)}
        </p>
      </div>

      <p
        className={`flex items-center gap-2 rounded-full px-4 py-2 text-base font-semibold ${
          blocked ? "bg-red-100 text-red-800" : "bg-emerald-100 text-emerald-900"
        }`}
        aria-live="off"
      >
        <Clock size={18} />
        {blocked ? blocked : msLeft === null ? "…" : `Expires in ${formatCountdown(msLeft)}`}
      </p>
    </div>
  );
}
