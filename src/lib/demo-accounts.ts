/**
 * Sample accounts created by `npm run db:seed`. Shown as one-tap fill-ins on the login screen
 * in development only (or when NEXT_PUBLIC_SHOW_DEMO_LOGINS=true). Never enable in production.
 */
export const SHOW_DEMO_LOGINS =
  process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_SHOW_DEMO_LOGINS === "true";

export const DEMO_PASSWORD = "Password123!";

export interface DemoAccount {
  email: string;
  name: string;
  role: "RESIDENT" | "GUARD" | "ADMIN";
  detail: string;
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  { email: "amina@example.com", name: "Amina Wanjiru", role: "RESIDENT", detail: "Block A · Unit A1" },
  { email: "brian@example.com", name: "Brian Otieno", role: "RESIDENT", detail: "Block A · Unit A2" },
  { email: "cynthia@example.com", name: "Cynthia Mwangi", role: "RESIDENT", detail: "Block B · Unit B1" },
  { email: "peter.guard@gatehouse.test", name: "Guard Peter", role: "GUARD", detail: "Main gate" },
  { email: "grace.guard@gatehouse.test", name: "Guard Grace", role: "GUARD", detail: "Night shift" },
  { email: "admin@gatehouse.test", name: "Estate Admin", role: "ADMIN", detail: "Full access" },
];