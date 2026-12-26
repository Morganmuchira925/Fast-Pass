"use server";

import { revalidatePath } from "next/cache";
import { runAction, type ActionResult } from "@/lib/action-result";
import { createPassSchema, revokePassSchema } from "@/lib/validation";
import { createPass, revokePass } from "@/server/services/passes";
import { requireSession } from "@/server/session";
import type { Pass } from "@/db";

export async function createPassAction(input: unknown): Promise<ActionResult<Pass>> {
  return runAction(async () => {
    const session = await requireSession(["RESIDENT"]);
    const pass = await createPass(session, createPassSchema.parse(input));
    revalidatePath("/resident");
    return pass;
  });
}

export async function revokePassAction(input: unknown): Promise<ActionResult<Pass>> {
  return runAction(async () => {
    const session = await requireSession(["RESIDENT"]);
    const { passId } = revokePassSchema.parse(input);
    const pass = await revokePass(session, passId);
    revalidatePath("/resident");
    return pass;
  });
}
