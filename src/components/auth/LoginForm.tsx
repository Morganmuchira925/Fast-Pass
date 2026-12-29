"use client";
import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft, BellRing, CheckCircle2, Eye, EyeOff, Home, KeyRound, Loader2, Lock, LogIn, Mail,
  QrCode, ScanLine, ShieldCheck, WifiOff, Car, type LucideIcon,
} from "lucide-react";
import { loginAction } from "@/app/actions/auth";
import { Logo } from "@/components/brand/Logo";
import type { UserRole } from "@/lib/constants";
import { DEMO_ACCOUNTS, DEMO_PASSWORD, SHOW_DEMO_LOGINS, type DemoAccount } from "@/lib/demo-accounts";
import { initials, ROLE_LABEL } from "@/lib/format";

type Mode = "resident" | "guard";

const THEME: Record<
  Mode,
  {
    tab: string;
    title: string;
    blurb: string;
    lands: string;
    cta: string;
    btn: string;
    focus: string;
    glow: string;
    chip: string;
    bullets: { Icon: LucideIcon; text: string }[];
  }
> = {
  resident: {
    tab: "Resident",
    title: "Resident portal",
    blurb: "Invite visitors in seconds and always know who is at your gate.",
    lands: "your passes, gate activity and packages",
    cta: "Sign in as a resident",
    btn: "bg-emerald-500 text-slate-950 hover:bg-emerald-400",
    focus: "focus:border-emerald-400 focus:ring-emerald-400/30",
    glow: "bg-emerald-500/25",
    chip: "text-emerald-300 bg-emerald-400/15 ring-emerald-400/30",
    bullets: [
      { Icon: QrCode, text: "Create one-time QR & PIN passes" },
      { Icon: BellRing, text: "Instant alerts when visitors arrive" },
      { Icon: Home, text: "Packages at the gate, tracked for you" },
    ],
  },
  guard: {
    tab: "Guard / Admin",
    title: "Gatehouse console",
    blurb: "Verify visitors fast, log entries and keep working when the internet drops.",
    lands: "the verification console",
    cta: "Sign in to the gatehouse",
    btn: "bg-amber-400 text-slate-950 hover:bg-amber-300",
    focus: "focus:border-amber-400 focus:ring-amber-400/30",
    glow: "bg-amber-500/25",
    chip: "text-amber-300 bg-amber-400/15 ring-amber-400/30",
    bullets: [
      { Icon: ScanLine, text: "Scan QR codes or key in a PIN" },
      { Icon: WifiOff, text: "Offline-ready with automatic sync" },
      { Icon: Car, text: "Licence plate recognition" },
    ],
  },
};

const modeOf = (role: UserRole): Mode => (role === "RESIDENT" ? "resident" : "guard");

