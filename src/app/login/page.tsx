import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/LoginForm";
import { SignedInCard } from "@/components/auth/SignedInCard";
import { homeForRole } from "@/lib/session-token";
import { getSession } from "@/server/session";

export const metadata: Metadata = { title: "Sign in · FAST PASS" };
export const dynamic = "force-dynamic";

/** Only same-site relative paths — never an open redirect. */
function safeNext(v: string | undefined): string | null {
  return v && v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/login") ? v : null;
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ role?: string; next?: string }> }) {
  const sp = await searchParams;
  const session = await getSession();
  const next = safeNext(sp.next);
  const initialMode = sp.role === "guard" || (sp.role !== "resident" && next?.startsWith("/guard")) ? "guard" : "resident";

  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-slate-950 p-4 text-white sm:p-8">
      <div className="bg-grid pointer-events-none absolute inset-0" />
      <div className="pointer-events-none absolute -right-32 top-0 size-[28rem] rounded-full bg-emerald-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -left-24 size-[26rem] rounded-full bg-amber-500/10 blur-3xl" />
      <div className="relative w-full">
        {session ? (
          <div className="flex justify-center">
            <SignedInCard name={session.name} role={session.role} home={homeForRole(session.role)} />
          </div>
        ) : (
          <LoginForm initialMode={initialMode} next={next} />
        )}
      </div>
    </main>
  );
}