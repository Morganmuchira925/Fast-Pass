import { Clock } from "lucide-react";
import { AppIcon } from "@/components/brand/Logo";

const N = 25;

/** Deterministic pseudo-random bit so the decorative QR looks the same on server and client. */
const bit = (x: number, y: number) => (((x * 374761393 + y * 668265263) ^ (x * y * 2246822519)) >>> 0) % 100 < 46;

function filled(x: number, y: number): boolean {
  for (const [cx, cy] of [[0, 0], [N - 7, 0], [0, N - 7]] as const) {
    const dx = x - cx;
    const dy = y - cy;
    if (dx >= -1 && dx <= 7 && dy >= -1 && dy <= 7) {
      if (dx < 0 || dy < 0 || dx > 6 || dy > 6) return false; // quiet border around finder
      const ring = Math.max(Math.abs(dx - 3), Math.abs(dy - 3));
      return ring === 3 || ring <= 1;
    }
  }
  return bit(x, y);
}

/** Decorative sample pass for the landing page. Not a real code. */
export function PassPreview() {
  const cells: { x: number; y: number }[] = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (filled(x, y)) cells.push({ x, y });

  return (
    <div aria-hidden="true" className="animate-float-card w-72 rounded-3xl bg-white p-5 text-slate-900 shadow-2xl shadow-emerald-500/20 ring-1 ring-white/20">
      <div className="mb-3 flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-slate-500">
          <AppIcon className="size-4 rounded" /> Gate pass
        </span>
        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">Sample</span>
      </div>
      <p className="text-xl font-extrabold">Kevin Mutua</p>
      <p className="mb-3 text-sm text-slate-600">Guest · Block A, Unit A1</p>
      <div className="rounded-2xl border-4 border-slate-900 bg-white p-2">
        <svg viewBox={`0 0 ${N} ${N}`} className="w-full" shapeRendering="crispEdges">
          {cells.map(({ x, y }) => (
            <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="#0f172a" />
          ))}
        </svg>
      </div>
      <div className="mt-3 text-center">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Backup PIN</p>
        <p className="font-mono text-3xl font-black tracking-[0.18em]">482 913</p>
      </div>
      <p className="mt-3 flex items-center justify-center gap-1.5 rounded-full bg-emerald-100 py-1.5 text-sm font-bold text-emerald-900">
        <Clock size={14} /> Expires in 3h 12m
      </p>
    </div>
  );
}