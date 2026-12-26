/** Detects Postgres unique violations (23505) across driver/ORM error wrapping. */
export function isUniqueViolation(e: unknown, constraint?: string): boolean {
  const err = ((e as { cause?: unknown })?.cause ?? e) as { code?: string; constraint_name?: string };
  return err?.code === "23505" && (!constraint || err.constraint_name === constraint);
}
