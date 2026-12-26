import { expireStalePasses } from "@/server/services/passes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Call every few minutes (Vercel Cron / system cron) with `Authorization: Bearer $CRON_SECRET`. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const expired = await expireStalePasses();
  return Response.json({ expired });
}
