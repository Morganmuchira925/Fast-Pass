"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

const STORAGE_KEY = "fastpass-theme";
const MEDIA_QUERY = "(prefers-color-scheme: dark)";

function readStoredTheme(): "dark" | "light" | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === "dark" || value === "light" ? value : null;
  } catch {
    return null;
  }
}

export function ThemeToggle() {
  const [isDark, setIsDark] = useState<boolean | null>(null);

  useEffect(() => {
    const apply = (dark: boolean) => {
      document.documentElement.classList.toggle("dark", dark);
      setIsDark(dark);
    };

    const stored = readStoredTheme();
    const mq = window.matchMedia(MEDIA_QUERY);
    apply(stored !== null ? stored === "dark" : mq.matches);

    const handleSystemChange = (event: MediaQueryListEvent) => {
      if (readStoredTheme() === null) {
        apply(event.matches);
      }
    };

    mq.addEventListener("change", handleSystemChange);
    return () => mq.removeEventListener("change", handleSystemChange);
  }, []);

  function toggle() {
    const currentlyDark = document.documentElement.classList.contains("dark");
    const next = !currentlyDark;
    document.documentElement.classList.toggle("dark", next);
    setIsDark(next);
    try {
      localStorage.setItem(STORAGE_KEY, next ? "dark" : "light");
    } catch {
      // Ignore storage failures (e.g. private browsing restrictions).
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={isDark ?? undefined}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className="inline-flex cursor-pointer items-center gap-gutter-xs rounded-full border border-light-outline-variant bg-light-surface-container-low px-3 py-1.5 text-light-on-surface transition-colors duration-state-change ease-state-change hover:bg-light-surface-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary dark:border-dark-outline-variant dark:bg-dark-surface-container-low dark:text-dark-on-surface dark:hover:bg-dark-surface-container dark:focus-visible:outline-dark-primary"
    >
      <Moon className="size-4 text-light-secondary dark:hidden" aria-hidden="true" />
      <Sun className="hidden size-4 text-dark-secondary dark:block" aria-hidden="true" />
      <span className="font-label text-label-sm dark:hidden">Dark</span>
      <span className="hidden font-label text-label-sm dark:inline">Light</span>
    </button>
  );
}
