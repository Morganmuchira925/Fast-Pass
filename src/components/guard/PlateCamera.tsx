"use client";
import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, EyeOff, ScanLine } from "lucide-react";
import { cropPlateFromVideo, PLATE_GUIDE, squareGuideRect, type PlateShape } from "@/lib/anpr-capture";

/**
 * Plate camera. OFF by default; the guard starts it when the vehicle is in position, and it switches
 * itself off again after every capture so a plate is only ever read on purpose.
 * `shape` picks the aiming box: wide for front plates, square for rear plates.
 */
export function PlateCamera({
  shape,
  onCapture,
  disabled,
}: {
  shape: PlateShape;
  onCapture: (c: HTMLCanvasElement) => void;
  disabled?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(false);
  const [ready, setReady] = useState(false);
  const [videoSize, setVideoSize] = useState<{ w: number; h: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!on) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    setError(null);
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
        if (cancelled) return;
        if (v.videoWidth > 0 && v.videoHeight > 0) setVideoSize({ w: v.videoWidth, h: v.videoHeight });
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
      setReady(false);
      setVideoSize(null);
    };
  }, [on]);

  if (!on) {
    return (
      <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-3xl border-4 border-dashed border-black bg-slate-100 p-5 text-center">
        <CameraOff size={44} />
        <div>
          <p className="text-2xl font-black">Camera is off</p>
          <p className="text-base font-semibold text-slate-700">Start it when the vehicle is in position.</p>
        </div>
        <button
          onClick={() => setOn(true)}
          disabled={disabled}
          className="flex h-16 w-full max-w-xs items-center justify-center gap-3 rounded-2xl bg-black text-xl font-black text-white active:bg-slate-700 disabled:opacity-40"
        >
          <Camera size={26} /> START CAMERA
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-hidden rounded-3xl border-4 border-black bg-black">
        {error ? (
          <div className="flex aspect-video flex-col items-center justify-center gap-3 p-6 text-center text-white">
            <CameraOff size={44} />
            <p className="text-lg font-semibold">{error}</p>
          </div>
        ) : (
          /* The wrapper shrinks to the video's real box, so the aiming box maps 1:1 onto the captured frame. */
          <div className="relative mx-auto w-fit max-w-full">
            <video
              ref={videoRef}
              playsInline
              muted
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                if (v.videoWidth > 0 && v.videoHeight > 0) setVideoSize({ w: v.videoWidth, h: v.videoHeight });
              }}
              className="block max-h-[62dvh] max-w-full"
            />
            {shape === "wide" ? (
              <div
                className="pointer-events-none absolute rounded-xl border-4 border-dashed border-yellow-300"
                style={{
                  left: `${PLATE_GUIDE.x * 100}%`,
                  top: `${PLATE_GUIDE.y * 100}%`,
                  width: `${PLATE_GUIDE.w * 100}%`,
                  height: `${PLATE_GUIDE.h * 100}%`,
                }}
              />
            ) : (
              videoSize &&
              (() => {
                const { x, y, size } = squareGuideRect(videoSize.w, videoSize.h);
                return (
                  <div
                    className="pointer-events-none absolute rounded-xl border-4 border-dashed border-yellow-300"
                    style={{
                      left: `${(x / videoSize.w) * 100}%`,
                      top: `${(y / videoSize.h) * 100}%`,
                      width: `${(size / videoSize.w) * 100}%`,
                      height: `${(size / videoSize.h) * 100}%`,
                    }}
                  />
                );
              })()
            )}
            <p className="absolute inset-x-0 bottom-2 text-center text-sm font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
              {ready
                ? shape === "wide"
                  ? "Fit the front plate inside the yellow box"
                  : "Fit the square rear plate inside the yellow box"
                : "Starting camera…"}
            </p>
          </div>
        )}
      </div>

      <button
        disabled={!ready || disabled}
        onClick={() => {
          const v = videoRef.current;
          if (!v) return;
          onCapture(cropPlateFromVideo(v, shape));
          setOn(false); // one capture per start: the guard must switch the camera on again for the next plate
        }}
        className="flex h-20 items-center justify-center gap-3 rounded-2xl bg-black text-2xl font-black text-white active:bg-slate-700 disabled:opacity-40"
      >
        <ScanLine size={30} /> READ PLATE
      </button>
      <button
        onClick={() => setOn(false)}
        className="flex h-14 items-center justify-center gap-2 rounded-2xl border-4 border-black bg-white text-lg font-black active:bg-black active:text-white"
      >
        <EyeOff size={22} /> HIDE CAMERA
      </button>
    </div>
  );
}