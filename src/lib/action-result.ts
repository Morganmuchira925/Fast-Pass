import { ZodError } from "zod";
import { AppError } from "./errors";

/** "notes: Expected string" — for UIs (like the guard console) with no form fields to highlight. */
export function describeFieldErrors(fieldErrors?: Record<string, string[] | undefined>): string | null {
  const first = Object.entries(fieldErrors ?? {}).find(([, v]) => v && v.length > 0);
  return first ? `${first[0]}: ${first[1]![0]}` : null;
}

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[] | undefined> };

/** Wraps a server action body: typed success/failure instead of thrown errors. */
export async function runAction<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    if (e instanceof ZodError) {
      return { ok: false, error: "Please fix the highlighted fields.", fieldErrors: e.flatten().fieldErrors };
    }
    if (e instanceof AppError) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}