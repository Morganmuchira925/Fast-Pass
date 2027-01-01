/* Estate Gatehouse service worker.
 * - /_next/static, icons, OCR assets: cache-first (content-hashed or immutable)
 * - /guard pages: network-first (3.5 s), falling back to the last good copy so the console opens offline
 * - everything else (API, server actions, RSC payloads, login): untouched
 * The *data* the console needs offline lives in IndexedDB (src/lib/offline-sync.ts), not here.
 */
const V = "gh-v2";
const STATIC = `${V}-static`;
const PAGES = `${V}-pages`;
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC).then((c) => c.addAll([OFFLINE_URL])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(V)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e)),
    );
  });
}

async function cacheFirst(req) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

async function guardPage(req, url) {
  const cache = await caches.open(PAGES);
  try {
    const res = await withTimeout(fetch(req), 3500);
    // Never cache redirects (e.g. an expired session bouncing to /login) or errors.
    if (res.ok && !res.redirected && res.type === "basic") cache.put(url.pathname, res.clone());
    return res;
  } catch {
    return (
      (await cache.match(url.pathname)) ||
      (await cache.match("/guard")) ||
      (await caches.match(OFFLINE_URL)) ||
      new Response("Offline", { status: 503 })
    );
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const p = url.pathname;
  if (
    p.startsWith("/_next/static/") ||
    p.startsWith("/pwa-icon/") ||
    p.startsWith("/tesseract/") ||
    p === "/fastpass_app_icon.jpeg" ||
    p === "/fastpass_primary_logo.jpeg"
  ) {
    event.respondWith(cacheFirst(req));
    return;
  }

  const isRsc = req.headers.get("RSC") || url.searchParams.has("_rsc");
  const isGuardPath = p === "/guard" || p.startsWith("/guard/");
  const isDocument = req.mode === "navigate" || req.headers.get("x-gh-warm") === "1";
  if (isGuardPath && isDocument && !isRsc) {
    event.respondWith(guardPage(req, url));
  }
});
