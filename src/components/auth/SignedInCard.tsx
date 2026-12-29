"use client";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Loader2, LogOut } from "lucide-react";
import { useSafeSignOut } from "@/hooks/useSafeSignOut";
import type { UserRole } from "@/lib/constants";
import { initials, ROLE_LABEL } from "@/lib/format";

/** Shown on /login when a session already exists, so it's always clear who is signed in. */
export function SignedInCard({ name, role, home }: { name: string; role: UserRole; home: string }) {
  const { signOut, busy, pending, needsConfirm } = useSafeSignOut({ wipeOffline: role !== "RESIDENT" });
  const portal = role === "RESIDENT" ? "resident portal" : "gatehouse console";

  return (
    <div className="animate-fade-up w-full max-w-md rounded-3xl bg-white/5 p-7 text-center ring-1 ring-white/10 backdrop-blur">
      <div className="mx-auto flex size-20 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 text-3xl font-black text-slate-950">
        {initials(name)}
      </div>
      <p className="mt-4 text-sm font-semibold uppercase tracking-widest text-slate-400">You&apos;re signed in as</p>
      <h1 className="mt-1 text-3xl font-extrabold">{name}</h1>
      <span className="mt-2 inline-block rounded-full bg-emerald-400/15 px-3 py-1 text-sm font-bold text-emerald-300 ring-1 ring-emerald-400/30">
        {ROLE_LABEL[role]}
      </span>

      <Link
        href={home}
        className="mt-7 flex h-14 items-center justify-center gap-2 rounded-2xl bg-emerald-500 text-lg font-bold text-slate-950 transition hover:bg-emerald-400 active:scale-[0.99]"
      >
        Continue to {portal} <ArrowRight size={20} />
      </Link>

      <button
        onClick={signOut}
        disabled={busy}
        className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-base font-semibold text-slate-300 ring-1 ring-white/15 transition hover:bg-white/5 disabled:opacity-60"
      >
        {busy ? <Loader2 size={18} className="animate-spin" /> : <LogOut size={18} />}
        {needsConfirm ? `${pending} unsynced entries — tap again to discard & switch` : "Not you? Sign in as someone else"}
      </button>

      <Link
        href="/"
        className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold text-slate-400 transition hover:bg-white/5 hover:text-white"
      >
        <ArrowLeft size={16} /> Back to home
      </Link>
    </div>
  );
}