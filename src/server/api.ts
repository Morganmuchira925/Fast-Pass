import "server-only";
import { AppError } from "@/lib/errors";

/** Maps thrown errors to JSON responses for route handlers. */
export function errorResponse(e: unknown): Response {
  if (e instanceof AppError) return Response.json({ error: e.message, code: e.code }, { status: e.status });
  console.error(e);
  return Response.json({ error: "Internal server error" }, { status: 500 });
}
