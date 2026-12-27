/**
 * ANPR (licence plate recognition) abstraction. Pure TypeScript, no DOM/Dexie imports, so it is
 * trivially testable and the OCR engine is swappable:
 *
 *   OcrEngine (Tesseract in-browser | cloud ALPR API | ScriptedOcr in tests | typed-in "simulation")
 *      └─▶ readPlate()  → extractPlateCandidates(): fix OCR confusables, validate Kenyan formats
 *             └─▶ matchPlate(): exact + fuzzy (1 edit) against resident vehicles and passes with a plate
 */
import type { PassStatus } from "./constants";
import { evaluatePass, type Evaluation } from "./pass-status";
import { normalizePlate } from "./plate";

/* ---------------------------- OCR interface ----------------------------- */

export interface OcrReading {
  text: string;
  /** 0–100 */
  confidence: number;
}

/**
 * How the text is laid out in the image:
 *  - "line":   one row of text   — a front plate cropped by the wide aiming box
 *  - "block":  a few rows        — a rear/square plate ("KDA" over "123A") cropped by the square box
 *  - "sparse": text anywhere     — a whole photo with the plate somewhere in it (uploads)
 */
export type OcrLayout = "line" | "block" | "sparse";

export interface OcrOptions {
  layout?: OcrLayout;
}

export interface OcrEngine {
  recognize(image: HTMLCanvasElement | Blob, options?: OcrOptions): Promise<OcrReading>;
  dispose?(): Promise<void>;
}

/** Deterministic engine for tests and demos: returns queued readings in order. */
export class ScriptedOcr implements OcrEngine {
  constructor(private readings: OcrReading[]) {}
  async recognize(_image?: unknown, _options?: OcrOptions): Promise<OcrReading> {
    return this.readings.shift() ?? { text: "", confidence: 0 };
  }
}

/* ------------------------- plate parsing/cleanup ------------------------- */

export type PlateFormat = "KE_MODERN" | "KE_LEGACY" | "OTHER";

export interface PlateCandidate {
  plate: string;
  format: PlateFormat;
  /** how many separate readings produced this exact plate (set by searchPlate) */
  support?: number;
  /** 0–100, OCR confidence minus a penalty per character we had to "fix" */
  confidence: number;
  corrections: number;
}

// OCR commonly swaps look-alikes. Which way to fix depends on whether the position must be a letter or digit.
const TO_LETTER: Record<string, string> = { "0": "O", "1": "I", "2": "Z", "5": "S", "6": "G", "8": "B" };
const TO_DIGIT: Record<string, string> = { O: "0", Q: "0", D: "0", I: "1", L: "1", Z: "2", S: "5", G: "6", B: "8" };

/** Kenyan plates: KDA 123A (2004+) and KDA 123 (older). L = letter, D = digit. */
const PATTERNS: { format: PlateFormat; shape: ("L" | "D")[] }[] = [
  { format: "KE_MODERN", shape: ["L", "L", "L", "D", "D", "D", "L"] },
  { format: "KE_LEGACY", shape: ["L", "L", "L", "D", "D", "D"] },
];

function coerce(window: string, shape: ("L" | "D")[]): { plate: string; corrections: number } | null {
  let out = "";
  let corrections = 0;
  for (let i = 0; i < shape.length; i++) {
    const ch = window[i]!;
    if (shape[i] === "L") {
      if (/[A-Z]/.test(ch)) out += ch;
      else if (TO_LETTER[ch]) (out += TO_LETTER[ch]), corrections++;
      else return null;
    } else {
      if (/\d/.test(ch)) out += ch;
      else if (TO_DIGIT[ch]) (out += TO_DIGIT[ch]), corrections++;
      else return null;
    }
  }
  return out.startsWith("K") ? { plate: out, corrections } : null;
}

const FORMAT_RANK: Record<PlateFormat, number> = { KE_MODERN: 0, KE_LEGACY: 1, OTHER: 2 };

/** Turns noisy OCR output into up to 3 ranked plate candidates. */
export function extractPlateCandidates(raw: string, ocrConfidence = 100): PlateCandidate[] {
  const norm = normalizePlate(raw);
  const found = new Map<string, PlateCandidate>();
  const add = (plate: string, format: PlateFormat, corrections: number, base: number) => {
    const confidence = Math.max(0, Math.round(base - corrections * 5));
    const prev = found.get(plate);
    if (!prev || prev.confidence < confidence) found.set(plate, { plate, format, confidence, corrections });
  };

  const modernStarts = new Set<number>();
  for (const { format, shape } of PATTERNS) {
    for (let s = 0; s + shape.length <= norm.length; s++) {
      if (format === "KE_LEGACY" && modernStarts.has(s)) continue; // prefer the longer, modern reading
      const hit = coerce(norm.slice(s, s + shape.length), shape);
      if (!hit) continue;
      if (format === "KE_MODERN") modernStarts.add(s);
      add(hit.plate, format, hit.corrections, ocrConfidence);
    }
  }

  // Not a Kenyan format (diplomatic, foreign, government…): keep the cleaned text as a low-trust candidate.
  if (found.size === 0 && norm.length >= 4 && norm.length <= 10) add(norm, "OTHER", 0, ocrConfidence * 0.6);

  return [...found.values()]
    .sort((a, b) => FORMAT_RANK[a.format] - FORMAT_RANK[b.format] || b.confidence - a.confidence)
    .slice(0, 3);
}

