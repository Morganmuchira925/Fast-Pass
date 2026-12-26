import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight, BellRing, Car, ClipboardCheck, Home, QrCode, ScanLine, ShieldCheck, WifiOff, type LucideIcon,
} from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { PassPreview } from "@/components/brand/PassPreview";
import { initials, ROLE_LABEL } from "@/lib/format";
import { homeForRole } from "@/lib/session-token";
import { getSession } from "@/server/session";

export const metadata: Metadata = {
  title: "FAST PASS · Faster gates, verified visitors",
  description: "Digital visitor passes, guard verification and package tracking for gated estates and office parks.",
};
export const dynamic = "force-dynamic";

const STEPS: { Icon: LucideIcon; title: string; text: string }[] = [
  { Icon: QrCode, title: "Resident invites", text: "Create a one-time or time-window pass and share the QR code on WhatsApp." },
  { Icon: ScanLine, title: "Guard verifies", text: "Scan the QR or key in the backup PIN. Green, amber or red in a second." },
  { Icon: BellRing, title: "Everyone's notified", text: "The resident gets an instant arrival alert and every entry is logged." },
];

const ROLES: {
  href: string; Icon: LucideIcon; label: string; title: string; text: string;
  points: string[]; ring: string; icon: string; btn: string;
}[] = [
  {
    href: "/login?role=resident", Icon: Home, label: "For residents", title: "Resident portal",
    text: "Invite guests, riders and contractors without calling the gate.",
    points: ["Passes in under 10 seconds", "Revoke any time", "Packages tracked for you"],
    ring: "hover:ring-emerald-400/60", icon: "bg-emerald-400/15 text-emerald-300", btn: "bg-emerald-500 text-slate-950",
  },
  {
    href: "/login?role=guard", Icon: ShieldCheck, label: "For security", title: "Gatehouse console",
    text: "Built for bright sunlight, night shifts and patchy internet.",
    points: ["QR, PIN and plate recognition", "Keeps working offline", "On-site visitor tracker"],
    ring: "hover:ring-amber-400/60", icon: "bg-amber-400/15 text-amber-300", btn: "bg-amber-400 text-slate-950",
  },
];

const FEATURES: { Icon: LucideIcon; title: string; text: string }[] = [
  { Icon: WifiOff, title: "Offline-first", text: "Checks and logs continue without internet, then sync automatically." },
  { Icon: Car, title: "Plate recognition", text: "Match resident and guest vehicles at the barrier." },
  { Icon: ClipboardCheck, title: "Tamper-proof log", text: "Every gate event is recorded in an append-only audit trail." },
];

