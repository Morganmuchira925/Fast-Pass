"use client";
import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Camera, CameraOff, EyeOff, Flashlight, FlashlightOff } from "lucide-react";

interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<Array<{ rawValue: string }>>;
}
declare global {
  interface Window {
    BarcodeDetector?: new (opts?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

type TorchCaps = MediaTrackCapabilities & { torch?: boolean };

function describeError(e: unknown): string {
  const name = (e as DOMException | undefined)?.name;
  if (!navigator.mediaDevices?.getUserMedia) return "The camera needs a secure (HTTPS) connection. Use the PIN pad instead.";
  if (name === "NotAllowedError") return "Camera permission was denied. Allow it in the browser settings, or use the PIN pad.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No camera found. Use the PIN pad instead.";
  if (name === "NotReadableError") return "The camera is busy in another app. Close it and retry.";
  return "Couldn't start the camera. Use the PIN pad instead.";
}

/**
 * Camera QR scanner. Uses the native BarcodeDetector when present (fast, battery-friendly),
 * otherwise falls back to jsQR on downscaled frames (iOS Safari, Firefox).
 *
 * The camera is OFF unless the parent says `active`. The guard starts it when the visitor is ready and the
 * parent switches it off again after every scan, so nothing can be scanned (or logged) by accident.
 */
export function QrScanner({
  active,
  onDetect,
  onStart,
  onStop,
}: {
  active: boolean;
  onDetect: (text: string) => void;
  onStart: () => void;
  onStop: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const onDetectRef = useRef(onDetect);
  onDetectRef.current = onDetect;

  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let busy = false;
    const last = { text: "", at: 0 };
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const detector = window.BarcodeDetector ? new window.BarcodeDetector({ formats: ["qr_code"] }) : null;

    const tick = async () => {
      if (cancelled) return;
      const v = videoRef.current;
      if (v && v.readyState >= 2 && v.videoWidth > 0 && !busy) {
        busy = true;
        try {
          let text: string | null = null;
          if (detector) {
            text = (await detector.detect(v))[0]?.rawValue ?? null;
          } else if (ctx) {
            const scale = Math.min(1, 640 / v.videoWidth);
            canvas.width = Math.round(v.videoWidth * scale);
            canvas.height = Math.round(v.videoHeight * scale);
            ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            text = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" })?.data ?? null;
          }
          if (text) {
            const now = Date.now();
            // The same code stays in frame for a while: only report it once per 3 s.
            if (text !== last.text || now - last.at > 3000) {
              last.text = text;
              last.at = now;
              onDetectRef.current(text);
            }
          }
        } catch {
          /* a bad frame is not fatal */
        } finally {
          busy = false;
        }
      }
      timer = setTimeout(tick, 150);
    };

    (async () => {
      try {
        setError(null);
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const track = stream.getVideoTracks()[0] ?? null;
        trackRef.current = track;
        setTorchSupported(Boolean((track?.getCapabilities?.() as TorchCaps | undefined)?.torch));
        const v = videoRef.current;
        if (!v) return;
        v.srcObject = stream;
        await v.play();
        setReady(true);
        void tick();
      } catch (e) {
        if (!cancelled) setError(describeError(e));
      }
    })();

    return () => {
      cancelled = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
      trackRef.current = null;
      setReady(false);
      setTorchOn(false);
      setTorchSupported(false);
    };
  }, [active]);

  async function toggleTorch() {
    const track = trackRef.current;
    if (!track) return;
    try {
      await track.applyConstraints({ advanced: [{ torch: !torchOn } as unknown as MediaTrackConstraintSet] });
      setTorchOn((v) => !v);
    } catch {
      /* torch not actually usable */
    }
  }

  if (!active) {
    return (
      <div className="flex aspect-square w-full flex-col items-center justify-center gap-4 rounded-3xl border-4 border-dashed border-black bg-slate-100 p-6 text-center">
        <CameraOff size={56} />
        <div>
          <p className="text-2xl font-black">Camera is off</p>
          <p className="mt-1 text-base font-semibold text-slate-700">Start it when the visitor is ready to scan.</p>
        </div>
        <button
          onClick={onStart}
          className="flex h-20 w-full max-w-xs items-center justify-center gap-3 rounded-2xl bg-black text-2xl font-black text-white active:bg-slate-700"
        >
          <Camera size={30} /> START CAMERA
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="relative aspect-square w-full overflow-hidden rounded-3xl border-4 border-black bg-black">
        {error ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-white">
            <CameraOff size={48} />
            <p className="text-lg font-semibold">{error}</p>
          </div>
        ) : (
          <>
            <video ref={videoRef} playsInline muted className="size-full object-cover" />
            {/* aiming frame */}
            <div className="pointer-events-none absolute inset-[12%] rounded-3xl border-4 border-dashed border-white/80" />
            {!ready && (
              <p className="absolute inset-0 flex items-center justify-center bg-black text-lg font-semibold text-white">
                Starting camera…
              </p>
            )}
            {ready && (
              <p className="absolute inset-x-0 bottom-3 text-center text-base font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                Point at the visitor&apos;s QR code
              </p>
            )}
            {torchSupported && (
              <button
                onClick={toggleTorch}
                aria-label={torchOn ? "Turn flashlight off" : "Turn flashlight on"}
                aria-pressed={torchOn}
                className="absolute right-3 top-3 flex size-14 items-center justify-center rounded-full bg-white text-black active:bg-slate-300"
              >
                {torchOn ? <FlashlightOff size={26} /> : <Flashlight size={26} />}
              </button>
            )}
          </>
        )}
      </div>
      <button
        onClick={onStop}
        className="flex h-16 items-center justify-center gap-3 rounded-2xl border-4 border-black bg-white text-xl font-black active:bg-black active:text-white"
      >
        <EyeOff size={26} /> HIDE CAMERA
      </button>
    </div>
  );
}