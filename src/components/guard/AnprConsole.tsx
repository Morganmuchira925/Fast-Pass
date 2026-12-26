"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, ArrowLeft, Ban, CheckCircle2, ImageUp, Keyboard, Loader2, LogIn, LogOut, SearchX } from "lucide-react";
import { Toasts } from "@/components/ui/Toasts";
import { useToasts } from "@/hooks/useToasts";
import { readPlate, type OcrEngine, type PlateCandidate } from "@/lib/anpr";
import { matchPlateFromCache, type EnrichedMatch } from "@/lib/anpr-cache";
import { canvasFromFile } from "@/lib/anpr-capture";
import { TesseractOcr } from "@/lib/anpr-tesseract";
import type { GateAction } from "@/lib/constants";
import { feedback } from "@/lib/feedback";
import { logEvent } from "@/lib/guard-api";
import { DENY_MESSAGES } from "@/lib/pass-status";
import { normalizePlate } from "@/lib/plate";
import { PlateCamera } from "./PlateCamera";
import { unitLabel } from "./UnitPicker";

type Status = "idle" | "reading" | "matching";

const act = "flex h-16 w-full items-center justify-center gap-2 rounded-2xl text-xl font-black disabled:opacity-40";

export function AnprConsole() {
  const { toasts, notify, dismiss } = useToasts();
  const [status, setStatus] = useState<Status>("idle");
  const [progress, setProgress] = useState<number | null>(null);
  const [plate, setPlate] = useState("");
  const [candidates, setCandidates] = useState<PlateCandidate[]>([]);
  const [matches, setMatches] = useState<EnrichedMatch[] | null>(null);
  const [searched, setSearched] = useState("");
  const [cacheEmpty, setCacheEmpty] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const engine = useRef<OcrEngine | null>(null);
  const intentIds = useRef(new Map<string, string>());
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const e = engine;
    return () => void e.current?.dispose?.();
  }, []);

  const getEngine = () => (engine.current ??= new TesseractOcr("/tesseract", setProgress));

  const runMatch = useCallback(async (p: string) => {
    const clean = normalizePlate(p);
    if (clean.length < 2) return;
    setStatus("matching");
    intentIds.current.clear();
    const { matches: m, cacheEmpty: empty } = await matchPlateFromCache(clean);
    setMatches(m);
    setSearched(clean);
    setCacheEmpty(empty);
    setStatus("idle");
    const best = m[0];
    feedback(!best ? "RED" : best.match.exact ? "GREEN" : "AMBER");
  }, []);

  const handleImage = useCallback(
    async (image: HTMLCanvasElement) => {
      setStatus("reading");
      setProgress(null);
      setOcrError(null);
      setMatches(null);
      try {
        const read = await readPlate(getEngine(), image);
        setCandidates(read.candidates);
        const top = read.candidates[0];
        if (!top) {
          setStatus("idle");
          notify("warn", "Couldn't read a plate. Try again closer, or type it in.");
          return;
        }
        setPlate(top.plate);
        await runMatch(top.plate);
      } catch {
        setStatus("idle");
        setOcrError("The plate reader couldn't start on this device. Type the plate in below instead.");
      }
    },
    [notify, runMatch],
  );

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      await handleImage(await canvasFromFile(file));
    } catch {
      notify("error", "Couldn't open that photo.");
    }
  }

  async function log(em: EnrichedMatch, action: GateAction) {
    const { match } = em;
    const key = `${match.kind}:${match.kind === "PASS" ? match.pass.id : match.vehicle.id}:${action}`;
    let id = intentIds.current.get(key);
    if (!id) intentIds.current.set(key, (id = crypto.randomUUID()));

    setBusyKey(key);
    const registered = match.kind === "PASS" ? match.pass.vehiclePlate : match.vehicle.plateNumber;
    const res = await logEvent({
      id,
      passId: match.kind === "PASS" ? match.pass.id : null,
      unitId: match.kind === "PASS" ? match.pass.unitId : match.vehicle.unitId,
      action,
      verificationMethod: "ANPR",
      capturedPlate: searched,
      notes:
        match.kind === "RESIDENT_VEHICLE"
          ? `Resident vehicle (ANPR)${match.exact ? "" : ` · close match to ${registered}`}`
          : match.exact
            ? null
            : `ANPR close match to ${registered}`,
      timestamp: new Date().toISOString(),
    });
    setBusyKey(null);

    if (!res.ok) return notify("error", res.error);
    if (res.data.status === "DENIED") {
      feedback("RED");
      return notify("error", res.data.message ?? "Entry was not allowed.");
    }
    feedback("OK");
    const verb = action === "ENTRY" ? "Entry" : "Exit";
    notify("success", `${verb} logged · ${searched}${res.data.queued ? " · saved offline" : ""}`);
    setMatches(null);
    setPlate("");
    setCandidates([]);
  }

  const busy = status !== "idle";

  return (
    <div className="flex flex-col gap-5">
      <Toasts toasts={toasts} dismiss={dismiss} />

      <a href="/guard" className="inline-flex h-12 w-fit items-center gap-2 rounded-xl border-4 border-black px-4 font-black active:bg-black active:text-white">
        <ArrowLeft size={20} /> BACK TO VERIFY
      </a>

      <PlateCamera onCapture={(c) => void handleImage(c)} disabled={busy} />

      <div className="grid grid-cols-2 gap-3">
        <button onClick={() => fileRef.current?.click()} disabled={busy} className="flex h-14 items-center justify-center gap-2 rounded-xl border-4 border-black font-black active:bg-black active:text-white disabled:opacity-40">
          <ImageUp /> UPLOAD PHOTO
        </button>
        <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} />
        <div className="flex h-14 items-center justify-center gap-2 rounded-xl bg-slate-200 px-2 text-center text-sm font-bold">
          <Keyboard size={18} className="shrink-0" /> or type the plate below
        </div>
      </div>

      {status === "reading" && (
        <p className="flex items-center justify-center gap-3 rounded-2xl bg-black p-4 text-xl font-black text-white" role="status">
          <Loader2 className="animate-spin" /> Reading plate{progress !== null ? ` ${Math.round(progress * 100)}%` : "…"}
        </p>
      )}
      {ocrError && <p role="alert" className="rounded-2xl bg-amber-300 p-3 font-bold text-black">{ocrError}</p>}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runMatch(plate);
        }}
        className="flex flex-col gap-2"
      >
        <label htmlFor="plate" className="text-sm font-bold">Plate (edit if the reader got it wrong)</label>
        <div className="flex gap-2">
          <input
            id="plate"
            value={plate}
            onChange={(e) => setPlate(e.target.value.toUpperCase())}
            autoCapitalize="characters"
            autoComplete="off"
            placeholder="KDA 123A"
            className="h-16 min-w-0 flex-1 rounded-xl border-4 border-black px-4 font-mono text-3xl font-black uppercase outline-none"
          />
          <button disabled={busy || normalizePlate(plate).length < 2} className="h-16 rounded-xl bg-black px-6 text-xl font-black text-white active:bg-slate-700 disabled:opacity-40">
            MATCH
          </button>
        </div>
        {candidates.length > 1 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-slate-600">Other readings:</span>
            {candidates.slice(1).map((c) => (
              <button key={c.plate} type="button" onClick={() => { setPlate(c.plate); void runMatch(c.plate); }} className="h-10 rounded-full border-2 border-black px-3 font-mono font-black">
                {c.plate}
              </button>
            ))}
          </div>
        )}
      </form>

      {cacheEmpty && matches && (
        <p role="alert" className="rounded-2xl bg-amber-300 p-3 font-bold text-black">
          This device hasn&apos;t downloaded vehicle/pass data yet, so matching is incomplete. Connect once to sync.
        </p>
      )}

      {matches && matches.length === 0 && (
        <div className="rounded-3xl bg-red-700 p-5 text-white" role="alert">
          <p className="flex items-center gap-2 text-3xl font-black"><SearchX size={34} /> NO MATCH</p>
          <p className="mt-1 font-mono text-3xl font-black">{searched}</p>
          <p className="mt-2 text-lg font-semibold">No registered resident vehicle or pass is linked to this plate. Verify the visitor by QR or PIN, or use Walk-in.</p>
          <a href="/guard" className="mt-4 flex h-14 items-center justify-center rounded-2xl bg-white text-xl font-black text-black">GO TO QR / PIN</a>
        </div>
      )}

      {matches?.map((em) => {
        const m = em.match;
        const key = `${m.kind}:${m.kind === "PASS" ? m.pass.id : m.vehicle.id}`;
        const registered = m.kind === "PASS" ? m.pass.vehiclePlate : m.vehicle.plateNumber;
        const ev = m.kind === "PASS" ? m.evaluation : null;
        const canEnter = m.kind === "RESIDENT_VEHICLE" || ev?.state !== "RED";
        const canExit = m.kind === "RESIDENT_VEHICLE" || m.pass.insideCount > 0;
        const tone = !m.exact ? "bg-amber-400 text-black" : ev?.state === "RED" ? "bg-red-700 text-white" : ev?.state === "AMBER" ? "bg-amber-400 text-black" : "bg-green-600 text-white";
        const ToneIcon = ev?.state === "RED" ? Ban : m.exact && ev?.state !== "AMBER" ? CheckCircle2 : AlertTriangle;

        return (
          <div key={key} className="overflow-hidden rounded-3xl border-4 border-black bg-white">
            <div className={`flex items-center gap-3 p-4 ${tone}`}>
              <ToneIcon size={40} className="shrink-0" />
              <div className="min-w-0">
                <p className="text-2xl font-black leading-tight">
                  {m.kind === "RESIDENT_VEHICLE" ? "RESIDENT VEHICLE" : `VISITOR PASS · ${m.pass.visitorName}`}
                </p>
                {!m.exact && <p className="font-bold">CLOSE MATCH — compare the plate by eye</p>}
                {ev?.state === "RED" && <p className="font-bold">{DENY_MESSAGES[ev.reason ?? "NOT_FOUND"]}</p>}
                {ev?.warnings.map((w) => <p key={w} className="font-bold">{w}</p>)}
              </div>
            </div>
            <div className="p-4">
              <p className="text-lg font-semibold text-slate-600">Read <span className="font-mono font-black text-black">{searched}</span>{!m.exact && <> · registered <span className="font-mono font-black text-black">{registered}</span></>}</p>
              {em.unit && <p className="text-3xl font-black">{unitLabel(em.unit)}</p>}
              {em.unit && <p className="text-xl font-semibold">{em.unit.residentName}</p>}
              {m.kind === "RESIDENT_VEHICLE" && (m.vehicle.makeModel || m.vehicle.color) && (
                <p className="text-lg text-slate-700">{[m.vehicle.color, m.vehicle.makeModel].filter(Boolean).join(" ")}</p>
              )}
              <div className="mt-4 grid gap-3">
                {canEnter && (
                  <button onClick={() => void log(em, "ENTRY")} disabled={busyKey !== null} className={`${act} ${m.exact ? "bg-green-600 text-white active:bg-green-800" : "bg-amber-400 text-black active:bg-amber-500"}`}>
                    <LogIn size={28} /> {m.exact ? "LOG ENTRY" : "CONFIRM & LOG ENTRY"}
                  </button>
                )}
                {canExit && (
                  <button onClick={() => void log(em, "EXIT")} disabled={busyKey !== null} className={`${act} bg-black text-white active:bg-slate-700`}>
                    <LogOut size={28} /> LOG EXIT
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
