"use client";
import { useEffect, useRef, useState } from "react";
import { Delete } from "lucide-react";

export function PinPad({ onSubmit, disabled }: { onSubmit: (pin: string) => void; disabled?: boolean }) {
  const [digits, setDigits] = useState("");
  const onSubmitRef = useRef(onSubmit);
  onSubmitRef.current = onSubmit;

  const press = (d: string) => !disabled && setDigits((p) => (p.length < 6 ? p + d : p));
  const back = () => setDigits((p) => p.slice(0, -1));

  // Auto-submit on the 6th digit, then clear so the pad is ready for the next visitor.
  useEffect(() => {
    if (digits.length === 6 && !disabled) {
      onSubmitRef.current(digits);
      setDigits("");
    }
  }, [digits, disabled]);

  // Hardware keyboard support (tablets with a keyboard, desktop gatehouse PCs).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") back();
      else if (e.key === "Escape") setDigits("");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled]);

  const key =
    "flex h-20 items-center justify-center rounded-2xl border-4 border-black bg-white text-4xl font-black text-black active:bg-black active:text-white disabled:opacity-40";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-center gap-2" role="status" aria-label={`${digits.length} of 6 digits entered`}>
        {Array.from({ length: 6 }, (_, i) => (
          <div
            key={i}
            className={`flex h-16 w-12 items-center justify-center rounded-xl border-4 font-mono text-4xl font-black ${
              i < digits.length ? "border-black bg-black text-white" : "border-slate-400 bg-white"
            }`}
          >
            {i < digits.length ? "•" : ""}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-3">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button key={d} onClick={() => press(d)} disabled={disabled} className={key}>
            {d}
          </button>
        ))}
        <button onClick={() => setDigits("")} disabled={disabled} className={`${key} text-1xl`} aria-label="Clear">
          CLEAR
        </button>
        <button onClick={() => press("0")} disabled={disabled} className={key}>
          0
        </button>
        <button onClick={back} disabled={disabled} className={key} aria-label="Delete last digit">
          <Delete size={36} />
        </button>
      </div>
    </div>
  );
}
