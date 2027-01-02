import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BellRing,
  Car,
  CheckCircle2,
  ClipboardCheck,
  Home,
  QrCode,
  ScanLine,
  ShieldCheck,
  WifiOff,
  type LucideIcon,
} from "lucide-react";
import { AppIcon } from "@/components/brand/Logo";
import { PassPreview } from "@/components/brand/PassPreview";
import { ThemeToggle } from "@/components/brand/ThemeToggle";
import { initials, ROLE_LABEL } from "@/lib/format";
import { homeForRole } from "@/lib/session-token";
import { getSession } from "@/server/session";

export const metadata: Metadata = {
  title: "FastPass — Faster gates. Verified visitors.",
  description: "Digital visitor passes, guard verification and package tracking for gated estates and office parks.",
};
export const dynamic = "force-dynamic";

const STEPS: { Icon: LucideIcon; step: string; title: string; text: string }[] = [
  {
    Icon: QrCode,
    step: "Step 1",
    title: "Host or resident invites",
    text: "Create a one-time or time-window pass and share the QR code or backup PIN via link or message.",
  },
  {
    Icon: ScanLine,
    step: "Step 2",
    title: "Guard verifies",
    text: "Scan the QR or key in the backup PIN. Clear verified, expiring, or revoked status in a second.",
  },
  {
    Icon: BellRing,
    step: "Step 3",
    title: "Everyone's notified",
    text: "The resident or host receives an instant arrival alert and every gate event is logged automatically.",
  },
];

const ROLES: {
  href: string;
  Icon: LucideIcon;
  eyebrow: string;
  title: string;
  text: string;
  points: string[];
  cta: string;
  iconBoxClass: string;
  eyebrowClass: string;
  checkClass: string;
  buttonClass: string;
}[] = [
  {
    href: "/login?role=resident",
    Icon: Home,
    eyebrow: "For residents & hosts",
    title: "Resident & host portal",
    text: "Invite guests, couriers, and contractors without calling the gatehouse.",
    points: [
      "Passes issued in under 10 seconds",
      "Revoke or extend access any time",
      "Deliveries and vendors tracked for you",
    ],
    cta: "Sign in to portal",
    iconBoxClass:
      "bg-light-surface-container text-light-primary dark:bg-dark-surface-container dark:text-dark-primary",
    eyebrowClass: "text-light-primary dark:text-dark-primary",
    checkClass: "text-light-primary dark:text-dark-primary",
    buttonClass:
      "bg-light-primary text-light-on-primary hover:bg-light-primary-container focus-visible:outline-light-primary dark:bg-dark-primary dark:text-dark-on-primary dark:hover:opacity-90 dark:focus-visible:outline-dark-primary",
  },
  {
    href: "/login?role=guard",
    Icon: ShieldCheck,
    eyebrow: "For security",
    title: "Gatehouse console",
    text: "Built for bright sunlight, night shifts, and patchy gatehouse internet.",
    points: [
      "QR, PIN, and plate recognition",
      "Keeps verifying even when offline",
      "Live on-site visitor and vehicle log",
    ],
    cta: "Open guard console",
    iconBoxClass:
      "bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container",
    eyebrowClass: "text-light-secondary dark:text-dark-secondary",
    checkClass: "text-light-secondary dark:text-dark-secondary",
    buttonClass:
      "bg-light-secondary-container text-light-on-secondary-container hover:opacity-90 focus-visible:outline-light-secondary dark:bg-dark-secondary-container dark:text-dark-on-secondary-container dark:focus-visible:outline-dark-secondary",
  },
];

const FEATURES: { Icon: LucideIcon; title: string; text: string }[] = [
  {
    Icon: WifiOff,
    title: "Offline-first",
    text: "Checks and logs continue without internet, then sync automatically.",
  },
  {
    Icon: Car,
    title: "Plate recognition",
    text: "Match resident and guest vehicles automatically at the barrier.",
  },
  {
    Icon: ClipboardCheck,
    title: "Tamper-proof log",
    text: "Every gate event is recorded in an append-only audit trail.",
  },
];

