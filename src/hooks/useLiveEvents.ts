"use client";
import { useEffect, useRef, useState } from "react";
import type { LiveMessage } from "@/lib/view-types";

export type LiveStatus = "connecting" | "live" | "polling";

/**
 * Subscribes to /api/events (SSE). If the server can't do LISTEN (pooled DB) or the stream
 * dies for good, falls back to calling `onPoll` every `pollMs` while the tab is visible.
 */
export function useLiveEvents(onEvent: (m: LiveMessage) => void, onPoll: () => void, pollMs = 8000): LiveStatus {
  const [status, setStatus] = useState<LiveStatus>("connecting");
  const onEventRef = useRef(onEvent);
  const onPollRef = useRef(onPoll);
  onEventRef.current = onEvent;
  onPollRef.current = onPoll;

  useEffect(() => {
    let es: EventSource | null = null;
    let pollTimer: ReturnType<typeof setInterval> | undefined;
    let stopped = false;

    const startPolling = () => {
      if (stopped || pollTimer) return;
      setStatus("polling");
      pollTimer = setInterval(() => {
        if (!document.hidden) onPollRef.current();
      }, pollMs);
    };

    const onVisible = () => {
      if (!document.hidden) onPollRef.current(); // catch up after the phone was asleep
    };
    document.addEventListener("visibilitychange", onVisible);

    if (typeof EventSource === "undefined") {
      startPolling();
    } else {
      es = new EventSource("/api/events");
      es.addEventListener("ready", () => setStatus("live"));
      es.addEventListener("gate", (e) => {
        try {
          onEventRef.current(JSON.parse((e as MessageEvent<string>).data) as LiveMessage);
        } catch {
          /* ignore malformed */
        }
      });
      es.addEventListener("unsupported", () => {
        es?.close();
        startPolling();
      });
      es.onerror = () => {
        // CLOSED = the browser gave up (e.g. 401). CONNECTING = it is retrying by itself.
        if (es?.readyState === EventSource.CLOSED) startPolling();
        else setStatus("connecting");
      };
    }

    return () => {
      stopped = true;
      es?.close();
      clearInterval(pollTimer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [pollMs]);

  return status;
}
