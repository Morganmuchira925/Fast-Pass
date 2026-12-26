/** Normalise a licence plate: uppercase, letters and digits only. "kda 123-a" -> "KDA123A". */
export function normalizePlate(raw: string | null | undefined): string {
  return (raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function platesMatch(a: string | null | undefined, b: string | null | undefined): boolean {
  const na = normalizePlate(a);
  return na.length > 0 && na === normalizePlate(b);
}
