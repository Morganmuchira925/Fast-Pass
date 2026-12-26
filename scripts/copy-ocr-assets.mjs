// Copies Tesseract worker, WASM core and English language data into /public/tesseract
// so plate OCR runs from our own origin (works offline, no CDN calls).
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const out = join(root, "public", "tesseract");
const nm = (...p) => join(root, "node_modules", ...p);

const jobs = [
  [nm("tesseract.js", "dist", "worker.min.js"), join(out, "worker.min.js")],
  ...["tesseract-core-lstm", "tesseract-core-simd-lstm"].flatMap((n) =>
    [".js", ".wasm", ".wasm.js"].map((ext) => [nm("tesseract.js-core", n + ext), join(out, "core", n + ext)]),
  ),
  [nm("@tesseract.js-data", "eng", "4.0.0_best_int", "eng.traineddata.gz"), join(out, "lang", "eng.traineddata.gz")],
];

let copied = 0;
for (const [from, to] of jobs) {
  if (!existsSync(from)) {
    console.warn(`[ocr-assets] missing ${from} — skipped (ANPR OCR will fall back to manual plate entry)`);
    continue;
  }
  mkdirSync(join(to, ".."), { recursive: true });
  cpSync(from, to);
  copied++;
}
console.log(`[ocr-assets] copied ${copied}/${jobs.length} files to public/tesseract`);
