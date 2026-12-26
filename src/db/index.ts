import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set. Copy .env.example to .env and fill it in.");
}

/**
 * Reuse one connection pool across Next.js dev hot-reloads so we don't
 * exhaust Postgres connections.
 * Note: if you point at a pgbouncer / Neon *pooled* URL, add `prepare: false`.
 */
const globalForDb = globalThis as unknown as { __pgClient?: ReturnType<typeof postgres> };

export const queryClient =
  globalForDb.__pgClient ??
  postgres(connectionString, {
    max: process.env.NODE_ENV === "production" ? 10 : 3,
    idle_timeout: 20,
  });

if (process.env.NODE_ENV !== "production") globalForDb.__pgClient = queryClient;

export const db = drizzle(queryClient, { schema });
export type Database = typeof db;
export * from "./schema";
