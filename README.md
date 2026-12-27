# Estate Gatehouse — Phase 1

## Setup
```bash
npm install
cp .env.example .env          # fill DATABASE_URL + PASS_SIGNING_SECRET
createdb estate_gatehouse     # or use Neon/Supabase

npm run db:generate           # creates SQL migration in ./drizzle
npm run db:migrate            # applies it
npm run db:immutable          # makes gate_logs append-only (optional but recommended)
npm run db:seed               # sample estate data (prints sample PINs)
npm run dev
```

## Folder structure (grows each phase)
```
src/
  app/            layout, landing page (resident/ and guard/ arrive in Phases 3–4)
  db/             schema.ts, index.ts, seed.ts, immutability.sql
  lib/            password.ts (P1) · pass-crypto.ts, validation (P2) · offline-sync.ts, anpr.ts (P5)
drizzle/          generated migrations
drizzle.config.ts
```

---

# Phase 2 — crypto, validation, server logic

```
npm run selftest        # token, status and Zod checks (no DB needed)
```

## Layout
```
src/lib/        constants · pass-crypto (HMAC tokens, Web Crypto) · pass-status (GREEN/AMBER/RED)
                pin · plate · pass-presets · validation (Zod) · session-token · errors · action-result
src/server/     env · session · events (LISTEN/NOTIFY) · api
  services/     passes · verify · gate · packages · auth
src/app/actions auth · passes · gate · packages          (Server Actions → ActionResult<T>)
src/app/api/    sync (POST outbox) · sync/snapshot (GET cache data) · events (SSE) · cron/expire
src/middleware.ts   protects /resident and /guard by role
src/app/login   sign-in page
```

## Behaviour worth knowing
- **Entry consumes a use atomically** in one `UPDATE … WHERE used_count < max_uses AND window valid`.
- **Idempotent logs:** client-generated event `id`; re-sending returns `DUPLICATE`.
- **Offline conflicts:** `/api/sync` applies events oldest-first. A late sync that can't consume a use is stored as ENTRY with a `[SYNC CONFLICT]` note (the person did enter); online failures become `DENIED`.
- **EXIT** is always allowed and never consumes uses (`insideCount` in the verify result drives the button).
- **SSE** needs a direct (non-pooled) Postgres connection; otherwise it emits `unsupported` and the UI polls.

## Try it (after seeding, `npm run dev`)
Log in via `/login` (password `Password123!`), then from the browser console or a test, call the actions; or hit:
`GET /api/sync/snapshot` as a guard, `POST /api/sync` with `{ "events": [...] }`.

---

# Phase 3 — Resident web app

Routes
- `/resident` — dashboard (active passes, live gate activity, packages at gate, pass history)
- `/p/<signed-token>` — public visitor pass page (what the WhatsApp link opens)

Components: `src/components/resident/*`, `src/components/PassQr.tsx`, `src/components/ui/*`
Hooks: `useLiveEvents` (SSE → polling fallback), `useNow`

Try it: seed, `npm run dev`, sign in as `amina@example.com` / `Password123!`.

---

# Phase 4 — Guard gatehouse PWA

Routes: `/guard` (console), `/manifest.webmanifest`, `/pwa-icon/<192|512>`
Components: `src/components/guard/*` · Hooks: `useWakeLock`, `useMediaQuery`, `useToasts`
Network seam for Phase 5: `src/lib/guard-api.ts` (`verify`, `logEvent`)

Camera access needs HTTPS (or localhost). On a phone during development use a tunnel (e.g. `cloudflared`/`ngrok`) or deploy.
The QR scanner camera is off by default and switches itself off after every scan (with a scan lock so one code is processed at a time).
Sign in as `peter.guard@gatehouse.test` / `Password123!`; the seed prints sample PINs.

---

# Phase 5 — Offline-first sync engine + ANPR

```
npm run selftest            # token/status/validation/ANPR/photo-search checks
npm run offline-selftest    # IndexedDB cache, offline verify, outbox, conflict handling (fake-indexeddb)
npm run ocr:assets          # copies Tesseract worker/WASM/eng data into public/tesseract (also runs on install)
```

## How offline works
```
online : server action ──────────────────────────────────────────────▶ Postgres
offline: IndexedDB (passes, units, vehicles, key) ◀── /api/sync/snapshot (every ≤3 min + on live events)
         verifyOffline()   same evaluatePass() + verifyPassToken() as the server
         logEvent() → outbox ──(online again)──▶ POST /api/sync (oldest first, idempotent by event id)
                                   └▶ conflicts/rejections → "Needs review" banner for the guard
```
- Reachability is probed via `/api/health` (not just `navigator.onLine`); failed calls flip the app offline instantly.
- A genuine QR that isn't in the cache yet (pass created after the last download) is allowed as AMBER with a warning.
- Local effects (used count, inside count) are applied immediately and re-applied after a cache refresh.
- Signing out wipes the device cache; it asks first if events are still unsynced.
- `public/sw.js` caches the `/guard` pages (open them once online), static assets and OCR files.

## ANPR (`/guard/anpr`)
`src/lib/anpr.ts` (pure: candidates, Kenyan formats including two-row rear plates, OCR-confusable fixes, exact + 1-edit matching, multi-view `searchPlate`) ·
`anpr-tesseract.ts` (self-hosted Tesseract with per-call layout modes: `line`, `block`, `sparse`) ·
`anpr-capture.ts` (wide/square crop guides via `squareGuideRect` for landscape and portrait, contrast stretch, overlapping photo tiles) ·
`anpr-cache.ts` (matches against the device cache).
Swap `TesseractOcr` for any `OcrEngine` (e.g. a cloud ALPR API) without touching the UI.

- **Front vs. Back plate modes:** switch between the wide aiming box (`line`, one row) for front plates and the square aiming box (`block`, two rows) for rear plates. The camera is off by default and turns off after every capture.
- **Photo uploads:** `searchPlate()` scans the whole photo first (`sparse`) and stops early if it finds a Kenyan-format plate; otherwise it reads overlapping tiles (`block`) and ranks repeated readings higher to filter out single OCR slips.
- **Candidate selection:** when multiple candidates are returned, the UI prefers one that exact-matches a cached vehicle or pass and lists the remaining alternatives under "Other readings".

## Known limits
- Package logging (creating a package record) needs a connection; gate events do not.
- Resident-vehicle ANPR entries are logged but not tracked as "on site" (only passes are).
- Offline QR verification puts the HMAC key on guard devices — rotate `PASS_SIGNING_SECRET` if one is lost.
