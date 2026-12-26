import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { ShieldCheck } from "lucide-react";
import { db, passes, units } from "@/db";
import { PassQr } from "@/components/PassQr";
import { LocalTime } from "@/components/ui/LocalTime";
import { VISITOR_LABEL } from "@/lib/format";
import { verifyPassToken } from "@/lib/pass-crypto";
import { evaluatePass } from "@/lib/pass-status";
import { getPassSecret } from "@/server/env";

export const metadata = {
  title: "Your gate pass",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

/**
 * Public, unauthenticated page a visitor opens from the WhatsApp link.
 * The URL contains the signed token itself, so it can't be guessed; forged tokens 404.
 * Deliberately omits the resident's name and phone numbers.
 */
export default async function VisitorPassPage({ params }: { params: Promise<{ token: string }> }) {
  const { token: raw } = await params;
  const token = decodeURIComponent(raw);

  const tok = await verifyPassToken(token, getPassSecret());
  if (!tok.ok && (tok.reason === "MALFORMED" || tok.reason === "BAD_SIGNATURE")) notFound();
  const pid = tok.ok ? tok.payload.pid : tok.payload?.pid;
  if (!pid) notFound();

  const [row] = await db
    .select({ pass: passes, unit: units })
    .from(passes)
    .innerJoin(units, eq(units.id, passes.unitId))
    .where(eq(passes.id, pid));
  if (!row || row.pass.qrToken !== token) notFound();

  const { pass, unit } = row;
  const ev = evaluatePass(pass, Date.now());
  const blockedReason = ev.state === "RED" && ev.reason !== "NOT_YET_VALID" ? shortReason(ev.reason!) : null;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 p-5 pt-[max(1.25rem,env(safe-area-inset-top))]">
      <header className="flex items-center gap-3">
        <div className="flex size-12 items-center justify-center rounded-xl bg-slate-900 text-white"><ShieldCheck /></div>
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-slate-500">Estate gate pass</p>
          <p className="text-xl font-bold">{pass.visitorName}</p>
        </div>
      </header>

      <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <PassQr
          qrToken={pass.qrToken}
          pinCode={pass.pinCode}
          expiresAt={pass.expiresAt}
          blockedReason={blockedReason}
        />
      </section>

      <section className="rounded-2xl bg-slate-100 p-4 text-slate-800">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
          <dt className="font-semibold">Visiting</dt>
          <dd>{unit.block ? `Block ${unit.block}, ` : ""}Unit {unit.unitNumber}</dd>
          <dt className="font-semibold">Type</dt>
          <dd>{VISITOR_LABEL[pass.visitorType]}</dd>
          {pass.vehiclePlate && (<><dt className="font-semibold">Vehicle</dt><dd className="font-mono">{pass.vehiclePlate}</dd></>)}
          <dt className="font-semibold">Valid from</dt>
          <dd><LocalTime value={pass.validFrom} /></dd>
          <dt className="font-semibold">Until</dt>
          <dd><LocalTime value={pass.expiresAt} /></dd>
          <dt className="font-semibold">Entries</dt>
          <dd>{pass.maxUses}</dd>
        </dl>
      </section>

      <p className="text-center text-slate-600">
        Show the QR code to the guard at the gate. If the scan fails, read out the 6-digit PIN.
      </p>
    </main>
  );
}

function shortReason(r: NonNullable<ReturnType<typeof evaluatePass>["reason"]>): string {
  return r === "REVOKED" ? "Revoked" : r === "EXPIRED" ? "Expired" : r === "USES_EXHAUSTED" ? "Used" : "Invalid";
}
