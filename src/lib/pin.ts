/** Cryptographically random 6-digit PIN (rejection sampling, no modulo bias). Works in browser + Node. */
export function generatePin(): string {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / 1_000_000) * 1_000_000;
  let n: number;
  do {
    crypto.getRandomValues(buf);
    n = buf[0]!;
  } while (n >= limit);
  return String(n % 1_000_000).padStart(6, "0");
}

export const isValidPin = (s: string): boolean => /^\d{6}$/.test(s);
