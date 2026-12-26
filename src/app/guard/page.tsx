import { redirect } from "next/navigation";
import { asc } from "drizzle-orm";
import { db, units } from "@/db";
import { GuardConsole } from "@/components/guard/GuardConsole";
import { AppError } from "@/lib/errors";
import { listOnSite, listRecentGateLogs } from "@/server/services/gate";
import { listPackagesAtGate } from "@/server/services/packages";
import { expireStalePasses } from "@/server/services/passes";
import { requireSession } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function GuardPage() {
  try {
    await requireSession(["GUARD", "ADMIN"]);
  } catch (e) {
    if (e instanceof AppError) redirect("/login");
    throw e;
  }

  await expireStalePasses();
  const [unitRows, onSite, packages, logs] = await Promise.all([
    db
      .select({ id: units.id, unitNumber: units.unitNumber, block: units.block, residentName: units.residentName })
      .from(units)
      .orderBy(asc(units.block), asc(units.unitNumber)),
    listOnSite(),
    listPackagesAtGate(),
    listRecentGateLogs(50),
  ]);

  return <GuardConsole units={unitRows} onSite={onSite} packages={packages} logs={logs} />;
}
