# VaultDrop — Progress

A secure file-sharing web app with expiring, one-time, password-protected links.
Stack: React + Vite + TypeScript + Tailwind + Framer Motion + GSAP + React Three
Fiber + Recharts + TanStack Query + Zustand + Zod, Express on Vercel, Prisma,
Supabase PostgreSQL + private Storage, secure cookie auth, Vitest, Playwright,
GitHub Actions.

## Status

| Area | Status |
| --- | --- |
| Project scaffold & config | ✅ Done |
| Backend: config, crypto, errors, repo (mock + Prisma), storage, auth, rate limit | ✅ Done |
| API routes (auth, upload, files, links, activity, stats, public download, cron) | ✅ Done |
| Prisma schema | ✅ Done |
| Frontend: design system, 3D hero, animations, all scenes | ✅ Done |
| Tests: unit + API-build-in-plain-Node | ✅ Done (15 passing) |
| Build (SPA + API bundle) | ✅ Done |
| Typecheck | ✅ Clean |
| E2E (desktop + mobile) | ✅ Done — passing in CI (16/16 across desktop + mobile) |
| README, PROGRESS, CI workflow | ✅ Done |
| Push + PR | ✅ PR #1 open (branch `arena/80fa6a7e-vaultdrop` → `main`); CI green |

## What was built

- **Dual-mode backend** (`api/_lib/`): in-memory `MemoryRepo` + `MemoryStorage`
  by default (zero secrets, dev/CI/test green); `PrismaRepo` + Supabase signed
  storage when `SUPABASE_*`/`DATABASE_URL` are present. Mode auto-resolves.
- **Security**: scrypt password hashing, SHA-256 hashes of link tokens & link
  passwords (raw tokens/passwords never stored), ownership checks, expiry checks
  on every request, atomic download limits (mutex/updateMany), lockout after
  wrong passwords (account + per-link), short-lived single-use download grants
  (signed cookie), in-memory rate limiting, no secrets in client bundle.
- **Upload flow**: prepare (type/size validated server-side) → signed URL or
  direct upload with progress (XHR) → complete → link with QR.
- **Frontend**: 3D vault hero (R3F) with flying files, tilt/zoom cards,
  countdown rings, page transitions, ripple buttons, confetti, skeletons,
  toasts, dark mode, mobile drawer that closes on navigation, reduced-motion +
  2D fallback.
- **Prevention checks**: build tools install at `NODE_ENV=production` (deps not
  `prod`-only); `test:api-build` builds the API as Vercel does and loads it in
  plain Node; friendly errors everywhere (no raw JSON parse errors); drawers/
  popups close on navigation; test exit codes not masked; no demo admin
  passwords; loud failure on missing required env vars.

## Verification run in this environment

- `npm run typecheck` → clean
- `npm test` → 15 passed (crypto, config, api-build: health + full upload/download
  flow in plain Node + missing-env failure + friendly malformed-JSON error)
- `npm run build` → SPA (dist/) + API bundle (dist-api/index.cjs)
- Server serves SPA + `/api/*` on one origin (verified with curl)
- E2E: Chromium CDN is not reachable from this sandbox, so `npm run test:e2e`
  runs in GitHub Actions CI — **all 16 tests pass** across the desktop + mobile
  projects. CI posts a PR comment summarizing any future failures (the raw job
  logs are blob-hosted and unreachable from dev sandboxes).

## Notable fixes during e2e hardening

- Upload XHR now sends the session cookie (`withCredentials`) so the authenticated
  direct-upload route accepts the upload.
- `Modal` `closeOnNav` no longer closes the dialog immediately on open.
- Signup/login per-IP rate limits are configurable and raised for the test suite.
- Auth submit sets the `me` query cache directly (no post-login redirect race).
- **Logout**: `<AnimatePresence mode="wait">` keeps `<Protected>` mounted during
  the exit animation, so clearing the session cache made it redirect to `/login`
  and override the logout navigation to `/`. A `loggingOut` flag lets
  `<Protected>` skip that redirect during logout, so the browser lands on the
  home page.

## Vercel deployment fixes

- **API 404s on Vercel**: `vercel.json` had no rewrite for `/api/*`, so Vercel
  returned 404 at the edge for `/api/auth/*` etc. without invoking the Express
  function (`api/index.ts`). Added a rewrite `/api/(.*)` → `/api` so all API
  routes reach the serverless handler; nested routes like `/api/auth/signup`
  now work. `/api/health` is present.
- **Cron security**: `/api/cron/cleanup` now **requires `CRON_SECRET`** (bearer)
  and does **not** trust the `x-vercel-cron` header alone (spoofable). Switched
  cleanup from Vercel Cron (which can't send the secret) to a GitHub Actions
  cron workflow that calls the endpoint with the secret.
- **Prisma on Vercel**: `prisma generate` runs during `npm run build`; the
  generate script now **fails the build on Vercel** if generation fails, so a
  broken client can't reach runtime. `@prisma/client` is lazily required only in
  supabase mode.
- **Tests**: `tests/api-build.test.ts` now also (a) asserts the `vercel.json`
  `/api/*` rewrite exists, (b) loads the bundle's **default export** (the
  serverless handler Vercel invokes) via `http.createServer` and verifies nested
  routes (`/api/health`, `/api/auth/signup`, `/api/auth/me`), and (c) verifies
  cron auth requires `CRON_SECRET`. 21 unit/API tests pass.

## Still to do (after PR)

- User runs the click-by-click Supabase + Vercel setup (see README), enters
  secrets themselves, sends the live URL.
- Add the live URL to the README and produce resume points from verified
  features only.
