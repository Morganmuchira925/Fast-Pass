"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { logoutAction } from "@/app/actions/auth";

export function LogoutButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      disabled={pending}
      onClick={() =>
        start(async () => {
          await logoutAction();
          router.replace("/login");
          router.refresh();
        })
      }
      aria-label="Sign out"
      className="flex size-11 items-center justify-center rounded-full bg-white/10 text-white active:bg-white/20 disabled:opacity-50"
    >
      <LogOut size={20} />
    </button>
  );
}