export default async function HomePage() {
  const session = await getSession();
  const home = session ? homeForRole(session.role) : null;
  const portal = session?.role === "RESIDENT" ? "resident portal" : "gatehouse console";

  return (
    <div className="relative min-h-dvh overflow-hidden bg-slate-950 text-white">
      <div className="bg-grid pointer-events-none absolute inset-0 h-[44rem]" />
      <div className="pointer-events-none absolute -right-40 -top-40 size-[34rem] rounded-full bg-emerald-500/15 blur-3xl" />
      <div className="pointer-events-none absolute -left-40 top-60 size-[28rem] rounded-full bg-amber-500/10 blur-3xl" />

      {/* ------------------------------ nav ------------------------------ */}
      <header className="relative mx-auto flex max-w-6xl items-center justify-between px-5 py-5 pt-[max(1.25rem,env(safe-area-inset-top))]">
        <Link href="/"><Logo /></Link>
        {session && home ? (
          <Link
            href={home}
            className="flex items-center gap-3 rounded-full bg-white/5 py-1.5 pl-1.5 pr-4 ring-1 ring-white/15 transition hover:bg-white/10"
          >
            <span className="flex size-9 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 text-sm font-black text-slate-950">
              {initials(session.name)}
            </span>
            <span className="text-left leading-tight">
              <span className="block text-sm font-bold">{session.name}</span>
              <span className="block text-xs text-slate-400">{ROLE_LABEL[session.role]}</span>
            </span>
          </Link>
        ) : (
          <Link href="/login" className="rounded-full px-5 py-2.5 font-semibold ring-1 ring-white/20 transition hover:bg-white/10">
            Sign in
          </Link>
        )}
      </header>

      {/* ------------------------------ hero ----------------------------- */}
      <section className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-10 lg:grid-cols-[1.15fr_1fr] lg:pt-16">
        <div className="animate-fade-up">
          <span className="inline-flex items-center gap-2 rounded-full bg-emerald-400/10 px-4 py-1.5 text-sm font-semibold text-emerald-300 ring-1 ring-emerald-400/25">
            <span className="size-2 rounded-full bg-emerald-400" /> Estate security, simplified
          </span>
          <h1 className="mt-6 text-5xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl">
            Faster gates.<br />
            <span className="bg-gradient-to-r from-emerald-300 to-emerald-500 bg-clip-text text-transparent">Verified visitors.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg text-slate-300">
            Replace the paper logbook with expiring QR and PIN passes. Residents invite in seconds, guards verify in a
            glance, and everyone knows the moment a visitor arrives.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            {session && home ? (
              <>
                <Link href={home} className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-7 text-lg font-bold text-slate-950 transition hover:bg-emerald-400">
                  Open {portal} <ArrowRight size={20} />
                </Link>
                <Link href="/login" className="flex h-14 items-center justify-center rounded-2xl px-7 text-lg font-semibold ring-1 ring-white/20 transition hover:bg-white/10">
                  Switch account
                </Link>
              </>
            ) : (
              <>
                <Link href="/login?role=resident" className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-7 text-lg font-bold text-slate-950 transition hover:bg-emerald-400">
                  <Home size={20} /> I&apos;m a resident
                </Link>
                <Link href="/login?role=guard" className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-amber-400 px-7 text-lg font-bold text-slate-950 transition hover:bg-amber-300">
                  <ShieldCheck size={20} /> I&apos;m a guard
                </Link>
              </>
            )}
          </div>
          {session && <p className="mt-4 text-sm text-slate-400">Signed in as <span className="font-semibold text-slate-200">{session.name}</span> ({ROLE_LABEL[session.role]})</p>}
        </div>

        <div className="flex justify-center lg:justify-end"><PassPreview /></div>
      </section>

      {/* --------------------------- how it works --------------------------- */}
      <section className="relative mx-auto max-w-6xl px-5 pb-20">
        <h2 className="text-center text-sm font-bold uppercase tracking-widest text-slate-400">How it works</h2>
        <ol className="mt-8 grid gap-4 md:grid-cols-3">
          {STEPS.map(({ Icon, title, text }, i) => (
            <li key={title} className="rounded-3xl bg-white/5 p-6 ring-1 ring-white/10 backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="flex size-12 items-center justify-center rounded-2xl bg-white/10"><Icon size={24} /></span>
                <span className="text-5xl font-black text-white/10">{i + 1}</span>
              </div>
              <h3 className="mt-4 text-xl font-bold">{title}</h3>
              <p className="mt-1 text-slate-300">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ------------------------------ roles ------------------------------ */}
      <section className="relative mx-auto max-w-6xl px-5 pb-20">
        <h2 className="text-center text-3xl font-extrabold">Choose how you&apos;ll sign in</h2>
        <p className="mx-auto mt-2 max-w-lg text-center text-slate-400">Residents and security staff get different tools, so we send you to the right place.</p>
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {ROLES.map(({ href, Icon, label, title, text, points, ring, icon, btn }) => (
            <Link key={href} href={href} className={`group rounded-3xl bg-white/5 p-7 ring-1 ring-white/10 transition ${ring} hover:bg-white/[0.07]`}>
              <span className={`inline-flex size-14 items-center justify-center rounded-2xl ${icon}`}><Icon size={28} /></span>
              <p className="mt-5 text-xs font-bold uppercase tracking-widest text-slate-400">{label}</p>
              <h3 className="text-2xl font-extrabold">{title}</h3>
              <p className="mt-1 text-slate-300">{text}</p>
              <ul className="mt-4 space-y-1.5 text-slate-200">
                {points.map((p) => (
                  <li key={p} className="flex items-center gap-2"><span className="size-1.5 rounded-full bg-white/50" /> {p}</li>
                ))}
              </ul>
              <span className={`mt-6 inline-flex h-12 items-center gap-2 rounded-xl px-5 font-bold transition group-hover:gap-3 ${btn}`}>
                Sign in <ArrowRight size={18} />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* ----------------------------- features ---------------------------- */}
      <section className="relative mx-auto max-w-6xl px-5 pb-16">
        <div className="grid gap-px overflow-hidden rounded-3xl bg-white/10 ring-1 ring-white/10 md:grid-cols-3">
          {FEATURES.map(({ Icon, title, text }) => (
            <div key={title} className="bg-slate-950 p-6">
              <Icon className="text-emerald-400" size={26} />
              <h3 className="mt-3 text-lg font-bold">{title}</h3>
              <p className="mt-1 text-slate-400">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="relative mx-auto max-w-6xl border-t border-white/10 px-5 py-8 pb-[max(2rem,env(safe-area-inset-bottom))] text-sm text-slate-500">
        © {new Date().getFullYear()} Fast Pass · Built for gated estates and office parks
      </footer>
    </div>
  );
}