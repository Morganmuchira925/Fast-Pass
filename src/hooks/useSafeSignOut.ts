"use client";
import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { logoutAction } from "@/app/actions/auth";
import { clearOfflineData, getDb } from "@/lib/offline-db";
import { flushOutbox, outboxCount } from "@/lib/offline-sync";

/**
 * Signs out. On guard devices it first tries to upload queued gate events, wipes the offline cache
 * (it holds PINs and the verification key) and asks for a second confirmation if events would be lost.
 */
export function useSafeSignOut({ wipeOffline, redirectTo = "/login" }: { wipeOffline: boolean; redirectTo?: string }) {
  const router = useRouter();
  const pending = useLiveQuery(() => (wipeOffline ? getDb().outbox.count() : 0), [wipeOffline], 0);
  const [busy, setBusy] = useState(false);
  const [armed, setArmed] = useState(false);

  const signOut = useCallback(async () => {
    setBusy(true);
    try {
      if (wipeOffline && !armed) {
        try {
          await flushOutbox();
        } catch {
          /* offline — checked below */
        }
        if ((await outboxCount()) > 0) {
          setArmed(true);
          return;
        }
      }
      if (wipeOffline) await clearOfflineData().catch(() => {});
      await logoutAction().catch(() => {});
      router.replace(redirectTo);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }, [wipeOffline, armed, router, redirectTo]);

  return { signOut, busy, pending, needsConfirm: armed && pending > 0 };
}