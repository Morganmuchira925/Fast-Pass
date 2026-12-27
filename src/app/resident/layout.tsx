import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { Building2 } from "lucide-react";
import { db, units } from "@/db";
import { LogoutButton } from "@/components/resident/LogoutButton";
import { getSession } from "@/server/session";

export default async function ResidentLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session || session.role !== "RESIDENT" || !session.unitId) redirect("/login");

  const [unit] = await db.select().from(units).where(eq(units.id, session.unitId));
  if (!unit) redirect("/login");

  return (
    <div className="min-h-dvh bg-gradient-to-b from-slate-200 via-slate-100 to-slate-50">
      <header className="rounded-b-3xl bg-slate-900 px-4 pb-5 shadow-md pt-[max(1rem,env(safe-area-inset-top))] text-white">
        <div className="mx-auto max-w-2xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex size-12 items-center justify-center rounded-xl bg-white/10"><Building2 /></div>
              <div>
                <p className="text-lg font-bold leading-tight">
                  {unit.block ? `Block ${unit.block} · ` : ""}Unit {unit.unitNumber}
                </p>
                <p className="text-sm text-slate-300">{session.name}</p>
              </div>
            </div>
            <LogoutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 pb-32 pt-4">{children}</main>
    </div>
  );
}