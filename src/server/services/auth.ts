import "server-only";
import { eq } from "drizzle-orm";
import { db, users } from "@/db";
import { AppError } from "@/lib/errors";
import { hashPassword, verifyPassword } from "@/lib/password";
import { createSession, type Session } from "../session";

// Verified against when the email is unknown, so response time doesn't reveal which emails exist.
const DUMMY_HASH = hashPassword("not-a-real-password");

export async function login(email: string, password: string): Promise<Session> {
  const [u] = await db.select().from(users).where(eq(users.email, email));
  const ok = verifyPassword(password, u?.passwordHash ?? DUMMY_HASH);
  if (!u || !ok || u.isActive !== 1) throw new AppError("UNAUTHENTICATED", "Incorrect email or password.", 401);
  const session: Session = { userId: u.id, name: u.name, role: u.role, unitId: u.unitId };
  await createSession(session);
  return session;
}
