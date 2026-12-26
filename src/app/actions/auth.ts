"use server";

import type { UserRole } from "@/lib/constants";
import { runAction, type ActionResult } from "@/lib/action-result";
import { homeForRole } from "@/lib/session-token";
import { loginSchema } from "@/lib/validation";
import { login } from "@/server/services/auth";
import { destroySession } from "@/server/session";

export async function loginAction(input: unknown): Promise<ActionResult<{ home: string; name: string; role: UserRole }>> {
  return runAction(async () => {
    const { email, password } = loginSchema.parse(input);
    const session = await login(email, password);
    return { home: homeForRole(session.role), name: session.name, role: session.role };
  });
}

export async function logoutAction(): Promise<ActionResult<null>> {
  return runAction(async () => {
    await destroySession();
    return null;
  });
}