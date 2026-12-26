/**
 * Expiring pass tokens: base64url(JSON payload) + "." + base64url(HMAC-SHA256(body)).
 * Uses Web Crypto only, so the SAME code runs on the server, in the guard's browser
 * (offline verification) and inside the service worker.
 */
export interface PassTokenPayload {
  /** pass id */
  pid: string;
  /** unit id */
  uid: string;
  /** not-before, unix seconds */
  nbf: number;
  /** expiry, unix seconds */
  exp: number;
}

export type TokenFailure = "MALFORMED" | "BAD_SIGNATURE" | "NOT_YET_VALID" | "EXPIRED";
export type TokenResult =
  | { ok: true; payload: PassTokenPayload }
  | { ok: false; reason: TokenFailure; payload?: PassTokenPayload };

const enc = new TextEncoder();
const dec = new TextDecoder();

function toB64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(s: string): Uint8Array<ArrayBuffer> {
  const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const keyCache = new Map<string, Promise<CryptoKey>>();
function hmacKey(secret: string): Promise<CryptoKey> {
  let k = keyCache.get(secret);
  if (!k) {
    k = crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
      "sign",
      "verify",
    ]);
    keyCache.set(secret, k);
  }
  return k;
}

export async function signPassToken(payload: PassTokenPayload, secret: string): Promise<string> {
  const body = toB64url(enc.encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret), enc.encode(body));
  return `${body}.${toB64url(new Uint8Array(sig))}`;
}

function isPayload(v: unknown): v is PassTokenPayload {
  if (typeof v !== "object" || v === null) return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.pid === "string" &&
    typeof o.uid === "string" &&
    typeof o.nbf === "number" &&
    typeof o.exp === "number"
  );
}

/** Verifies signature (constant-time via subtle.verify) and the nbf/exp window. */
export async function verifyPassToken(token: string, secret: string, nowMs = Date.now()): Promise<TokenResult> {
  const parts = token.trim().split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return { ok: false, reason: "MALFORMED" };
  const [body, sig] = parts as [string, string];

  let sigBytes: Uint8Array<ArrayBuffer>;
  let payload: unknown;
  try {
    sigBytes = fromB64url(sig);
    payload = JSON.parse(dec.decode(fromB64url(body)));
  } catch {
    return { ok: false, reason: "MALFORMED" };
  }
  if (!isPayload(payload)) return { ok: false, reason: "MALFORMED" };

  const valid = await crypto.subtle.verify("HMAC", await hmacKey(secret), sigBytes, enc.encode(body));
  if (!valid) return { ok: false, reason: "BAD_SIGNATURE" };

  const nowSec = Math.floor(nowMs / 1000);
  if (nowSec < payload.nbf) return { ok: false, reason: "NOT_YET_VALID", payload };
  if (nowSec > payload.exp) return { ok: false, reason: "EXPIRED", payload };
  return { ok: true, payload };
}
