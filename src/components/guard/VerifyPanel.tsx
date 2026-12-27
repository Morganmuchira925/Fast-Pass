"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Car, CheckCircle2, Keyboard, Loader2, QrCode, UserPlus, XCircle } from "lucide-react";
import type { ToastTone } from "@/components/ui/Toasts";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import type { GateAction } from "@/lib/constants";
import { feedback } from "@/lib/feedback";
import { logEvent, verify, type VerifyInput } from "@/lib/guard-api";
import { DENY_MESSAGES } from "@/lib/pass-status";
import { normalizePlate } from "@/lib/plate";
import type { UnitInfo } from "@/lib/view-types";
import type { VerificationResult } from "@/lib/verification-types";
import { ManualEntrySheet } from "./ManualEntrySheet";
import { PackageSheet } from "./PackageSheet";
import { PinPad } from "./PinPad";
import { QrScanner } from "./QrScanner";
import { ResultPanel } from "./ResultPanel";

type Via = "QR_SCAN" | "PIN_ENTRY";
type View =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "result"; via: Via; result: VerificationResult }
  | { kind: "done"; tone: "success" | "error" | "info"; text: string };

const DONE_STYLE = {
  success: { cls: "bg-green-600 text-white", Icon: CheckCircle2 },
  info: { cls: "bg-black text-white", Icon: CheckCircle2 },
  error: { cls: "bg-red-700 text-white", Icon: XCircle },
} as const;