export interface PlateRead {
  raw: string;
  ocrConfidence: number;
  candidates: PlateCandidate[];
}

export async function readPlate(
  engine: OcrEngine,
  image: HTMLCanvasElement | Blob,
  layout: OcrLayout = "line",
): Promise<PlateRead> {
  const { text, confidence } = await engine.recognize(image, { layout });
  return { raw: text, ocrConfidence: confidence, candidates: extractPlateCandidates(text, confidence) };
}

/* ------------------------------- matching -------------------------------- */

export interface VehicleRef {
  id: string;
  unitId: string;
  plateNumber: string;
  makeModel: string | null;
  color: string | null;
}

export interface PassRef {
  id: string;
  unitId: string;
  visitorName: string;
  vehiclePlate: string | null;
  status: PassStatus;
  validFrom: number | string | Date;
  expiresAt: number | string | Date;
  maxUses: number;
  usedCount: number;
  insideCount: number;
}

export type PlateMatch =
  | { kind: "RESIDENT_VEHICLE"; exact: boolean; distance: number; vehicle: VehicleRef }
  | { kind: "PASS"; exact: boolean; distance: number; pass: PassRef; evaluation: Evaluation };

export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]!;
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j]!;
      prev[j] = Math.min(prev[j]! + 1, prev[j - 1]! + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length]!;
}

/**
 * Matches a plate against resident vehicles and passes that declared a plate.
 * Exact matches first; otherwise anything within ONE edit (an OCR slip) is returned flagged `exact:false`
 * so the guard must confirm by eye. Short plates are never fuzzy-matched (too many false positives).
 */
export function matchPlate(
  plateRaw: string,
  data: { vehicles: VehicleRef[]; passes: PassRef[] },
  nowMs = Date.now(),
): PlateMatch[] {
  const plate = normalizePlate(plateRaw);
  if (plate.length < 2) return [];
  const fuzzyOk = plate.length >= 6;
  const out: PlateMatch[] = [];

  for (const vehicle of data.vehicles) {
    const d = editDistance(plate, normalizePlate(vehicle.plateNumber));
    if (d === 0 || (fuzzyOk && d === 1)) out.push({ kind: "RESIDENT_VEHICLE", exact: d === 0, distance: d, vehicle });
  }
  for (const pass of data.passes) {
    if (!pass.vehiclePlate) continue;
    const d = editDistance(plate, normalizePlate(pass.vehiclePlate));
    if (d === 0 || (fuzzyOk && d === 1)) {
      out.push({ kind: "PASS", exact: d === 0, distance: d, pass, evaluation: evaluatePass(pass, nowMs) });
    }
  }
  return out.sort((a, b) => a.distance - b.distance);
}

/* --------------------- searching a photo (uploads) ---------------------- */

export interface PlateSearchStep {
  image: HTMLCanvasElement | Blob;
  layout: OcrLayout;
}

/**
 * Reads several views of one photo (the whole picture, then overlapping tiles) and merges the results.
 * A plate that shows up in more than one view outranks a one-off reading, which filters out single OCR slips.
 * Stops early only if the first (whole-photo) step already yields a properly formatted Kenyan plate.
 */
export async function searchPlate(
  engine: OcrEngine,
  steps: PlateSearchStep[],
  onStep?: (done: number, total: number) => void,
): Promise<PlateRead> {
  const merged = new Map<string, PlateCandidate>();
  let raw = "";
  let best = 0;

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i]!;
    const r = await readPlate(engine, step.image, step.layout);
    onStep?.(i + 1, steps.length);
    raw = raw || r.raw;
    best = Math.max(best, r.ocrConfidence);
    for (const c of r.candidates) {
      const prev = merged.get(c.plate);
      merged.set(c.plate, prev ? { ...prev, support: (prev.support ?? 1) + 1, confidence: Math.max(prev.confidence, c.confidence) } : { ...c, support: 1 });
    }
    if (i === 0 && r.candidates.some((c) => c.format !== "OTHER")) break; // big, clear plate: no need to tile
  }

  const candidates = [...merged.values()]
    .sort(
      (a, b) =>
        FORMAT_RANK[a.format] - FORMAT_RANK[b.format] ||
        (b.support ?? 1) - (a.support ?? 1) ||
        b.confidence - a.confidence,
    )
    .slice(0, 3);
  return { raw, ocrConfidence: best, candidates };
}