"use client";
import { LogOut } from "lucide-react";
import { useSafeSignOut } from "@/hooks/useSafeSignOut";

export function GuardLogoutButton() {
  const { signOut, busy, pending, needsConfirm } = useSafeSignOut({ wipeOffline: true });

  if (needsConfirm) {
    return (
      <button
        onClick={signOut}
        disabled={busy}
        className="flex h-11 items-center gap-2 rounded-full bg-red-600 px-4 text-sm font-black text-white"
      >
        <LogOut size={18} /> {pending} unsynced · tap to discard &amp; sign out
      </button>
    );
  }
  return (
    <button
      onClick={signOut}
      disabled={busy}
      aria-label="Sign out"
      className="flex size-11 items-center justify-center rounded-full bg-white/10 text-white active:bg-white/20 disabled:opacity-50"
    >
      <LogOut size={20} />
    </button>
  );
}