"use client";
import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { AlertTriangle, CloudOff, Loader2, RefreshCw, Wifi } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { usePendingCount, useSyncState } from "@/hooks/useSyncState";
import { useNow } from "@/hooks/useNow";
import { timeAgo } from "@/lib/format";
import { getDb } from "@/lib/offline-db";
import { requestSync } from "@/lib/offline-sync";

export function SyncStatusBar() {
  const s = useSyncState();
  const pending = usePendingCount();
  const now = useNow(30_000);
  const issues = useLiveQuery(() => getDb().issues.where("seen").equals(0).toArray(), [], []);
  const [open, setOpen] = useState(false);

  const badge = !s.online
    ? { cls: "bg-red-700 text-white", Icon: CloudOff, text: "OFFLINE" }
    : s.syncing
      ? { cls: "bg-amber-400 text-black", Icon: Loader2, text: "SYNCING…" }
      : { cls: "bg-green-600 text-white", Icon: Wifi, text: "ONLINE" };

  const cacheText =
    s.lastCacheAt === null
      ? "Pass data not downloaded yet"
      : `Pass data updated ${now === null ? "…" : timeAgo(new Date(s.lastCacheAt), now)}`;

  async function dismissIssues() {
    await getDb().issues.where("seen").equals(0).modify({ seen: 1 });
    setOpen(false);
  }

  return (
    <div className="mb-4 flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border-4 border-black p-2" role="status">
        <span className={`inline-flex h-10 items-center gap-2 rounded-xl px-3 text-base font-black ${badge.cls}`}>
          <badge.Icon size={18} className={s.syncing && s.online ? "animate-spin" : ""} /> {badge.text}
        </span>
        {pending > 0 && (
          <span className="inline-flex h-10 items-center rounded-xl bg-black px-3 text-base font-black text-white">
            {pending} waiting to upload
          </span>
        )}
        <span className={`min-w-0 flex-1 text-sm font-semibold ${s.lastCacheAt === null && !s.online ? "text-red-700" : "text-slate-700"}`}>
          {cacheText}
        </span>
        <button
          onClick={() => void requestSync({ force: true })}
          disabled={!s.online || s.syncing}
          aria-label="Sync now"
          className="flex size-10 items-center justify-center rounded-xl border-2 border-black active:bg-black active:text-white disabled:opacity-30"
        >
          <RefreshCw size={18} />
        </button>
      </div>

      {!s.online && (
        <p className="rounded-xl bg-amber-200 p-3 text-sm font-bold text-black">
          Working offline: passes are checked against data saved on this device. Entries are stored and upload automatically when the connection returns.
        </p>
      )}

      {s.authExpired && (
        <a href="/login" className="rounded-xl bg-red-700 p-3 text-sm font-black text-white">
          Session expired — sign in again to keep syncing. Unsent events stay saved on this device.
        </a>
      )}

      {issues.length > 0 && (
        <button
          onClick={() => setOpen(true)}
          className="flex items-center gap-2 rounded-xl bg-red-700 p-3 text-left text-base font-black text-white"
        >
          <AlertTriangle size={22} className="shrink-0" />
          {issues.length} offline {issues.length === 1 ? "entry needs" : "entries need"} review — tap to see
        </button>
      )}

      <Sheet open={open} onClose={() => setOpen(false)} title="Needs review">
        <p className="mb-3 text-slate-700">
          These happened at the gate while offline, but the server found a problem when they synced. They are recorded in the audit log and flagged for the estate manager.
        </p>
        <ul className="mb-4 grid gap-2">
          {issues.map((i) => (
            <li key={i.id} className="rounded-xl border-4 border-black p-3">
              <p className="font-black uppercase">{i.status} · {i.label}</p>
              <p className="text-slate-700">{i.message}</p>
            </li>
          ))}
        </ul>
        <button onClick={dismissIssues} className="h-16 w-full rounded-2xl bg-black text-xl font-black text-white">
          OK, understood
        </button>
      </Sheet>
    </div>
  );
}
