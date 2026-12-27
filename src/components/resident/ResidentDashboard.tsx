"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, BellOff, Plus, Radio, WifiOff } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { Toasts, type Toast, type ToastTone } from "@/components/ui/Toasts";
import { useLiveEvents, type LiveStatus } from "@/hooks/useLiveEvents";
import { ActivityFeed } from "./ActivityFeed";
import { CreatePassForm } from "./CreatePassForm";
import { PackagesCard } from "./PackagesCard";
import { PassCardModal } from "./PassCardModal";
import { PassList } from "./PassList";
import type { PackageRow, Pass } from "@/db";
import type { LiveMessage, UnitInfo, UnitLogView } from "@/lib/view-types";

const STATUS_UI: Record<LiveStatus, { text: string; cls: string; Icon: typeof Radio }> = {
  live: { text: "Live", cls: "bg-emerald-100 text-emerald-800", Icon: Radio },
  polling: { text: "Auto-refresh", cls: "bg-amber-100 text-amber-900", Icon: Radio },
  connecting: { text: "Connecting…", cls: "bg-slate-200 text-slate-700", Icon: WifiOff },
};

export function ResidentDashboard({
  unit,
  passes,
  logs,
  packages,
}: {
  unit: UnitInfo;
  passes: Pass[];
  logs: UnitLogView[];
  packages: PackageRow[];
}) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [shown, setShown] = useState<Pass | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | "unsupported">("unsupported");
  const toastId = useRef(0);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (typeof Notification !== "undefined") setNotifPerm(Notification.permission);
  }, []);

  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const notify = useCallback(
    (tone: ToastTone, text: string) => {
      const id = ++toastId.current;
      setToasts((t) => [...t.slice(-2), { id, tone, text }]);
      setTimeout(() => dismiss(id), 6000);
    },
    [dismiss],
  );

  /** Toast + (if the tab is hidden and permitted) a system notification + short vibration. */
  const raise = useCallback(
    (tone: ToastTone, text: string) => {
      notify(tone, text);
      if (typeof document !== "undefined" && document.hidden) {
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          new Notification("Estate Gatehouse", { body: text, tag: text });
        }
        navigator.vibrate?.(200);
      }
    },
    [notify],
  );

  // Coalesce bursts of events into one server re-fetch.
  const refresh = useCallback(() => {
    clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(() => router.refresh(), 300);
  }, [router]);

  const onEvent = useCallback(
    (m: LiveMessage) => {
      const d = m.data as { action?: string; visitorName?: string | null; courierName?: string; plate?: string | null };
      if (m.type === "GATE_EVENT") {
        const name = d.visitorName ?? (d.plate ? `Vehicle ${d.plate}` : "A visitor");
        if (d.action === "ENTRY") raise("success", `${name} has arrived`);
        else if (d.action === "EXIT") raise("info", `${name} has left`);
        else if (d.action === "DENIED") raise("warn", `Entry denied for ${name}`);
      } else if (m.type === "PACKAGE_LOGGED") {
        raise("info", `Package from ${d.courierName ?? "a courier"} is at the gate`);
      }
      refresh();
    },
    [raise, refresh],
  );

  const status = useLiveEvents(onEvent, refresh);
  const { text, cls, Icon } = STATUS_UI[status];

  const activePasses = passes.filter((p) => p.status === "ACTIVE");
  const historyPasses = passes.filter((p) => p.status !== "ACTIVE");

  async function enableAlerts() {
    if (typeof Notification === "undefined") return;
    setNotifPerm(await Notification.requestPermission());
  }

  return (
    <>
      <Toasts toasts={toasts} dismiss={dismiss} />

      {/* Status strip: sits on the light page background, so it uses dark-on-light colours. */}
      <div className="flex items-center justify-between rounded-2xl bg-white p-2 shadow-sm ring-1 ring-slate-200">
        <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold ${cls}`} role="status">
          <Icon size={14} className={status === "live" ? "animate-pulse" : ""} /> {text}
        </span>
        {notifPerm !== "unsupported" && (
          <button
            onClick={enableAlerts}
            disabled={notifPerm !== "default"}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-slate-900 px-4 text-sm font-semibold text-white active:bg-slate-700 disabled:bg-slate-100 disabled:text-slate-600 disabled:ring-1 disabled:ring-slate-200"
          >
            {notifPerm === "granted" ? <><Bell size={16} /> Alerts on</> : notifPerm === "denied" ? <><BellOff size={16} /> Alerts blocked</> : <><Bell size={16} /> Enable alerts</>}
          </button>
        )}
      </div>

      <div className="mt-4 space-y-6">
        <PackagesCard packages={packages} />

        <section aria-labelledby="active-h">
          <h2 id="active-h" className="mb-3 text-xl font-bold text-slate-900">Active passes</h2>
          <PassList passes={activePasses} mode="active" onShow={setShown} notify={notify} />
        </section>

        <section aria-labelledby="feed-h">
          <h2 id="feed-h" className="mb-3 text-xl font-bold text-slate-900">Gate activity</h2>
          <ActivityFeed logs={logs} />
        </section>

        {historyPasses.length > 0 && (
          <details className="group">
            <summary className="mb-3 cursor-pointer list-none text-xl font-bold text-slate-900 marker:hidden">
              Pass history <span className="text-base font-medium text-slate-500">({historyPasses.length})</span>
            </summary>
            <PassList passes={historyPasses} mode="history" onShow={setShown} notify={notify} />
          </details>
        )}
      </div>

      {/* Floating primary action */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 bg-gradient-to-t from-slate-50 via-slate-50/90 to-transparent p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button
          onClick={() => setCreating(true)}
          className="pointer-events-auto mx-auto flex h-16 w-full max-w-2xl items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-xl font-bold text-white shadow-lg active:bg-emerald-700"
        >
          <Plus size={26} /> New pass
        </button>
      </div>

      <Sheet open={creating} onClose={() => setCreating(false)} title="New visitor pass">
        <CreatePassForm
          onCreated={(pass) => {
            setCreating(false);
            setShown(pass);
            router.refresh();
          }}
        />
      </Sheet>

      <PassCardModal pass={shown} unit={unit} onClose={() => setShown(null)} />
    </>
  );
}