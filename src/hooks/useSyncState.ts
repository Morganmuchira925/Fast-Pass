"use client";
import { useSyncExternalStore } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { getDb } from "@/lib/offline-db";
import { getSyncState, subscribeSync, type SyncState } from "@/lib/offline-sync";

const SERVER_STATE: SyncState = {
  browserOnline: true,
  reachable: true,
  syncing: false,
  lastCacheAt: null,
  lastFlushAt: null,
  lastError: null,
  authExpired: false,
};

export function useSyncState(): SyncState & { online: boolean } {
  const s = useSyncExternalStore(subscribeSync, getSyncState, () => SERVER_STATE);
  return { ...s, online: s.browserOnline && s.reachable };
}

export function usePendingCount(): number {
  return useLiveQuery(() => getDb().outbox.count(), [], 0);
}