export function VerifyPanel({
  units,
  notify,
  onLogged,
}: {
  units: UnitInfo[];
  notify: (tone: ToastTone, text: string) => void;
  onLogged: () => void;
}) {
  const [mode, setMode] = useState<"qr" | "pin">("qr");
  const [view, setView] = useState<View>({ kind: "idle" });
  const [plate, setPlate] = useState("");
  const [pending, setPending] = useState(false);
  const [packageOpen, setPackageOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  /** Camera is OFF by default and switched off again after every scan. */
  const [cameraOn, setCameraOn] = useState(false);

  const wide = useMediaQuery("(min-width: 768px)");
  const resetTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** One id per (pass, action) intent so a retry after a network blip can't double-log. */
  const intentIds = useRef(new Map<string, string>());
  /** Blocks a second detection while one scan is still being processed. */
  const scanLock = useRef(false);

  useEffect(() => () => clearTimeout(resetTimer.current), []);

  const toIdle = useCallback(() => {
    clearTimeout(resetTimer.current);
    scanLock.current = false;
    setCameraOn(false);
    intentIds.current.clear();
    setPlate("");
    setView({ kind: "idle" });
  }, []);

  const runVerify = useCallback(
    async (input: VerifyInput, via: Via) => {
      clearTimeout(resetTimer.current);
      setCameraOn(false);
      setView({ kind: "checking" });
      intentIds.current.clear();
      const res = await verify(input);
      if (!res.ok) {
        feedback("RED");
        notify("error", res.error);
        scanLock.current = false;
        setView({ kind: "idle" });
        return;
      }
      feedback(res.data.state);
      setPlate(res.data.pass?.vehiclePlate ?? "");
      setView({ kind: "result", via, result: res.data });
    },
    [notify],
  );

  const onQr = useCallback(
    (text: string) => {
      if (scanLock.current) return; // one scan at a time
      scanLock.current = true;
      void runVerify({ qrToken: text }, "QR_SCAN");
    },
    [runVerify],
  );
  const onPin = useCallback((pin: string) => void runVerify({ pin }, "PIN_ENTRY"), [runVerify]);

  async function submitAction(action: GateAction) {
    if (view.kind !== "result" || pending) return;
    const { result, via } = view;
    const key = `${result.pass?.id ?? "none"}:${action}`;
    let id = intentIds.current.get(key);
    if (!id) {
      id = crypto.randomUUID();
      intentIds.current.set(key, id);
    }
    const p = normalizePlate(plate);

    setPending(true);
    const res = await logEvent({
      id,
      passId: result.pass?.id ?? null,
      unitId: result.unit?.id ?? null,
      action,
      verificationMethod: via,
      capturedPlate: action !== "DENIED" && p.length >= 2 ? p : null,
      notes: action === "DENIED" ? `Denied: ${DENY_MESSAGES[result.reason ?? "NOT_FOUND"]}` : null,
      timestamp: new Date().toISOString(),
    });
    setPending(false);

    if (!res.ok) {
      notify("error", res.error); // stay on the result so the guard can retry (same id → idempotent)
      return;
    }
    onLogged();
    const name = result.pass?.visitorName ?? "Visitor";
    if (res.data.status === "DENIED") {
      feedback("RED");
      setView({ kind: "done", tone: "error", text: res.data.message ?? "Entry was not allowed." });
      return;
    }
    feedback("OK");
    const text =
      res.data.status === "DUPLICATE"
        ? "Already logged"
        : action === "ENTRY"
          ? `Entry logged · ${name}`
          : action === "EXIT"
            ? `Exit logged · ${name}`
            : "Denial logged";
    setView({
      kind: "done",
      tone: res.data.status === "DUPLICATE" ? "info" : "success",
      text: res.data.queued ? `${text} · saved offline` : text,
    });
    resetTimer.current = setTimeout(toIdle, 1400);
  }

  const scanning = cameraOn && view.kind === "idle";
  const checking = view.kind === "checking";

  /* ------------------------------ result / done ----------------------------- */
  if (view.kind === "result") {
    const { result, via } = view;
    return (
      <>
        <ResultPanel
          result={result}
          plate={plate}
          onPlate={setPlate}
          pending={pending}
          onEntry={() => void submitAction("ENTRY")}
          onExit={() => void submitAction("EXIT")}
          onDeny={() => void submitAction("DENIED")}
          onPackage={() => setPackageOpen(true)}
          onDismiss={toIdle}
        />
        <PackageSheet
          open={packageOpen}
          onClose={() => setPackageOpen(false)}
          units={units}
          fixedUnitId={result.unit?.id ?? null}
          initialCourier={result.pass?.visitorType === "DELIVERY" ? result.pass.visitorName : ""}
          passId={result.pass?.id ?? null}
          method={via}
          notify={notify}
          onLogged={() => {
            onLogged();
            toIdle();
          }}
        />
      </>
    );
  }

  if (view.kind === "done") {
    const { cls, Icon } = DONE_STYLE[view.tone];
    return (
      <div className={`flex min-h-[50dvh] flex-col items-center justify-center gap-4 rounded-3xl p-6 text-center ${cls}`} role="status">
        <Icon size={96} strokeWidth={2.5} />
        <p className="text-4xl font-black">{view.text}</p>
        {view.tone === "error" && (
          <button onClick={toIdle} className="mt-2 h-16 rounded-2xl bg-white px-8 text-2xl font-black text-black">SCAN NEXT</button>
        )}
      </div>
    );
  }

  /* --------------------------------- idle ---------------------------------- */
  const modeBtn = (m: "qr" | "pin", label: string, Icon: typeof QrCode) => (
    <button
      onClick={() => {
        setMode(m);
        if (m === "pin") setCameraOn(false);
      }}
      aria-pressed={mode === m}
      className={`flex h-16 flex-1 items-center justify-center gap-2 rounded-2xl border-4 border-black text-xl font-black ${
        mode === m ? "bg-black text-white" : "bg-white text-black"
      }`}
    >
      <Icon size={26} /> {label}
    </button>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-3 md:hidden">
        {modeBtn("qr", "SCAN QR", QrCode)}
        {modeBtn("pin", "ENTER PIN", Keyboard)}
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <div className={mode === "qr" || wide ? "block" : "hidden"}>
          <QrScanner active={scanning} onDetect={onQr} onStart={() => setCameraOn(true)} onStop={() => setCameraOn(false)} />
        </div>
        <div className={`relative ${mode === "pin" || wide ? "block" : "hidden"}`}>
          <PinPad onSubmit={onPin} disabled={checking} />
        </div>
      </div>

      {checking && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/80 text-white" role="status">
          <Loader2 size={72} className="animate-spin" />
          <p className="text-3xl font-black">Checking…</p>
        </div>
      )}

      {/* Plain anchor (full navigation) so the service worker can serve the page offline. */}
      <a
        href="/guard/anpr"
        className="flex h-16 items-center justify-center gap-3 rounded-2xl border-4 border-black bg-white text-xl font-black active:bg-slate-200"
      >
        <Car /> READ LICENSE PLATE (ANPR)
      </a>

      <button
        onClick={() => setManualOpen(true)}
        className="flex h-16 items-center justify-center gap-3 rounded-2xl border-4 border-black bg-white text-xl font-black active:bg-slate-200"
      >
        <UserPlus /> WALK-IN / NO PASS
      </button>

      <ManualEntrySheet open={manualOpen} onClose={() => setManualOpen(false)} units={units} notify={notify} onLogged={onLogged} />
    </div>
  );
}