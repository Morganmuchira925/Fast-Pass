"use client";
import { useRef, useState } from "react";
import { Check, Copy, Download, MessageCircle, Share2 } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { PassQr } from "@/components/PassQr";
import { formatWhen, VISITOR_LABEL } from "@/lib/format";
import { buildInviteText, svgToPngBlob, whatsappUrl } from "@/lib/share";
import type { Pass } from "@/db";
import type { UnitInfo } from "@/lib/view-types";

export function PassCardModal({
  pass,
  unit,
  onClose,
}: {
  pass: Pass | null;
  unit: UnitInfo;
  onClose: () => void;
}) {
  return (
    <Sheet open={pass !== null} onClose={onClose} title="Visitor pass">
      {pass && <PassCardBody pass={pass} unit={unit} />}
    </Sheet>
  );
}

function PassCardBody({ pass, unit }: { pass: Pass; unit: UnitInfo }) {
  const qrRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const unitLabel = `${unit.block ? `Block ${unit.block}, ` : ""}Unit ${unit.unitNumber}`;
  const inviteText = () =>
    buildInviteText({
      visitorName: pass.visitorName,
      residentName: unit.residentName,
      unitLabel,
      link: `${window.location.origin}/p/${pass.qrToken}`,
      pin: pass.pinCode,
      expires: formatWhen(pass.expiresAt),
    });

  const blockedReason = pass.status === "REVOKED" ? "Revoked" : pass.status === "USED" ? "Used" : null;

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(inviteText());
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setNote("Couldn't copy automatically — long-press the PIN and share it manually.");
    }
  }

  async function nativeShare() {
    const text = inviteText();
    try {
      const svg = qrRef.current?.querySelector("svg");
      if (svg && typeof navigator.canShare === "function") {
        const file = new File([await svgToPngBlob(svg)], `pass-${pass.pinCode}.png`, { type: "image/png" });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], text });
          return;
        }
      }
      if (navigator.share) await navigator.share({ text });
      else await copyInvite();
    } catch (e) {
      if ((e as DOMException).name !== "AbortError") setNote("Sharing isn't available on this device.");
    }
  }

  async function downloadQr() {
    try {
      const svg = qrRef.current?.querySelector("svg");
      if (!svg) return;
      const url = URL.createObjectURL(await svgToPngBlob(svg));
      const a = document.createElement("a");
      a.href = url;
      a.download = `gate-pass-${pass.visitorName.replace(/\W+/g, "-").toLowerCase()}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setNote("Couldn't create the image on this device.");
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="text-center">
        <p className="text-2xl font-bold">{pass.visitorName}</p>
        <p className="text-slate-600">
          {VISITOR_LABEL[pass.visitorType]}
          {pass.vehiclePlate ? ` · ${pass.vehiclePlate}` : ""} · {pass.maxUses} {pass.maxUses === 1 ? "entry" : "entries"}
        </p>
      </div>

      <PassQr qrToken={pass.qrToken} pinCode={pass.pinCode} expiresAt={pass.expiresAt} blockedReason={blockedReason} qrWrapRef={qrRef} />

      <p className="text-center text-sm text-slate-600">
        Valid <span suppressHydrationWarning>{formatWhen(pass.validFrom)}</span> →{" "}
        <span suppressHydrationWarning>{formatWhen(pass.expiresAt)}</span>
      </p>

      <div className="grid gap-3">
        <a
          href={whatsappUrl(pass.visitorPhone, inviteText())}
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-16 items-center justify-center gap-3 rounded-2xl bg-[#25D366] text-xl font-bold text-slate-950 active:brightness-90"
        >
          <MessageCircle /> Share via WhatsApp
        </a>
        <div className="grid grid-cols-3 gap-2">
          <button onClick={copyInvite} className="flex h-14 flex-col items-center justify-center rounded-xl bg-slate-100 text-sm font-semibold active:bg-slate-200">
            {copied ? <Check size={20} className="text-emerald-600" /> : <Copy size={20} />}
            {copied ? "Copied" : "Copy invite"}
          </button>
          <button onClick={nativeShare} className="flex h-14 flex-col items-center justify-center rounded-xl bg-slate-100 text-sm font-semibold active:bg-slate-200">
            <Share2 size={20} /> Share
          </button>
          <button onClick={downloadQr} className="flex h-14 flex-col items-center justify-center rounded-xl bg-slate-100 text-sm font-semibold active:bg-slate-200">
            <Download size={20} /> Save QR
          </button>
        </div>
        {note && <p role="status" className="text-center text-sm text-amber-800">{note}</p>}
      </div>
    </div>
  );
}
