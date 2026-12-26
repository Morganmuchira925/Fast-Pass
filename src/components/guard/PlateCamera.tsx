"use client";
import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff } from "lucide-react";
import { cropPlateFromVideo, PLATE_GUIDE } from "@/lib/anpr-capture";

export function PlateCamera({ onCapture, disabled }: { onCapture: (c: HTMLCanvasElement) => void; disabled?: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let stream: MediaStream | null = null;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("insecure");
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        });
        if (cancelled) return stream.getTracks().forEach((t) => t.stop());
        const v = videoRef.current;
        if (!v) return;
        v.srcObject = stream;
        await v.play();
        setReady(true);
      } catch (e) {
        if (!cancelled) {
          const name = (e as DOMException).name;
          setError(
            name === "NotAllowedError"
              ? "Camera permission denied. Upload a photo or type the plate."
              : "Camera unavailable (it needs HTTPS). Upload a photo or type the plate.",
          );
        }
      }
    })();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <div className="flex flex-col gap-3">
      <div className="relative aspect-video w-full overflow-hidden rounded-3xl border-4 border-black bg-black">
        {error ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-white">
            <CameraOff size={44} />
            <p className="text-lg font-semibold">{error}</p>
          </div>
        ) : (
          <>
            <video ref={videoRef} playsInline muted className="size-full object-cover" />
            <div
              className="pointer-events-none absolute rounded-xl border-4 border-dashed border-yellow-300"
              style={{
                left: `${PLATE_GUIDE.x * 100}%`,
                top: `${PLATE_GUIDE.y * 100}%`,
                width: `${PLATE_GUIDE.w * 100}%`,
                height: `${PLATE_GUIDE.h * 100}%`,
              }}
            />
            <p className="absolute inset-x-0 bottom-2 text-center text-sm font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
              Fit the number plate inside the yellow box
            </p>
          </>
        )}
      </div>
      <button
        disabled={!ready || disabled}
        onClick={() => {
          const v = videoRef.current;
          if (v) onCapture(cropPlateFromVideo(v));
        }}
        className="flex h-20 items-center justify-center gap-3 rounded-2xl bg-black text-2xl font-black text-white active:bg-slate-700 disabled:opacity-40"
      >
        <Camera size={30} /> READ PLATE
      </button>
    </div>
  );
}
