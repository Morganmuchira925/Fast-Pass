"use server";

import { revalidatePath } from "next/cache";
import { runAction, type ActionResult } from "@/lib/action-result";
import { collectPackageSchema, logPackageSchema } from "@/lib/validation";
import { collectPackage, logPackage } from "@/server/services/packages";
import { requireSession } from "@/server/session";
import type { PackageRow } from "@/db";

const STAFF = ["GUARD", "ADMIN"] as const;

export async function logPackageAction(input: unknown): Promise<ActionResult<PackageRow>> {
  return runAction(async () => {
    const session = await requireSession(STAFF);
    const pkg = await logPackage(session.userId, logPackageSchema.parse(input));
    revalidatePath("/guard");
    return pkg;
  });
}

export async function collectPackageAction(input: unknown): Promise<ActionResult<PackageRow>> {
  return runAction(async () => {
    await requireSession(STAFF);
    const { packageId } = collectPackageSchema.parse(input);
    const pkg = await collectPackage(packageId);
    revalidatePath("/guard");
    return pkg;
  });
}
