"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Delete, Eye, EyeOff, KeyRound, RotateCcw } from "lucide-react";

const PIN_LENGTH = 6;
const SUBMIT_DELAY_MS = 180;

function tapHaptic() {
  try {
    navigator.vibrate?.(10);
  } catch {
    /* haptics are best-effort */
  }
}

export function PinPad({ onSubmit, disabled }: { onSubmit: (pin: string) => void; disabled?: boolean }) {
  const [digits, setDigits] = useState("");
  const [showDigits, setShowDigits] = useState(true);
  const [pressedKey, setPressedKey] = useState<string | null>(null);

  const onSubmitRef = useRef(onSubmit);
  onSubmitRef.current = onSubmit;
  const pressTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flashKey = useCallback((id: string) => {
    clearTimeout(pressTimerRef.current);
    setPressedKey(id);
    pressTimerRef.current = setTimeout(() => setPressedKey(null), 110);
  }, []);

  const press = useCallback(
    (d: string) => {
      if (disabled) return;
      setDigits((p) => {
        if (p.length >= PIN_LENGTH) return p;
        tapHaptic();
        return p + d;
      });
    },
    [disabled],
  );

  const back = useCallback(() => {
    if (disabled) return;
    setDigits((p) => {
      if (!p.length) return p;
      tapHaptic();
      return p.slice(0, -1);
    });
  }, [disabled]);

  const clear = useCallback(() => {
    if (disabled) return;
    setDigits((p) => {
      if (!p.length) return p;
      tapHaptic();
      return "";
    });
  }, [disabled]);

  useEffect(() => () => clearTimeout(pressTimerRef.current), []);

  // Brief confirmation pause on the 6th digit so the guard sees it lock in before auto-checking.
  // Pressing Backspace or Clear during this window cancels submission.
  useEffect(() => {
    if (digits.length !== PIN_LENGTH || disabled) return;
    const code = digits;
    const timer = setTimeout(() => {
      setDigits("");
      onSubmitRef.current(code);
    }, SUBMIT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [digits, disabled]);

  // Hardware keyboard + clipboard paste support (tablets with a keyboard, desktop gatehouse PCs).
  useEffect(() => {
    const isEditable = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      return Boolean(el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable));
    };

    const onKey = (e: KeyboardEvent) => {
      if (disabled || e.ctrlKey || e.metaKey || e.altKey || isEditable(e.target)) return;
      if (/^\d$/.test(e.key)) {
        flashKey(e.key);
        press(e.key);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        flashKey("back");
        back();
      } else if (e.key === "Escape") {
        flashKey("clear");
        clear();
      }
    };

    const onPaste = (e: ClipboardEvent) => {
      if (disabled || isEditable(e.target)) return;
      const numeric = (e.clipboardData?.getData("text") ?? "").replace(/\D/g, "").slice(0, PIN_LENGTH);
      if (!numeric) return;
      e.preventDefault();
      tapHaptic();
      setDigits(numeric);
    };

    window.addEventListener("keydown", onKey);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("paste", onPaste);
    };
  }, [disabled, press, back, clear, flashKey]);

  const isComplete = digits.length === PIN_LENGTH;
  const actionsDisabled = disabled || digits.length === 0;

  const baseKey =
    "flex select-none touch-manipulation items-center justify-center rounded-2xl border-2 font-black transition-[transform,box-shadow,background-color,color,border-color] duration-75 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-black/30 disabled:pointer-events-none disabled:translate-y-[2px] disabled:opacity-35 disabled:shadow-none";

  const digitClass = (d: string) =>
    `${baseKey} h-16 md:h-14 border-black text-3xl tabular-nums ${
      pressedKey === d
        ? "translate-y-[3px] bg-black text-white shadow-[0_1px_0_0_#000]"
        : "bg-white text-black shadow-[0_4px_0_0_#000] hover:bg-slate-50 active:translate-y-[3px] active:bg-black active:text-white active:shadow-[0_1px_0_0_#000]"
    }`;

  const renderSlot = (i: number) => {
    const filled = i < digits.length;
    const active = !disabled && !isComplete && i === digits.length;
    const cls = filled
      ? isComplete
        ? "border-green-700 bg-green-600 text-white scale-[1.03]"
        : "border-black bg-black text-white"
      : active
        ? "border-black bg-white ring-2 ring-black/15"
        : "border-slate-300 bg-white text-slate-400";

    return (
      <div
        key={i}
        className={`flex h-14 flex-1 max-w-12 items-center justify-center rounded-xl border-2 font-mono text-2xl sm:text-3xl font-black transition-all duration-100 ${cls}`}
      >
        {filled ? (showDigits ? digits[i] : "•") : active ? <span className="h-6 w-0.5 rounded-full bg-black animate-pulse" aria-hidden="true" /> : null}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-3 rounded-3xl border-4 border-black bg-slate-100 p-4">
      {/* Header row: label + visibility toggle */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`flex size-8 shrink-0 items-center justify-center rounded-xl border-2 ${
              isComplete ? "border-green-700 bg-green-600 text-white" : "border-black bg-white text-black"
            }`}
            aria-hidden="true"
          >
            {isComplete ? <Check size={18} strokeWidth={3} /> : <KeyRound size={16} strokeWidth={2.5} />}
          </span>
          <div className="min-w-0 leading-tight">
            <p className="text-sm font-black uppercase tracking-wide text-black">Backup PIN</p>
            <p className="truncate text-xs font-semibold text-slate-600">
              {isComplete ? "Checking pass…" : `${digits.length} of ${PIN_LENGTH} · auto-checks`}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowDigits((v) => !v)}
          aria-pressed={!showDigits}
          aria-label={showDigits ? "Hide entered digits" : "Show entered digits"}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border-2 border-black bg-white px-2.5 text-xs font-black uppercase tracking-wide text-black transition-colors hover:bg-slate-50 active:bg-black active:text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-black/30"
        >
          {showDigits ? <EyeOff size={15} strokeWidth={2.5} aria-hidden="true" /> : <Eye size={15} strokeWidth={2.5} aria-hidden="true" />}
          <span>{showDigits ? "Hide" : "Show"}</span>
        </button>
      </div>

      {/* 3 + 3 grouped slot display matching the visitor's pass */}
      <div
        className="flex items-center justify-center gap-1.5 rounded-2xl border-2 border-black/15 bg-white/70 px-2 py-2.5"
        role="status"
        aria-live="polite"
        aria-label={`${digits.length} of ${PIN_LENGTH} digits entered`}
      >
        {[0, 1, 2].map(renderSlot)}
        <span className="mx-0.5 h-1 w-3 shrink-0 rounded-full bg-slate-400" aria-hidden="true" />
        {[3, 4, 5].map(renderSlot)}
      </div>

      {/* Keypad */}
      <div className="grid grid-cols-3 gap-2.5" role="group" aria-label="PIN keypad">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => press(d)}
            disabled={disabled || isComplete}
            className={digitClass(d)}
          >
            {d}
          </button>
        ))}

        <button
          type="button"
          onClick={clear}
          disabled={actionsDisabled}
          aria-label="Clear all digits"
          className={`${baseKey} h-16 md:h-14 flex-col gap-0.5 text-[11px] uppercase leading-none tracking-wider ${
            pressedKey === "clear"
              ? "translate-y-[3px] border-red-800 bg-red-700 text-white shadow-[0_1px_0_0_#991b1b]"
              : "border-red-700 bg-red-50 text-red-800 shadow-[0_4px_0_0_#991b1b] hover:bg-red-100 active:translate-y-[3px] active:bg-red-700 active:text-white active:shadow-[0_1px_0_0_#991b1b]"
          }`}
        >
          <RotateCcw size={18} strokeWidth={2.75} aria-hidden="true" />
          <span>Clear</span>
        </button>

        <button
          type="button"
          onClick={() => press("0")}
          disabled={disabled || isComplete}
          className={digitClass("0")}
        >
          0
        </button>

        <button
          type="button"
          onClick={back}
          disabled={actionsDisabled}
          aria-label="Delete last digit"
          className={`${baseKey} h-16 md:h-14 ${
            pressedKey === "back"
              ? "translate-y-[3px] border-black bg-black text-white shadow-[0_1px_0_0_#000]"
              : "border-black bg-slate-200 text-black shadow-[0_4px_0_0_#000] hover:bg-slate-300 active:translate-y-[3px] active:bg-black active:text-white active:shadow-[0_1px_0_0_#000]"
          }`}
        >
          <Delete size={28} strokeWidth={2.5} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
