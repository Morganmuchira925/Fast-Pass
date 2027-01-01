import type { Metadata, Viewport } from "next";
import { redirect } from "next/navigation";
import { AppIcon } from "@/components/brand/Logo";
import { GuardLogoutButton } from "@/components/guard/GuardLogoutButton";
import { GuardRuntime } from "@/components/guard/GuardRuntime";
import { getSession } from "@/server/session";

export const metadata: Metadata = {
  title: "Gatehouse · Estate Gatehouse",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/pwa-icon/192", apple: "/pwa-icon/180" },
  appleWebApp: { capable: true, title: "Gatehouse", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#000000",
};

export default async function GuardLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session || session.role === "RESIDENT") redirect("/login");

  return (
    <div className="min-h-dvh bg-white text-black">
      <GuardRuntime />
      <header className="bg-black px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] text-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between">
          <div className="flex items-center gap-3">
            <AppIcon className="size-10 rounded-xl bg-white shadow-sm" alt="Fast Pass" />
            <div>
              <p className="text-lg font-black leading-tight">Gatehouse</p>
              <p className="text-sm text-slate-300">{session.name}{session.role === "ADMIN" ? " · Admin" : ""}</p>
            </div>
          </div>
          <GuardLogoutButton />
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 pb-32 pt-4">{children}</main>
    </div>
  );
}
