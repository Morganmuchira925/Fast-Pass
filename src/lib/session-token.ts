import { SignJWT, jwtVerify } from "jose";
import { USER_ROLES, type UserRole } from "./constants";

/** Edge-safe (used by middleware too). */
export const SESSION_COOKIE = "gh_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 12;

export interface Session {
  userId: string;
  name: string;
  role: UserRole;
  unitId: string | null;
}

const keyOf = (secret: string) => new TextEncoder().encode(secret);

export async function signSessionToken(s: Session, secret: string): Promise<string> {
  return new SignJWT({ name: s.name, role: s.role, unitId: s.unitId })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(s.userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(keyOf(secret));
}

export async function verifySessionToken(
  token: string,
  secret: string | undefined = process.env.AUTH_SECRET,
): Promise<Session | null> {
  if (!secret) return null;
  try {
    const { payload } = await jwtVerify(token, keyOf(secret), { algorithms: ["HS256"] });
    const role = payload.role;
    if (!payload.sub || typeof payload.name !== "string") return null;
    if (typeof role !== "string" || !(USER_ROLES as readonly string[]).includes(role)) return null;
    return {
      userId: payload.sub,
      name: payload.name,
      role: role as UserRole,
      unitId: typeof payload.unitId === "string" ? payload.unitId : null,
    };
  } catch {
    return null;
  }
}

export const homeForRole = (role: UserRole) => (role === "RESIDENT" ? "/resident" : "/guard");
