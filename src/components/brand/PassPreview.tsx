"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  HardHat,
  Loader2,
  Package,
  RotateCcw,
  ScanLine,
  ShieldCheck,
  User,
  type LucideIcon,
} from "lucide-react";

type PassType = "guest" | "courier" | "contractor";
type DemoPhase = "idle" | "scanning" | "verified";

interface SamplePass {
  id: PassType;
  label: string;
  Icon: LucideIcon;
  name: string;
  meta: string;
  pin: string;
  expiry: string;
  alertText: string;
  seed: number;
}

const PASS_ORDER: readonly PassType[] = ["guest", "courier", "contractor"];

const PASSES: Record<PassType, SamplePass> = {
  guest: {
    id: "guest",
    label: "Guest",
    Icon: User,
    name: "Kevin Mutua",
    meta: "Guest · Block A, Unit A1",
    pin: "482 913",
    expiry: "Expires in 3h 12m",
    alertText: "Host alerted · Block A, Unit A1",
    seed: 1,
  },
  courier: {
    id: "courier",
    label: "Courier",
    Icon: Package,
    name: "Apex Express",
    meta: "Courier · North Gate Dropoff",
    pin: "719 304",
    expiry: "Expires in 25m",
    alertText: "Dropoff logged · North Gate",
    seed: 7,
  },
  contractor: {
    id: "contractor",
    label: "Contractor",
    Icon: HardHat,
    name: "Nairobi Solar Works",
    meta: "Contractor · Tower B, Level 4",
    pin: "905 628",
    expiry: "Expires at 17:00",
    alertText: "Manager alerted · Tower B, L4",
    seed: 13,
  },
};

const GRID_SIZE = 21;
const SCAN_DURATION_MS = 900;

/** Deterministic pseudo-random bit so the decorative QR matches on server and client and varies per pass type. */
function isFilled(x: number, y: number, seed: number): boolean {
  for (const [cx, cy] of [
    [0, 0],
    [GRID_SIZE - 7, 0],
    [0, GRID_SIZE - 7],
  ] as const) {
    const dx = x - cx;
    const dy = y - cy;
    if (dx >= -1 && dx <= 7 && dy >= -1 && dy <= 7) {
      if (dx < 0 || dy < 0 || dx > 6 || dy > 6) return false;
      const ring = Math.max(Math.abs(dx - 3), Math.abs(dy - 3));
      return ring === 3 || ring <= 1;
    }
  }
  // Leave clear area in the center for the brass/pine status accent.
  if (x >= 9 && x <= 11 && y >= 9 && y <= 11) return false;

  const h =
    (((x + seed * 17) * 374761393 + (y + seed * 31) * 668265263) ^
      ((x + 1) * (y + 1) * (2246822519 + seed))) >>>
    0;
  return h % 100 < 48;
}