export function LoginForm({ initialMode, next }: { initialMode: Mode; next: string | null }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [welcome, setWelcome] = useState<{ name: string; role: UserRole; note: string | null } | null>(null);
  const [pending, start] = useTransition();
  const emailRef = useRef<HTMLInputElement>(null);
  const t = THEME[mode];

  const demos = useMemo(() => DEMO_ACCOUNTS.filter((a) => modeOf(a.role) === mode), [mode]);
  const known = DEMO_ACCOUNTS.find((a) => a.email === email.trim().toLowerCase());

  function pick(a: DemoAccount) {
    setEmail(a.email);
    setPassword(DEMO_PASSWORD);
    setError(null);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await loginAction({ email, password });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      const { name, role, home } = res.data;
      const mismatch = modeOf(role) !== mode;
      setWelcome({
        name,
        role,
        note: mismatch ? `That's ${role === "RESIDENT" ? "a resident" : "a staff"} account, so we're taking you to the ${role === "RESIDENT" ? "resident portal" : "gatehouse console"}.` : null,
      });
      setTimeout(() => {
        router.replace(next ?? home);
        router.refresh();
      }, mismatch ? 1600 : 1000);
    });
  }

  const field =
    "h-14 w-full rounded-xl border border-white/15 bg-white/5 pl-12 pr-4 text-lg text-white placeholder:text-slate-500 outline-none ring-4 ring-transparent transition";

  return (
    <div className="relative mx-auto grid w-full max-w-5xl overflow-hidden rounded-[2rem] bg-slate-900/70 ring-1 ring-white/10 backdrop-blur lg:grid-cols-[1fr_1.05fr]">
      {/* ------------------------------ left: who/what ------------------------------ */}
      <aside className="relative hidden flex-col justify-between overflow-hidden p-10 lg:flex">
        <div className={`pointer-events-none absolute -left-24 -top-24 size-80 rounded-full blur-3xl transition-colors duration-500 ${t.glow}`} />
        <Link href="/" className="relative w-fit"><Logo /></Link>
        <div className="relative">
          <span className={`inline-block rounded-full px-3 py-1 text-xs font-bold uppercase tracking-widest ring-1 transition-colors ${t.chip}`}>
            {t.tab}
          </span>
          <h2 className="mt-4 text-4xl font-extrabold leading-tight">{t.title}</h2>
          <p className="mt-3 max-w-sm text-lg text-slate-300">{t.blurb}</p>
          <ul className="mt-8 space-y-4">
            {t.bullets.map(({ Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-slate-200">
                <span className="flex size-10 items-center justify-center rounded-xl bg-white/10"><Icon size={20} /></span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-slate-400">After signing in you&apos;ll land on {t.lands}.</p>
      </aside>

      {/* ------------------------------- right: form -------------------------------- */}
      <section className="relative p-6 sm:p-10">
        <div className="mb-6 flex items-center justify-between">
          <Link
            href="/"
            aria-label="Back to home"
            className="inline-flex items-center gap-2 rounded-xl bg-white/5 px-3.5 py-2 text-sm font-semibold text-slate-200 ring-1 ring-white/10 transition hover:bg-white/10 hover:text-white"
          >
            <ArrowLeft size={16} /> Back to home
          </Link>
          <Logo className="scale-90 lg:hidden" />
        </div>

        {welcome ? (
          <div className="animate-fade-up flex min-h-[26rem] flex-col items-center justify-center text-center" role="status">
            <div className="flex size-20 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 text-3xl font-black text-slate-950">
              {initials(welcome.name)}
            </div>
            <CheckCircle2 className="-mt-4 ml-14 rounded-full bg-slate-900 text-emerald-400" size={28} />
            <h2 className="mt-3 text-3xl font-extrabold">Welcome, {welcome.name.split(" ")[0]}</h2>
            <p className="mt-1 text-slate-300">{ROLE_LABEL[welcome.role]}</p>
            {welcome.note && <p className="mt-4 max-w-xs rounded-xl bg-amber-400/15 p-3 text-sm font-medium text-amber-200">{welcome.note}</p>}
            <p className="mt-6 flex items-center gap-2 text-slate-400"><Loader2 size={16} className="animate-spin" /> Opening your workspace…</p>
          </div>
        ) : (
          <>
            <h1 className="text-3xl font-extrabold">Welcome back</h1>
            <p className="mt-1 text-slate-400">Choose how you use the estate, then sign in.</p>

            <div role="tablist" aria-label="Account type" className="mt-6 grid grid-cols-2 gap-1.5 rounded-2xl bg-white/5 p-1.5 ring-1 ring-white/10">
              {(["resident", "guard"] as const).map((m) => {
                const Icon = m === "resident" ? Home : ShieldCheck;
                const active = mode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => { setMode(m); setError(null); emailRef.current?.focus(); }}
                    className={`flex h-12 items-center justify-center gap-2 rounded-xl text-base font-bold transition ${
                      active ? (m === "resident" ? "bg-emerald-500 text-slate-950" : "bg-amber-400 text-slate-950") : "text-slate-300 hover:bg-white/5"
                    }`}
                  >
                    <Icon size={18} /> {THEME[m].tab}
                  </button>
                );
              })}
            </div>

            <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
              <div>
                <label htmlFor="email" className="mb-1.5 block text-sm font-semibold text-slate-300">Email</label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={20} />
                  <input
                    ref={emailRef}
                    id="email" name="email" type="email" inputMode="email" required autoComplete="username"
                    value={email} onChange={(e) => setEmail(e.target.value)}
                    placeholder={mode === "resident" ? "you@example.com" : "name@gatehouse.test"}
                    className={`${field} ${t.focus}`}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="password" className="mb-1.5 block text-sm font-semibold text-slate-300">Password</label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={20} />
                  <input
                    id="password" name="password" type={show ? "text" : "password"} required autoComplete="current-password"
                    value={password} onChange={(e) => setPassword(e.target.value)}
                    placeholder="Your password"
                    className={`${field} pr-14 ${t.focus}`}
                  />
                  <button
                    type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"}
                    className="absolute right-2 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10"
                  >
                    {show ? <EyeOff size={20} /> : <Eye size={20} />}
                  </button>
                </div>
              </div>

              {error && (
                <p role="alert" className="flex items-start gap-2 rounded-xl bg-red-500/15 p-3 text-sm font-medium text-red-200 ring-1 ring-red-400/30">
                  <KeyRound size={18} className="mt-0.5 shrink-0" /> {error}
                </p>
              )}

              <button
                disabled={pending}
                className={`flex h-14 items-center justify-center gap-2 rounded-2xl text-lg font-bold transition active:scale-[0.99] disabled:opacity-60 ${t.btn}`}
              >
                {pending ? <Loader2 className="animate-spin" /> : <LogIn size={20} />}
                {pending ? "Signing in…" : known ? `Sign in as ${known.name}` : t.cta}
              </button>
              {known && (
                <p className="-mt-1 text-center text-sm text-slate-400">
                  {ROLE_LABEL[known.role]} · {known.detail}
                </p>
              )}
            </form>

            {/* {SHOW_DEMO_LOGINS && (
              <div className="mt-7 rounded-2xl bg-white/5 p-4 ring-1 ring-white/10">
                <p className="mb-3 text-xs font-bold uppercase tracking-widest text-slate-400">
                  Demo accounts · tap to fill in
                </p>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {demos.map((a) => (
                    <li key={a.email}>
                      <button
                        type="button" onClick={() => pick(a)} aria-pressed={known?.email === a.email}
                        className={`flex w-full items-center gap-3 rounded-xl p-2.5 text-left ring-1 transition ${
                          known?.email === a.email ? "bg-white/10 ring-white/40" : "ring-white/10 hover:bg-white/5"
                        }`}
                      >
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-sm font-black">{initials(a.name)}</span>
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">{a.name}</span>
                          <span className="block truncate text-xs text-slate-400">{ROLE_LABEL[a.role]} · {a.detail}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )} */}
          </>
        )}
      </section>
    </div>
  );
}