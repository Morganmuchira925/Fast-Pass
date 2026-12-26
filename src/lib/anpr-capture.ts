/** Browser-only helpers that turn a camera frame or photo into a clean canvas for OCR. */

/** Fraction of the frame covered by the on-screen aiming box (must match PlateCamera's overlay). */
export const PLATE_GUIDE = { x: 0.08, y: 0.32, w: 0.84, h: 0.36 } as const;

const TARGET_WIDTH = 900;

/** Grayscale + stretch contrast (2nd–98th percentile) — helps a lot with glare and dusk light. */
function enhance(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return canvas;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  const hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) {
    const g = Math.round(0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!);
    d[i] = d[i + 1] = d[i + 2] = g;
    hist[g]!++;
  }
  const total = canvas.width * canvas.height;
  let lo = 0;
  let hi = 255;
  for (let acc = 0; lo < 255; lo++) if ((acc += hist[lo]!) > total * 0.02) break;
  for (let acc = 0; hi > 0; hi--) if ((acc += hist[hi]!) > total * 0.02) break;
  const span = Math.max(1, hi - lo);
  for (let i = 0; i < d.length; i += 4) {
    const v = Math.max(0, Math.min(255, ((d[i]! - lo) * 255) / span));
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function drawScaled(src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number): HTMLCanvasElement {
  const scale = sw < TARGET_WIDTH ? TARGET_WIDTH / sw : 1;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(sw * scale);
  canvas.height = Math.round(sh * scale);
  canvas.getContext("2d")?.drawImage(src, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  return enhance(canvas);
}

export function cropPlateFromVideo(video: HTMLVideoElement): HTMLCanvasElement {
  const { videoWidth: W, videoHeight: H } = video;
  return drawScaled(video, W * PLATE_GUIDE.x, H * PLATE_GUIDE.y, W * PLATE_GUIDE.w, H * PLATE_GUIDE.h);
}

/** Whole photo (guards upload a picture where the plate can be anywhere). */
export async function canvasFromFile(file: File): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(file);
  try {
    return drawScaled(bmp, 0, 0, bmp.width, bmp.height);
  } finally {
    bmp.close();
  }
}
