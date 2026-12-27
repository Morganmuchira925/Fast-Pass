import type { OcrEngine, OcrLayout, OcrOptions, OcrReading } from "./anpr";

/**
 * Tesseract.js engine. Worker, WASM core and English language data are served from our own origin
 * (/public/tesseract, copied by scripts/copy-ocr-assets.mjs) so OCR works with no internet.
 * The worker is created lazily on first use and reused.
 */
export class TesseractOcr implements OcrEngine {
  private worker: Promise<import("tesseract.js").Worker> | null = null;
  private layout: OcrLayout | null = null;

  constructor(
    private readonly base = "/tesseract",
    private readonly onProgress?: (fraction: number) => void,
  ) {}

  private init() {
    this.worker ??= (async () => {
      const T = await import("tesseract.js");
      const w = await T.createWorker("eng", 1 /* LSTM only */, {
        workerPath: `${this.base}/worker.min.js`,
        corePath: `${this.base}/core`,
        langPath: `${this.base}/lang`,
        gzip: true,
        logger: (m) => {
          if (m.status === "recognizing text") this.onProgress?.(m.progress);
        },
      });
      await w.setParameters({ tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789" });
      this.layout = null; // page-segmentation mode is applied per call in recognize()
      return w;
    })().catch((e) => {
      this.worker = null; // allow a retry after a failed load
      throw e;
    });
    return this.worker;
  }

  async recognize(image: HTMLCanvasElement | Blob, options?: OcrOptions): Promise<OcrReading> {
    const w = await this.init();
    const layout = options?.layout ?? "line";
    if (layout !== this.layout) {
      const { PSM } = await import("tesseract.js");
      await w.setParameters({
        tessedit_pageseg_mode: layout === "block" ? PSM.SINGLE_BLOCK : layout === "sparse" ? PSM.SPARSE_TEXT : PSM.SINGLE_LINE,
      });
      this.layout = layout;
    }
    const { data } = await w.recognize(image);
    // Single-line mode sometimes reports 0 for a perfectly good read; treat that as "unknown", not "hopeless".
    const confidence = data.confidence === 0 && data.text.trim() ? 50 : data.confidence;
    return { text: data.text, confidence };
  }

  async dispose(): Promise<void> {
    const w = await this.worker?.catch(() => null);
    this.worker = null;
    await w?.terminate();
  }
}