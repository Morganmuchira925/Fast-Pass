import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, units } from "@/db";
import { ResidentDashboard } from "@/components/resident/ResidentDashboard";
import { AppError } from "@/lib/errors";
import { listUnitLogs, listUnitPasses } from "@/server/services/passes";
import { listUnitPackages } from "@/server/services/packages";
import { requireSession } from "@/server/session";

export const metadata = { title: "My passes · Estate Gatehouse" };
export const dynamic = "force-dynamic";

export default async function ResidentPage() {
  let session;
  try {
    session = await requireSession(["RESIDENT"]);
  } catch (e) {
    if (e instanceof AppError) redirect("/login");
    throw e;
  }
  if (!session.unitId) redirect("/login");

  const [unit] = await db.select().from(units).where(eq(units.id, session.unitId));
  if (!unit) redirect("/login");

  const [passes, logs, packages] = await Promise.all([
    listUnitPasses(session),
    listUnitLogs(session, 30),
    listUnitPackages(session, 20),
  ]);

  return <ResidentDashboard unit={unit} passes={passes} logs={logs} packages={packages} />;
}