/** Compact illustrated gate barrier that smoothly raises when the pass is verified. */
function GateBarrierIllustration({ phase }: { phase: DemoPhase }) {
  const isOpen = phase === "verified";
  const isScanning = phase === "scanning";

  return (
    <svg
      viewBox="0 0 76 48"
      className="h-10 w-[64px] shrink-0"
      aria-hidden="true"
    >
      {/* Ground line */}
      <line
        x1="4"
        y1="44"
        x2="72"
        y2="44"
        className="stroke-light-outline-variant dark:stroke-dark-outline-variant"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Gatehouse beacon light */}
      <circle
        cx="16"
        cy="22"
        r="4.5"
        className={
          isOpen
            ? "fill-light-primary/20 dark:fill-dark-primary/25 transition-colors duration-300"
            : isScanning
              ? "fill-brand-brass/30 transition-colors duration-300"
              : "fill-brand-brass/15 transition-colors duration-300"
        }
      />
      <circle
        cx="16"
        cy="22"
        r="2.4"
        className={
          isOpen
            ? "fill-light-primary dark:fill-dark-primary transition-colors duration-300"
            : "fill-brand-brass transition-colors duration-300"
        }
      />

      {/* Pivot barrier arm */}
      <g
        style={{
          transformOrigin: "18px 34px",
          transform: isOpen ? "rotate(-42deg)" : "rotate(0deg)",
          transition: "transform 520ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      >
        <rect
          x="17"
          y="32"
          width="48"
          height="4.2"
          rx="2.1"
          className="fill-light-surface-container-lowest stroke-light-outline dark:fill-dark-surface-container-high dark:stroke-dark-outline"
          strokeWidth="0.75"
        />
        {/* Caution / brand stripes */}
        <rect x="26" y="32.3" width="5.5" height="3.6" rx="0.5" fill={isOpen ? "#1B4332" : "#C58B2A"} />
        <rect x="38" y="32.3" width="5.5" height="3.6" rx="0.5" fill={isOpen ? "#1B4332" : "#C58B2A"} />
        <rect x="50" y="32.3" width="5.5" height="3.6" rx="0.5" fill={isOpen ? "#1B4332" : "#C58B2A"} />
        <rect x="60.5" y="32.3" width="4" height="3.6" rx="0.8" fill={isOpen ? "#1B4332" : "#C58B2A"} />
      </g>

      {/* Gate pedestal post */}
      <rect
        x="9"
        y="25"
        width="13"
        height="19"
        rx="2.5"
        className="fill-light-primary-container dark:fill-dark-surface-container-highest"
      />
      {/* Pedestal pivot hub */}
      <circle cx="18" cy="34" r="3" fill="#C58B2A" />
      <circle cx="18" cy="34" r="1.2" fill="#F7FAF8" />

      {/* Right catch post */}
      <rect
        x="62"
        y="35"
        width="5"
        height="9"
        rx="1.5"
        className="fill-light-surface-variant stroke-light-outline-variant dark:fill-dark-surface-container-high dark:stroke-dark-outline-variant"
        strokeWidth="0.75"
      />
    </svg>
  );
}

/** Interactive sample gate pass preview for the landing page. Not a real code. */
export function PassPreview() {
  const [activeType, setActiveType] = useState<PassType>("guest");
  const [phase, setPhase] = useState<DemoPhase>("idle");
  const [copied, setCopied] = useState(false);

  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const scanTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeIndex = PASS_ORDER.indexOf(activeType);
  const activePass = PASSES[activeType];

  const cells: { x: number; y: number }[] = [];
  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      if (isFilled(x, y, activePass.seed)) cells.push({ x, y });
    }
  }

  useEffect(() => {
    return () => {
      if (scanTimerRef.current) clearTimeout(scanTimerRef.current);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  function clearScanTimer() {
    if (scanTimerRef.current) {
      clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }
  }

  function selectPass(id: PassType) {
    clearScanTimer();
    setActiveType(id);
    setPhase("idle");
    setCopied(false);
  }

  function startScanOrReset() {
    clearScanTimer();
    if (phase === "verified") {
      setPhase("idle");
      return;
    }
    if (phase === "scanning") return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      setPhase("verified");
      return;
    }

    setPhase("scanning");
    scanTimerRef.current = setTimeout(() => {
      setPhase("verified");
      scanTimerRef.current = null;
    }, SCAN_DURATION_MS);
  }

  async function copyPin() {
    const rawPin = activePass.pin.replace(/\s+/g, "");
    try {
      await navigator.clipboard.writeText(rawPin);
    } catch {
      // Clipboard may be blocked in insecure contexts; still show feedback briefly.
    }
    setCopied(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopied(false), 1600);
  }

  function handleTabKeyDown(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | null = null;
    if (e.key === "ArrowRight") nextIndex = (index + 1) % PASS_ORDER.length;
    else if (e.key === "ArrowLeft") nextIndex = (index - 1 + PASS_ORDER.length) % PASS_ORDER.length;
    else if (e.key === "Home") nextIndex = 0;
    else if (e.key === "End") nextIndex = PASS_ORDER.length - 1;

    if (nextIndex !== null) {
      const nextId = PASS_ORDER[nextIndex];
      if (!nextId) return;
      e.preventDefault();
      selectPass(nextId);
      tabRefs.current[nextIndex]?.focus();
    }
  }

  const isScanning = phase === "scanning";
  const isVerified = phase === "verified";

  const bracketColor = isVerified
    ? "border-light-primary dark:border-dark-primary"
    : isScanning
      ? "border-brand-brass"
      : "border-light-primary/35 group-hover:border-light-primary/70 dark:border-dark-primary/40 dark:group-hover:border-dark-primary/80";

  return (
    <article
      aria-label="Interactive sample digital gate pass"
      className="flex w-full max-w-[360px] flex-col gap-2.5 rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-5 shadow-xl shadow-light-primary/5 transition-colors duration-state-change ease-state-change dark:border-dark-outline-variant dark:bg-dark-surface-container-low dark:shadow-black/30"
    >
      {/* Card Header */}
      <header className="flex items-center justify-between gap-gutter-sm">
        <div className="inline-flex items-center gap-gutter-xs text-light-primary dark:text-dark-primary">
          <ShieldCheck className="size-[18px]" aria-hidden="true" />
          <span className="font-mono text-mono-meta uppercase">Gate Pass</span>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-light-surface-container px-3 py-1 font-label text-label-sm text-light-on-surface-variant dark:bg-dark-surface-container dark:text-dark-on-surface-variant">
          <span
            className="size-1.5 rounded-full bg-light-primary animate-pulse dark:bg-dark-primary"
            aria-hidden="true"
          />
          Interactive Demo
        </span>
      </header>

      {/* Intuitive Guided Hint */}
      <p className="font-body text-[12.5px] leading-snug text-light-on-surface-variant dark:text-dark-on-surface-variant">
        {isVerified
          ? "Verified! Barrier raised and arrival alert sent."
          : isScanning
            ? "Checking QR signature at the gatehouse…"
            : "Switch pass types, then tap the QR or scan button."}
      </p>

      {/* Sliding Pass Type Switcher */}
      <div
        role="tablist"
        aria-label="Sample pass type"
        className="relative grid grid-cols-3 rounded-full bg-light-surface-container p-1 dark:bg-dark-surface-container"
      >
        {/* Sliding active indicator */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-1 left-1 w-[calc((100%-8px)/3)] rounded-full bg-light-surface-container-lowest shadow-sm transition-transform duration-200 ease-out dark:bg-dark-surface-container-high"
          style={{ transform: `translateX(${activeIndex * 100}%)` }}
        />

        {PASS_ORDER.map((id, index) => {
          const pass = PASSES[id];
          const TabIcon = pass.Icon;
          const selected = pass.id === activeType;
          return (
            <button
              key={pass.id}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              id={`pass-tab-${pass.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls="pass-preview-panel"
              tabIndex={selected ? 0 : -1}
              onClick={() => selectPass(pass.id)}
              onKeyDown={(e) => handleTabKeyDown(e, index)}
              className={
                selected
                  ? "relative z-10 inline-flex cursor-pointer items-center justify-center gap-1 rounded-full px-2 py-1.5 font-label text-label-sm text-light-on-surface transition-colors duration-state-change focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary dark:text-dark-on-surface dark:focus-visible:outline-dark-primary"
                  : "relative z-10 inline-flex cursor-pointer items-center justify-center gap-1 rounded-full px-2 py-1.5 font-label text-label-sm text-light-on-surface-variant transition-colors duration-state-change hover:text-light-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary dark:text-dark-on-surface-variant dark:hover:text-dark-on-surface dark:focus-visible:outline-dark-primary"
              }
            >
              <TabIcon className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{pass.label}</span>
            </button>
          );
        })}
      </div>

      {/* Animated Tab Panel Content */}
      <div
        key={activePass.id}
        id="pass-preview-panel"
        role="tabpanel"
        aria-labelledby={`pass-tab-${activePass.id}`}
        className="animate-demo-swap flex flex-col gap-2.5"
      >
        <div className="flex items-start justify-between gap-gutter-sm">
          <div className="flex flex-col gap-0.5">
            <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
              {activePass.name}
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {activePass.meta}
            </p>
          </div>
          <span
            className={
              isVerified
                ? "inline-flex shrink-0 items-center gap-1 rounded-full bg-light-primary/10 px-2.5 py-1 font-label text-[11px] text-light-primary dark:bg-dark-primary/15 dark:text-dark-primary"
                : "inline-flex shrink-0 items-center gap-1 rounded-full bg-light-surface-container px-2.5 py-1 font-label text-[11px] text-light-on-surface-variant dark:bg-dark-surface-container dark:text-dark-on-surface-variant"
            }
          >
            {isVerified ? (
              <>
                <Check className="size-3" aria-hidden="true" />
                Cleared
              </>
            ) : (
              <>
                <Clock className="size-3" aria-hidden="true" />
                {isScanning ? "Checking" : "Active"}
              </>
            )}
          </span>
        </div>

        {/* Interactive Click-to-Scan QR Viewport */}
        <button
          type="button"
          onClick={startScanOrReset}
          aria-label={isVerified ? "Reset sample pass demo" : "Scan sample QR pass code"}
          className="group relative flex cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-light-outline-variant bg-light-surface-container-low p-3 transition-colors duration-200 hover:border-light-primary/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary dark:border-dark-outline-variant dark:bg-dark-surface-container dark:hover:border-dark-primary/40 dark:focus-visible:outline-dark-primary"
        >
          {/* Corner Viewfinder Brackets */}
          <span aria-hidden="true" className={`pointer-events-none absolute left-2.5 top-2.5 size-3.5 rounded-tl-sm border-l-[2.5px] border-t-[2.5px] transition-colors duration-300 ${bracketColor}`} />
          <span aria-hidden="true" className={`pointer-events-none absolute right-2.5 top-2.5 size-3.5 rounded-tr-sm border-r-[2.5px] border-t-[2.5px] transition-colors duration-300 ${bracketColor}`} />
          <span aria-hidden="true" className={`pointer-events-none absolute bottom-2.5 left-2.5 size-3.5 rounded-bl-sm border-b-[2.5px] border-l-[2.5px] transition-colors duration-300 ${bracketColor}`} />
          <span aria-hidden="true" className={`pointer-events-none absolute bottom-2.5 right-2.5 size-3.5 rounded-br-sm border-b-[2.5px] border-r-[2.5px] transition-colors duration-300 ${bracketColor}`} />

          {/* QR Code SVG */}
          <div className={`relative transition-all duration-300 ${isVerified ? "scale-95 opacity-30 blur-[1px]" : "opacity-100"}`}>
            <svg
              viewBox={`-1 -1 ${GRID_SIZE + 2} ${GRID_SIZE + 2}`}
              fill="none"
              shapeRendering="crispEdges"
              role="img"
              aria-label={`Sample QR pass code for ${activePass.name}`}
              className="size-[128px] rounded-sm bg-[#F1F4F2]"
            >
              <rect x="-1" y="-1" width={GRID_SIZE + 2} height={GRID_SIZE + 2} fill="#F1F4F2" />
              {cells.map(({ x, y }) => (
                <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="#012D1D" />
              ))}
              <rect
                x="9"
                y="9"
                width="3"
                height="3"
                rx="0.5"
                fill={isVerified ? "#1B4332" : "#C58B2A"}
                style={{ shapeRendering: "geometricPrecision" }}
              />
            </svg>
          </div>

          {/* Animated Laser Scan Beam */}
          {isScanning && (
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-5 inset-y-3">
              <div className="animate-scan-beam absolute inset-x-0 top-0 h-[3px] rounded-full bg-brand-brass shadow-[0_0_16px_4px_rgba(197,139,42,0.65)]">
                <div className="absolute -top-6 inset-x-0 h-6 bg-gradient-to-t from-brand-brass/30 to-transparent" />
              </div>
            </div>
          )}

          {/* Verified Checkmark Seal Overlay */}
          {isVerified && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1"
            >
              <span className="relative flex size-14 items-center justify-center">
                <span className="animate-ring-pulse absolute inset-0 rounded-full border-2 border-light-primary dark:border-dark-primary" />
                <span className="animate-verified-pop flex size-14 items-center justify-center rounded-full bg-light-primary text-light-on-primary shadow-lg dark:bg-dark-primary dark:text-dark-on-primary">
                  <CheckCircle2 className="size-8" strokeWidth={2.25} />
                </span>
              </span>
              <span className="animate-demo-swap rounded-full bg-light-surface-container-lowest/95 px-2.5 py-0.5 font-label text-label-sm text-light-primary shadow-sm dark:bg-dark-surface-container-high/95 dark:text-dark-primary">
                Pass verified
              </span>
            </div>
          )}
        </button>

        {/* Backup PIN (Compact inline tap-to-copy row) */}
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="font-mono text-mono-meta uppercase text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Backup PIN
          </span>
          <button
            type="button"
            onClick={() => void copyPin()}
            title="Copy backup PIN"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-[20px] font-bold leading-7 tracking-[1.5px] tabular-nums text-light-on-surface transition-colors duration-state-change hover:bg-light-surface-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary dark:text-dark-on-surface dark:hover:bg-dark-surface-container dark:focus-visible:outline-dark-primary"
          >
            <span>{activePass.pin}</span>
            {copied ? (
              <Check className="size-4 text-light-primary dark:text-dark-primary" aria-hidden="true" />
            ) : (
              <Copy className="size-3.5 text-light-on-surface-variant/70 dark:text-dark-on-surface-variant/70" aria-hidden="true" />
            )}
            <span className="sr-only" role="status">
              {copied ? "PIN copied to clipboard" : ""}
            </span>
          </button>
        </div>

        {/* Live Gate Barrier Mini-Illustration + Status */}
        <div
          role="status"
          aria-live="polite"
          className={
            isVerified
              ? "flex items-center gap-2.5 rounded-lg border border-light-primary/25 bg-light-primary/10 px-2.5 py-1.5 transition-colors duration-300 dark:border-dark-primary/30 dark:bg-dark-primary/10"
              : isScanning
                ? "flex items-center gap-2.5 rounded-lg border border-brand-brass/40 bg-brand-brass/10 px-2.5 py-1.5 transition-colors duration-300"
                : "flex items-center gap-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-low px-2.5 py-1.5 transition-colors duration-300 dark:border-dark-outline-variant dark:bg-dark-surface-container"
          }
        >
          <GateBarrierIllustration phase={phase} />
          <div className="min-w-0 flex-1">
            <p
              className={
                isVerified
                  ? "truncate font-label text-label-sm text-light-primary dark:text-dark-primary"
                  : isScanning
                    ? "truncate font-label text-label-sm text-light-secondary dark:text-dark-secondary"
                    : "truncate font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
              }
            >
              {isVerified
                ? "Barrier open"
                : isScanning
                  ? "Scanning pass…"
                  : activePass.expiry}
            </p>
            <p className="mt-0.5 flex items-center gap-1 truncate font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {isVerified ? (
                <>
                  <BellRing className="size-3 shrink-0 text-light-primary dark:text-dark-primary" aria-hidden="true" />
                  <span className="truncate">{activePass.alertText}</span>
                </>
              ) : isScanning ? (
                <span>Validating token &amp; expiry</span>
              ) : (
                <span>Gate closed · Ready to verify</span>
              )}
            </p>
          </div>
        </div>

        {/* Primary Action Button */}
        <button
          type="button"
          onClick={startScanOrReset}
          disabled={isScanning}
          className={
            isVerified
              ? "inline-flex w-full cursor-pointer items-center justify-center gap-gutter-xs rounded-full border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2.5 font-label text-label-lg text-light-on-surface transition-colors duration-state-change ease-state-change hover:bg-light-surface-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary active:scale-95 dark:border-dark-outline-variant dark:bg-dark-surface-container dark:text-dark-on-surface dark:hover:bg-dark-surface-container-high dark:focus-visible:outline-dark-primary"
              : isScanning
                ? "inline-flex w-full cursor-wait items-center justify-center gap-gutter-xs rounded-full bg-light-secondary-container px-gutter-md py-2.5 font-label text-label-lg text-light-on-secondary-container transition-colors duration-state-change dark:bg-dark-secondary-container dark:text-dark-on-secondary-container"
                : "inline-flex w-full cursor-pointer items-center justify-center gap-gutter-xs rounded-full bg-light-primary px-gutter-md py-2.5 font-label text-label-lg text-light-on-primary transition-colors duration-state-change ease-state-change hover:bg-light-primary-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary active:scale-95 dark:bg-dark-primary dark:text-dark-on-primary dark:hover:opacity-90 dark:focus-visible:outline-dark-primary"
          }
        >
          {isVerified ? (
            <>
              <RotateCcw className="size-[18px] text-light-primary dark:text-dark-primary" aria-hidden="true" />
              <span>Reset demo</span>
            </>
          ) : isScanning ? (
            <>
              <Loader2 className="size-[18px] animate-spin" aria-hidden="true" />
              <span>Verifying pass…</span>
            </>
          ) : (
            <>
              <ScanLine className="size-[18px]" aria-hidden="true" />
              <span>Simulate guard scan</span>
            </>
          )}
        </button>
      </div>
    </article>
  );
}
