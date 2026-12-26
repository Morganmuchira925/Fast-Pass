"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { History, Package, Radio, ScanLine, Users, WifiOff } from "lucide-react";
import { Toasts } from "@/components/ui/Toasts";
import { useLiveEvents, type LiveStatus } from "@/hooks/useLiveEvents";
import { usePendingCount, useSyncState } from "@/hooks/useSyncState";
import { useToasts } from "@/hooks/useToasts";
import { useWakeLock } from "@/hooks/useWakeLock";
import { getDb } from "@/lib/offline-db";
import { isEffectivelyOnline, requestSync } from "@/lib/offline-sync";
import type { GatePackageView, GuardLogView, LiveMessage, OnSiteView, UnitInfo } from "@/lib/view-types";
import { GuardActivity } from "./GuardActivity";
import { OnSiteList } from "./OnSiteList";
import { PackagesPanel } from "./PackagesPanel";
import { SyncStatusBar } from "./SyncStatusBar";
import { VerifyPanel } from "./VerifyPanel";

type Tab = "verify" | "onsite" | "packages" | "activity";

const TITLES: Record<Tab, string> = {
  verify: "Verify visitor",
  onsite: "On site now",
  packages: "Packages at gate",
  activity: "Gate activity",
};

const LIVE: Record<LiveStatus, { text: string; cls: string; Icon: typeof Radio }> = {
  live: { text: "LIVE", cls: "bg-green-600 text-white", Icon: Radio },
  polling: { text: "AUTO-REFRESH", cls: "bg-amber-400 text-black", Icon: Radio },
  connecting: { text: "CONNECTING", cls: "bg-slate-300 text-black", Icon: WifiOff },
};

/** On-site list rebuilt from the device cache (includes entries/exits not yet uploaded). */
function useCachedOnSite(enabled: boolean): OnSiteView[] | null {
  return useLiveQuery(
    async () => {
      if (!enabled) return null;
      const db = getDb();
      const [passes, units] = await Promise.all([db.passes.where("insideCount").above(0).toArray(), db.units.toArray()]);
      const unitById = new Map(units.map((u) => [u.id, u]));
      return passes
        .map<OnSiteView>((p) => {
          const u = unitById.get(p.unitId);
          return {
            passId: p.id,
            visitorName: p.visitorName,
            visitorType: p.visitorType,
            vehiclePlate: p.vehiclePlate,
            plate: p.lastPlate ?? p.vehiclePlate,
            unitNumber: u?.unitNumber ?? "?",
            block: u?.block ?? "",
            residentName: u?.residentName ?? "",
            lastEntryAt: p.lastEntryAt ? new Date(p.lastEntryAt) : null,
          };
        })
        .sort((a, b) => (b.lastEntryAt?.getTime() ?? 0) - (a.lastEntryAt?.getTime() ?? 0));
    },
    [enabled],
    null,
  );
}

export function GuardConsole({
  units,
  onSite,
  packages,
  logs,
}: {
  units: UnitInfo[];
  onSite: OnSiteView[];
  packages: GatePackageView[];
  logs: GuardLogView[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("verify");
  const { toasts, notify, dismiss } = useToasts();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const sync = useSyncState();
  const pending = usePendingCount();

  useWakeLock(true);

  // Never call router.refresh() while offline: a failed RSC fetch makes Next do a full page reload,
  // which would wipe whatever the guard is in the middle of.
  const refresh = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (isEffectivelyOnline()) router.refresh();
    }, 300);
  }, [router]);

  // Connection came back → pull fresh server data into the page.
  const wasOnline = useRef(sync.online);
  useEffect(() => {
    if (sync.online && !wasOnline.current) refresh();
    wasOnline.current = sync.online;
  }, [sync.online, refresh]);

  const onEvent = useCallback(
    (m: LiveMessage) => {
      // Passes created/revoked/used elsewhere → update the offline copy too.
      void requestSync({ force: m.type === "PASS_REVOKED" || m.type === "PASS_CREATED" });
      refresh();
    },
    [refresh],
  );

  const live = useLiveEvents(onEvent, refresh, 6000);
  const { text, cls, Icon } = LIVE[live];

  const useLocal = (!sync.online || pending > 0) && sync.lastCacheAt !== null;
  const cachedOnSite = useCachedOnSite(useLocal);
  const onSiteItems = useLocal && cachedOnSite ? cachedOnSite : onSite;

  const tabs: { id: Tab; label: string; Icon: typeof ScanLine; count?: number }[] = [
    { id: "verify", label: "Verify", Icon: ScanLine },
    { id: "onsite", label: "On site", Icon: Users, count: onSiteItems.length },
    { id: "packages", label: "Packages", Icon: Package, count: packages.length },
    { id: "activity", label: "Log", Icon: History },
  ];

  return (
    <>
      <Toasts toasts={toasts} dismiss={dismiss} />

      <div className="mb-3 flex items-center justify-between">
        <h1 className="text-3xl font-black">{TITLES[tab]}</h1>
        {sync.online && (
          <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-black ${cls}`} role="status">
            <Icon size={14} className={live === "live" ? "animate-pulse" : ""} /> {text}
          </span>
        )}
      </div>

      <SyncStatusBar />

      {/* Only the active tab is mounted, so the camera is released when the guard leaves "Verify". */}
      {tab === "verify" && <VerifyPanel units={units} notify={notify} onLogged={refresh} />}
      {tab === "onsite" && <OnSiteList items={onSiteItems} notify={notify} onLogged={refresh} />}
      {tab === "packages" && <PackagesPanel packages={packages} units={units} notify={notify} onLogged={refresh} />}
      {tab === "activity" && <GuardActivity logs={logs} />}

      <nav
        aria-label="Gatehouse sections"
        className="fixed inset-x-0 bottom-0 z-40 border-t-4 border-black bg-white pb-[env(safe-area-inset-bottom)]"
      >
        <ul className="mx-auto grid max-w-3xl grid-cols-4">
          {tabs.map(({ id, label, Icon: TabIcon, count }) => (
            <li key={id}>
              <button
                onClick={() => setTab(id)}
                aria-current={tab === id ? "page" : undefined}
                className={`relative flex h-20 w-full flex-col items-center justify-center gap-1 text-sm font-black ${
                  tab === id ? "bg-black text-white" : "bg-white text-black active:bg-slate-200"
                }`}
              >
                <TabIcon size={28} />
                {label}
                {count !== undefined && count > 0 && (
                  <span className="absolute right-[18%] top-2 min-w-6 rounded-full bg-red-700 px-1.5 text-center text-sm font-black text-white">
                    {count}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
