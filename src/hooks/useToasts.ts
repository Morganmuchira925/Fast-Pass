"use client";
import { useCallback, useRef, useState } from "react";
import type { Toast, ToastTone } from "@/components/ui/Toasts";

export function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);
  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const notify = useCallback(
    (tone: ToastTone, text: string) => {
      const id = ++seq.current;
      setToasts((t) => [...t.slice(-2), { id, tone, text }]);
      setTimeout(() => dismiss(id), 5000);
    },
    [dismiss],
  );
  return { toasts, notify, dismiss };
}
