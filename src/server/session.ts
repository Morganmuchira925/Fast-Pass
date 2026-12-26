import "server-only";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db, users } from "@/db";
import { AppError } from "@/lib/errors";
import type { UserRole } from "@/lib/constants";
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  signSessionToken,
  verifySessionToken,
  type Session,
} from "@/lib/session-token";
import { getAuthSecret } from "./env";

export type { Session };

export async function createSession(s: Session): Promise<void> {
  const token = await signSessionToken(s, getAuthSecret());
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function destroySession(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Token-only check (no DB hit). */
export async function getSession(): Promise<Session | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? verifySessionToken(token, getAuthSecret()) : null;
}

/** Verifies the session AND that the account is still active, then enforces the role. */
export async function requireSession(roles?: readonly UserRole[]): Promise<Session> {
  const session = await getSession();
  if (!session) throw new AppError("UNAUTHENTICATED", "Please sign in.", 401);
  if (roles && !roles.includes(session.role)) throw new AppError("FORBIDDEN", "You can't do that.", 403);

  const [u] = await db.select({ isActive: users.isActive }).from(users).where(eq(users.id, session.userId));
  if (!u || u.isActive !== 1) throw new AppError("UNAUTHENTICATED", "Account disabled.", 401);
  return session;
}
