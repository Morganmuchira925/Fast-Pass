"use client";
import { useEffect } from "react";
import { startSyncEngine } from "@/lib/offline-sync";

const WARM_PATHS = ["/guard", "/guard/anpr"];

/** Mounted once in the guard layout: sync engine + service worker (production only). */
export function GuardRuntime() {
  useEffect(() => {
    const stop = startSyncEngine();

    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .then(() => navigator.serviceWorker.ready)
        .then(() => {
          // Let the worker store a copy of each guard page so they open offline later.
          for (const p of WARM_PATHS) {
            void fetch(p, { headers: { "x-gh-warm": "1" }, credentials: "same-origin" }).catch(() => {});
          }
        })
        .catch(() => {
          /* SW is an enhancement; the app works without it */
        });
    }
    return stop;
  }, []);
  return null;
}
