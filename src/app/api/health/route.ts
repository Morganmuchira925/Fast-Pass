export const dynamic = "force-dynamic";

/** Cheap reachability probe: the guard app pings this to learn if the server is *really* reachable
 *  (navigator.onLine is true on a Wi-Fi network with no internet). */
const headers = { "Cache-Control": "no-store" };
export const GET = () => Response.json({ ok: true, t: Date.now() }, { headers });
export const HEAD = () => new Response(null, { status: 200, headers });
