import type { VisitorType } from "./constants";

export const VISITOR_LABEL: Record<VisitorType, string> = {
  GUEST: "Guest",
  DELIVERY: "Delivery",
  CONTRACTOR: "Contractor",
};

export const ROLE_LABEL = {
  RESIDENT: "Resident",
  GUARD: "Security guard",
  ADMIN: "Administrator",
} as const;

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "")).toUpperCase() || "?";
}

export function formatCountdown(ms: number): string {
  if (ms <= 0) return "Expired";
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${String(sec).padStart(2, "0")}s`;
}

export function timeAgo(date: Date | string, nowMs: number): string {
  const diff = Math.max(0, nowMs - new Date(date).getTime());
  const m = Math.floor(diff / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.floor(h / 24)} d ago`;
}

/** Locale/timezone dependent — render inside an element with suppressHydrationWarning. */
export function formatWhen(date: Date | string): string {
  return new Date(date).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" });
}

/** Value for <input type="datetime-local"> in the user's local time. */
export function toLocalInput(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function pinSpaced(pin: string): string {
  return `${pin.slice(0, 3)} ${pin.slice(3)}`;
}