export default async function HomePage() {
  const session = await getSession();
  const home = session ? homeForRole(session.role) : null;
  const portal = session?.role === "RESIDENT" ? "resident portal" : "gatehouse console";

  return (
    <div className="flex min-h-dvh flex-col bg-light-surface font-body text-light-on-surface transition-colors duration-state-change ease-state-change dark:bg-dark-surface dark:text-dark-on-surface">
      {/* Top Site Navigation */}
      <header className="w-full border-b border-light-outline-variant bg-light-surface pt-[env(safe-area-inset-top)] transition-colors duration-state-change ease-state-change dark:border-dark-outline-variant dark:bg-dark-surface">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-gutter-sm px-page-margin py-3 sm:gap-gutter-md">
          <Link
            href="/"
            className="inline-flex shrink-0 items-center gap-gutter-sm rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary dark:focus-visible:outline-dark-primary"
          >
            <span className="inline-flex size-9 items-center justify-center rounded-[10px] transition-colors duration-state-change ease-state-change dark:bg-light-surface-container-lowest dark:p-1">
              <AppIcon className="size-full rounded-sm" alt="" />
            </span>
            <span className="font-headline text-title-lg tracking-tight text-light-on-surface dark:text-dark-on-surface">
              FastPass
            </span>
          </Link>

          <nav aria-label="Primary" className="flex items-center gap-gutter-xs sm:gap-gutter-md">
            <a
              href="#how-it-works"
              className="hidden px-gutter-sm py-2 font-label text-label-lg text-light-on-surface-variant transition-colors duration-state-change ease-state-change hover:text-light-on-surface sm:inline-flex dark:text-dark-on-surface-variant dark:hover:text-dark-on-surface"
            >
              How it works
            </a>

            <ThemeToggle />

            {session && home ? (
              <Link
                href={home}
                className="flex items-center gap-2.5 rounded-full border border-light-outline-variant bg-light-surface-container-lowest py-1 pl-1 pr-3 text-light-on-surface transition-colors duration-state-change ease-state-change hover:bg-light-surface-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary dark:border-dark-outline-variant dark:bg-dark-surface-container-low dark:text-dark-on-surface dark:hover:bg-dark-surface-container dark:focus-visible:outline-dark-primary"
              >
                <span className="flex size-8 items-center justify-center rounded-full bg-light-primary font-label text-label-sm text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary">
                  {initials(session.name)}
                </span>
                <span className="hidden text-left leading-tight sm:block">
                  <span className="block font-label text-label-sm">{session.name}</span>
                  <span className="block text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {ROLE_LABEL[session.role]}
                  </span>
                </span>
              </Link>
            ) : (
              <a
                href="#sign-in"
                className="inline-flex shrink-0 items-center justify-center rounded-full border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2 font-label text-label-lg text-light-on-surface transition-colors duration-state-change ease-state-change hover:bg-light-surface-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary sm:px-gutter-lg dark:border-dark-outline-variant dark:bg-dark-surface-container-low dark:text-dark-on-surface dark:hover:bg-dark-surface-container dark:focus-visible:outline-dark-primary"
              >
                Sign in
              </a>
            )}
          </nav>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section */}
        <section className="mx-auto max-w-[1200px] px-page-margin py-8 lg:flex lg:min-h-[calc(100dvh-61px)] lg:items-center lg:py-6">
          <div className="grid w-full grid-cols-1 items-center gap-gutter-xl lg:grid-cols-12 lg:gap-8">
            {/* Left Column: Proposition & Role CTAs */}
            <div className="flex flex-col items-start gap-5 lg:col-span-7">
              <span className="inline-flex items-center gap-gutter-xs rounded-full border border-light-outline-variant bg-light-surface-container px-3 py-1 font-label text-label-sm text-light-primary dark:border-dark-outline-variant dark:bg-dark-surface-container dark:text-dark-primary">
                <span className="size-2 rounded-full bg-light-primary dark:bg-dark-primary" aria-hidden="true" />
                <span>Gated property security, simplified</span>
              </span>

              <h1 className="text-balance font-display text-display-lg-mobile text-light-on-surface md:text-display-lg dark:text-dark-on-surface">
                Faster gates.
                <br />
                <span className="text-light-primary-container dark:text-dark-primary">
                  Verified visitors.
                </span>
              </h1>

              <p className="max-w-prose text-pretty font-body text-body-lg text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Replace the paper logbook with expiring QR and PIN passes. Hosts invite in seconds, guards verify in a
                glance, and everyone knows the moment a visitor arrives.
              </p>

              <div className="flex flex-wrap items-center gap-gutter-md pt-gutter-xs">
                {session && home ? (
                  <>
                    <Link
                      href={home}
                      className="inline-flex items-center justify-center gap-gutter-sm rounded-full bg-light-primary px-gutter-lg py-3 font-label text-label-lg text-light-on-primary transition-colors duration-state-change ease-state-change hover:bg-light-primary-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary active:scale-95 dark:bg-dark-primary dark:text-dark-on-primary dark:hover:opacity-90 dark:focus-visible:outline-dark-primary"
                    >
                      <span>Open {portal}</span>
                      <ArrowRight className="size-5" aria-hidden="true" />
                    </Link>
                    <Link
                      href="/login"
                      className="inline-flex items-center justify-center gap-gutter-sm rounded-full border border-light-outline-variant bg-light-surface-container-lowest px-gutter-lg py-3 font-label text-label-lg text-light-on-surface transition-colors duration-state-change ease-state-change hover:bg-light-surface-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary active:scale-95 dark:border-dark-outline-variant dark:bg-dark-surface-container-low dark:text-dark-on-surface dark:hover:bg-dark-surface-container dark:focus-visible:outline-dark-primary"
                    >
                      Switch account
                    </Link>
                  </>
                ) : (
                  <>
                    <Link
                      href="/login?role=resident"
                      className="inline-flex items-center justify-center gap-gutter-sm rounded-full bg-light-primary px-gutter-lg py-3 font-label text-label-lg text-light-on-primary transition-colors duration-state-change ease-state-change hover:bg-light-primary-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary active:scale-95 dark:bg-dark-primary dark:text-dark-on-primary dark:hover:opacity-90 dark:focus-visible:outline-dark-primary"
                    >
                      <Home className="size-5" aria-hidden="true" />
                      <span>I&apos;m a resident or host</span>
                    </Link>
                    <Link
                      href="/login?role=guard"
                      className="inline-flex items-center justify-center gap-gutter-sm rounded-full bg-light-secondary-container px-gutter-lg py-3 font-label text-label-lg text-light-on-secondary-container transition-opacity duration-state-change ease-state-change hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-secondary active:scale-95 dark:bg-dark-secondary-container dark:text-dark-on-secondary-container dark:focus-visible:outline-dark-secondary"
                    >
                      <ShieldCheck className="size-5" aria-hidden="true" />
                      <span>I&apos;m a guard</span>
                    </Link>
                  </>
                )}
              </div>

              {session ? (
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Signed in as{" "}
                  <span className="font-semibold text-light-on-surface dark:text-dark-on-surface">{session.name}</span>{" "}
                  ({ROLE_LABEL[session.role]}).
                </p>
              ) : (
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Built for residential estates, luxury towers, and commercial parks.
                </p>
              )}
            </div>

            {/* Right Column: Interactive Digital Gate Pass Preview */}
            <div className="flex justify-center lg:col-span-5 lg:justify-end">
              <PassPreview />
            </div>
          </div>
        </section>

        {/* How It Works Section */}
        <section
          id="how-it-works"
          className="scroll-mt-6 border-y border-light-outline-variant bg-light-surface-container-low transition-colors duration-state-change ease-state-change dark:border-dark-outline-variant dark:bg-dark-surface-container-low"
        >
          <div className="mx-auto max-w-[1200px] px-page-margin py-section">
            <div className="mb-gutter-xl flex flex-col items-start gap-gutter-sm text-left md:items-center md:text-center">
              <h2 className="text-balance font-headline text-headline-lg-mobile text-light-on-surface md:text-headline-lg dark:text-dark-on-surface">
                How it works
              </h2>
              <p className="max-w-prose text-pretty font-body text-body-lg text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Three steps from invite to verified gate entry, with no app download required for guests.
              </p>
            </div>

            <div className="grid grid-cols-1 items-stretch gap-gutter-lg md:grid-cols-3">
              {STEPS.map(({ Icon, step, title, text }) => (
                <article
                  key={step}
                  className="flex h-full flex-col gap-gutter-md rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg dark:border-dark-outline-variant dark:bg-dark-surface-container"
                >
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <span className="inline-flex size-10 items-center justify-center rounded-md bg-light-surface-container text-light-primary dark:bg-dark-surface-container-high dark:text-dark-primary">
                      <Icon className="size-[22px]" aria-hidden="true" />
                    </span>
                    <span className="font-mono text-mono-meta tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {step}
                    </span>
                  </div>
                  <h3 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">{title}</h3>
                  <p className="text-pretty font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {text}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Choose How You'll Sign In Section */}
        <section id="sign-in" className="mx-auto max-w-[1200px] scroll-mt-6 px-page-margin py-section">
          <div className="mb-gutter-xl flex flex-col items-start gap-gutter-sm text-left md:items-center md:text-center">
            <h2 className="text-balance font-headline text-headline-lg-mobile text-light-on-surface md:text-headline-lg dark:text-dark-on-surface">
              Choose how you&apos;ll sign in
            </h2>
            <p className="max-w-prose text-pretty font-body text-body-lg text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Residents, corporate hosts, and security staff get dedicated tools, so we route you straight to the right
              workspace.
            </p>
          </div>

          <div className="mb-gutter-xl grid grid-cols-1 items-stretch gap-gutter-lg md:grid-cols-2">
            {ROLES.map(({ href, Icon, eyebrow, title, text, points, cta, iconBoxClass, eyebrowClass, checkClass, buttonClass }) => (
              <article
                key={href}
                className="flex h-full flex-col justify-between gap-gutter-lg rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl dark:border-dark-outline-variant dark:bg-dark-surface-container-low"
              >
                <div className="flex flex-col gap-gutter-md">
                  <span className={`inline-flex size-12 items-center justify-center rounded-lg ${iconBoxClass}`}>
                    <Icon className="size-6" aria-hidden="true" />
                  </span>
                  <div className="flex flex-col gap-gutter-xs">
                    <span className={`font-mono text-mono-meta uppercase ${eyebrowClass}`}>{eyebrow}</span>
                    <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                      {title}
                    </h3>
                    <p className="text-pretty font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {text}
                    </p>
                  </div>
                  <ul className="flex flex-col gap-gutter-sm pt-gutter-xs">
                    {points.map((point) => (
                      <li
                        key={point}
                        className="flex items-center gap-gutter-sm font-body text-body-md text-light-on-surface dark:text-dark-on-surface"
                      >
                        <CheckCircle2 className={`size-[18px] shrink-0 ${checkClass}`} aria-hidden="true" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <footer>
                  <Link
                    href={href}
                    className={`inline-flex items-center justify-center gap-gutter-sm rounded-full px-gutter-lg py-3 font-label text-label-lg transition-all duration-state-change ease-state-change focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-95 ${buttonClass}`}
                  >
                    <span>{cta}</span>
                    <ArrowRight className="size-[18px]" aria-hidden="true" />
                  </Link>
                </footer>
              </article>
            ))}
          </div>

          {/* Unified Infrastructure Trust Strip */}
          <div className="grid grid-cols-1 divide-y divide-light-outline-variant rounded-xl border border-light-outline-variant bg-light-surface-container-low md:grid-cols-3 md:divide-x md:divide-y-0 dark:divide-dark-outline-variant dark:border-dark-outline-variant dark:bg-dark-surface-container-low">
            {FEATURES.map(({ Icon, title, text }) => (
              <div key={title} className="flex flex-col gap-gutter-xs p-gutter-lg">
                <Icon className="mb-gutter-xs size-[22px] text-light-primary dark:text-dark-primary" aria-hidden="true" />
                <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">{title}</h3>
                <p className="text-pretty font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {text}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-light-outline-variant bg-light-surface pb-[env(safe-area-inset-bottom)] transition-colors duration-state-change ease-state-change dark:border-dark-outline-variant dark:bg-dark-surface">
        <div className="mx-auto flex max-w-[1200px] flex-col items-center justify-between gap-gutter-sm px-page-margin py-gutter-lg sm:flex-row">
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            © {new Date().getFullYear()} FastPass · Built for gated estates, luxury towers, and office parks
          </p>
          <p className="font-mono text-mono-meta text-light-on-surface-variant dark:text-dark-on-surface-variant">
            QR + PIN Gate Verification
          </p>
        </div>
      </footer>
    </div>
  );
}
