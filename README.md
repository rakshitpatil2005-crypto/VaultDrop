# 🔐 VaultDrop

**Secure file sharing with expiring, one-time, password-protected links.**

Drop a file, get a link that expires, can be password-protected, limited to a
number of downloads, or consumed in a single use — then track everything from a
polished, animated dashboard. Built on **Vercel** (serverless API + SPA) and
**Supabase** (PostgreSQL + private Storage), replacing the original AWS design.

> Open registration. No credit card. Files go straight to private Supabase
> Storage via short-lived signed URLs. Only **hashes** of link tokens and
> passwords are ever stored.

---

## Table of contents

- [Features](#features)
- [Architecture](#architecture)
- [Database](#database)
- [Security](#security)
- [API reference](#api-reference)
- [Getting started (local)](#getting-started-local)
- [Deploying to Vercel + Supabase (click-by-click, Windows)](#deploying-to-vercel--supabase-click-by-click-windows)
- [Environment variables](#environment-variables)
- [Testing](#testing)
- [Limitations & roadmap](#limitations--roadmap)

---

## Features

**Sharing & access**
- Signup / login / logout with open registration and secure signed-cookie sessions.
- Drag-and-drop uploads with live progress, uploading **direct to storage** via
  signed URLs. **25 MB** limit and allowed-file-type checks enforced server-side.
- Expiry of **1 hour / 1 day / 7 days / custom**.
- **One-time** downloads, **download limits**, link **password**, **revoke**,
  **extend**, **copy link**, and **QR code** generation.
- Public download page with dedicated states: **expired**, **revoked**,
  **wrong password**, and **limit reached**.

**Owner dashboard**
- File **preview** metadata, **search**, **filters** (by type), **sorting**, and
  **pagination** for files and links.
- **Storage usage** meter, **charts** (14-day uploads/downloads area chart,
  file-type pie), and a full **activity log**.
- Revoke, extend, and delete actions.

**Automation**
- Daily **secure cleanup** of expired files and links (GitHub Actions cron, gated by `CRON_SECRET`).

**Motion & UX**
- **3D vault hero** (React Three Fiber) with files flying in.
- Cards **zoom and tilt** on hover / tap, **countdown rings**, **page
  transitions**, **ripple buttons**, **confetti**, **skeletons**, **toasts**.
- **Dark mode**, mobile layout, **reduced-motion** support, and a **2D fallback**
  when 3D/motion is unavailable.

---

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser (SPA — React/Vite/Tailwind)"]
    UI["UI & Motion<br/>Framer Motion · GSAP · R3F · Recharts"]
    APIClient["API client<br/>(relative URLs, cookies)"]
  end

  subgraph Vercel["Vercel"]
    SPA["Static SPA<br/>dist/"]
    API["Serverless API<br/>/api/* (Express, bundled CJS)"]
    Cron["Cron: /api/cron/cleanup<br/>daily 03:00"]
  end

  subgraph Supabase["Supabase"]
    DB[("PostgreSQL<br/>Prisma")]
    Storage["Private Storage bucket<br/>signed URLs only"]
  end

  UI --> APIClient
  APIClient -->|"fetch /api/*"| API
  SPA -. served by Vercel .-> UI
  Cron --> API
  API -->|"Prisma (supabase mode)"| DB
  API -->|"signed upload/download URLs"| Storage
  API -. mock mode: in-memory repo + storage .-> API
```

**Two run modes** (resolved automatically, no code changes):

| Mode | Trigger | Repository | Storage |
| --- | --- | --- | --- |
| **mock** | default (no Supabase vars) | in-memory | in-memory |
| **supabase** | `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` + `DATABASE_URL` present | Prisma → PostgreSQL | Supabase Storage (signed URLs) |

Mock mode lets the whole app, tests, and CI run with **zero secrets**. A real
deployment just sets the Supabase variables and it switches to PostgreSQL +
private Storage.

**Upload flow:** `POST /api/files/prepare` (server validates type/size, mints a
signed upload URL with the service-role key) → browser PUTs the bytes straight
to Supabase Storage (no keys in the browser) → `POST /api/files/complete`
records the file + link. Downloads mint a **short-lived, single-use signed
grant** and redirect to a signed storage URL.

---

## Database

```mermaid
erDiagram
  User ||--o{ File : owns
  User ||--o{ ShareLink : owns
  User ||--o{ Activity : owns
  File ||--o{ ShareLink : has

  User {
    string id PK
    string email UK
    string passwordHash "scrypt"
    string displayName
    datetime createdAt
    bigint storageUsedBytes
    int wrongPasswordCount
    datetime lockedUntil
  }
  File {
    string id PK
    string ownerId FK
    string fileName
    bigint sizeBytes
    string mimeType
    string storageKey UK
    datetime createdAt
    datetime deletedAt
  }
  ShareLink {
    string id PK
    string ownerId FK
    string fileId FK
    string tokenHash "SHA-256, raw token NOT stored"
    string passwordHash "SHA-256, raw password NOT stored"
    datetime expiresAt
    int maxDownloads
    int downloadCount
    boolean oneTime
    boolean revoked
    datetime createdAt
    string fileName
    bigint fileSize
    string fileType
    string storageKey
  }
  Activity {
    string id PK
    string ownerId FK
    string type
    string detail
    datetime at
    json meta
  }
```

The Prisma schema lives at [`prisma/schema.prisma`](prisma/schema.prisma). Apply
it with `npx prisma db push` (or a migration) against your Supabase database.

---

## Security

- **Only hashes are stored.** Account passwords use **scrypt** with a random
  salt. Link tokens and link passwords are stored as **SHA-256** hashes — the
  raw token/password never touches the database. The raw token is returned to
  the owner **once** at creation and kept in the browser session only.
- **Ownership checks everywhere.** Every owner-scoped route verifies the session
  user owns the resource.
- **Expiry on every request.** Expired links are rejected before any download.
- **Atomic download limits.** Concurrent downloads can't exceed the limit —
  enforced atomically (in-memory mutex in mock mode, `updateMany` in Prisma).
  One-time links are revoked after a single download.
- **Lockout after wrong passwords.** Accounts lock for a configurable window
  after repeated wrong passwords; individual link tokens get per-token lockout
  against brute force.
- **Short-lived, single-use download grants.** A signed, 2-minute, single-use
  grant cookie authorizes exactly one download.
- **Signed storage URLs.** Files live in a **private** Supabase bucket; the
  browser only ever receives short-lived signed URLs (upload + download).
- **Rate limits.** In-memory fixed-window limits on signup/login.
- **No secrets in the client.** `SESSION_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`,
  and `DATABASE_URL` are server-only. The client uses relative URLs and the
  session cookie only.
- **Loud, safe failures.** Missing required env vars fail at startup with a
  clear message; clients receive friendly structured errors (never raw stack
  traces or JSON parse errors). No demo/admin passwords.

---

## API reference

All endpoints are under `/api`. Errors return
`{ "error": { "code", "message", "details?" } }`.

### Auth
| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/api/auth/signup` | Register (`email`, `password`, `displayName?`). Open. |
| `POST` | `/api/auth/login` | Login (`email`, `password`). Sets session cookie. |
| `POST` | `/api/auth/logout` | Clear session cookie. |
| `GET` | `/api/auth/me` | Current user (or `null`). |

### Files & upload
| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/api/files/prepare` | Validate type/size, return upload ticket + signed URL + token. |
| `POST` | `/api/files/direct?ticket=` | Direct (mock/dev) byte upload with progress. |
| `POST` | `/api/files/complete` | Record file + link, return link view + QR. |
| `GET` | `/api/files` | List files (`search`, `type`, `page`, `pageSize`, `sort`). |
| `POST` | `/api/files/:id/delete` | Revoke links, soft-delete file, free storage. |

### Links
| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/links` | List links (same list opts). |
| `GET` | `/api/links/:id` | Link detail. |
| `GET` | `/api/links/:id/qr?token=` | PNG QR code for the link. |
| `POST` | `/api/links/:id/revoke` | Revoke a link. |
| `POST` | `/api/links/:id/extend` | Extend expiry (`expiresAt`). |

### Activity & stats
| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/activity` | Activity log (list opts). |
| `GET` | `/api/stats` | Storage, counts, 14-day chart data, by-type breakdown. |

### Public download
| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/d/:token/info` | Link status + metadata (no auth). |
| `POST` | `/api/d/:token/grant` | Exchange password (if any) for a download grant. |
| `GET` | `/api/d/:token/file?grant=` | Download the file (single-use grant). |

### Cron
| Method | Path | Description |
| --- | --- | --- |
| `ALL` | `/api/cron/cleanup` | Revoke expired links, reclaim orphaned files. Auth: **`CRON_SECRET` bearer required** (the `x-vercel-cron` header alone is not trusted). |

---

## Getting started (local)

**Requirements:** Node.js 20+ and npm.

```bash
npm install
cp .env.example .env      # optional — mock mode works with no variables
npm run dev               # API (tsx watch) + Vite dev server
```

The app runs in **mock mode** by default (in-memory repo + storage), so you can
sign up, upload, and download without any Supabase account. The Vite dev server
proxies `/api` to the local Express server.

Other scripts:

```bash
npm run typecheck         # tsc --noEmit
npm test                  # vitest: unit + API-build-in-plain-Node
npm run test:api-build    # just the "build API as Vercel does + load in Node" test
npm run build             # prisma generate (best-effort) + vite build + API bundle
npm start                 # run the built SPA + API from dist/ + dist-api/
npm run test:e2e          # Playwright (desktop + mobile) — needs browsers installed
```

---

## Deploying to Vercel + Supabase (click-by-click, Windows)

You (the user) will perform these steps and enter the secrets yourself. **Never
share secrets in chat.**

### Part A — Supabase (database + storage)

1. **Create a project**
   - Go to **<https://supabase.com>** and sign in / sign up.
   - Click **New project**.
   - **Project name:** `VaultDrop`.
   - **Database password:** make one up and store it safely (you'll need it for `DATABASE_URL`).
   - Region: pick one close to you.
   - Click **Create new project**. Wait a minute or two for it to provision.

2. **Grab the connection string**
   - In your project, open **Project Settings → Database**.
   - Under **Connection string**, find the **Postgres** URI.
   - Copy it — this is your `DATABASE_URL`. It looks like
     `postgresql://postgres:[PASSWORD]@db.[project-ref].supabase.co:5432/postgres`.

3. **Create the schema**
   - In your project, open the **SQL Editor** (left sidebar → **SQL Editor** →
     **New query**).
   - Paste and run:
     ```sql
     -- (VaultDrop runs `npx prisma db push` on deploy to create tables;
     --  you can also run it locally after setting DATABASE_URL.)
     ```
   - **Recommended:** run the schema from your machine instead. After setting
     `DATABASE_URL` locally (step 6), run:
     ```bash
     npx prisma db push
     ```
     This creates the `User`, `File`, `ShareLink`, and `Activity` tables.

4. **Create a private storage bucket**
   - Left sidebar → **Storage** → **Create new bucket**.
   - **Bucket name:** `vaultdrop`
   - **Public:** leave **off** (private).
   - Click **Create**.

5. **Get the keys**
   - **Project Settings → API**:
     - **Project URL** → `SUPABASE_URL`
     - **anon public key** → `SUPABASE_ANON_KEY`
     - **service_role key** → `SUPABASE_SERVICE_ROLE_KEY` (**server-only, never expose**)

### Part B — Vercel (hosting + serverless API + cron)

1. **Connect the repo**
   - Go to **<https://vercel.com>** and sign in.
   - **Add New Project** → import the GitHub repository `rakshitpatil2005-crypto/VaultDrop`.
   - Vercel auto-detects the framework. **Root directory:** repo root.
   - Click **Continue** → **Deploy**. The first deploy builds the SPA + API.

2. **Configure environment variables**
   - In the Vercel project: **Settings → Environment Variables** (or the
     **Deployments → Environment Variables** panel).
   - Add **every** variable from the table below. Use the values from Supabase.
   - Redeploy after adding them.

3. **Set up cleanup cron (GitHub Actions, not Vercel Cron)**
   - The cleanup endpoint **requires `CRON_SECRET`** and does **not** trust
     Vercel's `x-vercel-cron` header on its own (it is spoofable). Vercel's
     built-in cron only sends that header, so it cannot authenticate the
     cleanup. Use the included **GitHub Actions workflow**
     (`.github/workflows/cron-cleanup.yml`) instead:
   - In **Project Settings → Environment Variables**, set `CRON_SECRET` (required
     for cleanup) and `VAULTDROP_BASE_URL` (your Vercel URL) as a **Repository
     Variable** (`vars.VAULTDROP_BASE_URL`) so the workflow can call the endpoint.
   - Add `CRON_SECRET` as a **Repository Secret** (`secrets.CRON_SECRET`) with the
     same value. The workflow runs daily at 03:00 UTC and POSTs
     `/api/cron/cleanup` with `Authorization: Bearer $CRON_SECRET`.
   - You can also run it manually from the **Actions** tab → **Cron cleanup** →
     **Run workflow**.
   - Vercel's own cron jobs are intentionally **not** configured.

4. **Deploy**
   - Click **Deploy** (or push to the branch). The build runs
     `npm run build` and produces the SPA + the bundled API function.

### Environment variables (set on Vercel)

| Variable | Required | Where it comes from | Description |
| --- | --- | --- | --- |
| `SESSION_SECRET` | **Yes** | generate: `openssl rand -base64 32` | Signs session cookies. Generate a strong random string. |
| `VAULTDROP_BASE_URL` | **Yes** (prod) | your Vercel URL | Public base URL, no trailing slash. Used in links. |
| `SUPABASE_URL` | for Supabase mode | Supabase API | Project URL. |
| `SUPABASE_SERVICE_ROLE_KEY` | for Supabase mode | Supabase API | **Server-only.** Bypasses RLS. Never in client. |
| `SUPABASE_ANON_KEY` | optional | Supabase API | Public anon key. |
| `SUPABASE_STORAGE_BUCKET` | for Supabase mode | your bucket name | Default `vaultdrop`. |
| `DATABASE_URL` | for Supabase mode | Supabase Database | Postgres connection string. |
| `CRON_SECRET` | **Yes** (for cleanup) | generate: `openssl rand -base64 24` | **Required** by `/api/cron/cleanup`. The `x-vercel-cron` header alone is not accepted. |
| `VAULTDROP_ENV` | optional | — | `auto` (default) / `mock` / `supabase`. |
| `VAULTDROP_MAX_FILE_BYTES` | optional | — | Max upload bytes. Default `26214400` (25 MB). |
| `VAULTDROP_ALLOWED_TYPES` | optional | — | Comma-separated MIME allow-list. Empty = sensible default. |
| `VAULTDROP_MAX_WRONG_PASSWORD` | optional | — | Wrong-password attempts before lockout. Default `5`. |
| `VAULTDROP_LOCK_MINUTES` | optional | — | Lockout duration in minutes. Default `15`. |

> **Tip (Windows PowerShell):** generate secrets with
> `openssl rand -base64 32` (if OpenSSL is installed) or use
> `[System.Guid]::NewGuid().ToString("N")` + `"-" + [System.Guid]::NewGuid().ToString("N")`.

Once deployed, share your Vercel URL. After you send it, it will be added to
this README along with resume points derived from verified features.

---

## Testing

- **Unit + API build** (`npm test`, Vitest): crypto (scrypt/SHA-256/cookies),
  config validation, and the **API-build test** that runs
  `node scripts/build-api.mjs` (exactly as Vercel does) and loads
  `dist-api/index.cjs` in **plain Node**, then exercises the full
  signup → upload → download flow over HTTP, the missing-env failure, and a
  friendly malformed-JSON error.
- **Browser tests** (`npm run test:e2e`, Playwright): desktop (Chrome) + mobile
  (Pixel 7) projects covering auth, upload + download, one-time link
  enforcement, drawer/navigation behavior, 404, and the expired/not-found link
  pages. The webServer builds and serves the SPA + API on one origin. **All 16
  tests pass in CI.**
- **CI** (`.github/workflows/ci.yml`): a `quality` job (typecheck, unit/build
  tests, production build) and an `e2e` job that installs Playwright browsers
  and runs the browser tests. Exit codes are never masked. On e2e failure, CI
  posts a PR comment summarizing each failed test (the raw job logs are
  blob-hosted and not always reachable from dev sandboxes).

---

## Limitations & roadmap

- **Email**: outbound mail is a stub. Signup is open (no email verification);
  link notifications are shared out-of-band. Wire a provider in `api/_lib/mailer.ts`.
- **Rate limits** are in-memory per instance. For strict global limits across
  Vercel's distributed functions, back them with Redis/Upstash.
- **3D** requires WebGL; a 2D fallback renders when WebGL/reduced-motion is
  unavailable.
- **Preview** shows file metadata; inline previews of arbitrary binaries are
  limited by the private-storage signed-URL model (images/text/video preview is
  a roadmap item).
- **`prisma generate`** runs during build. In environments where the Prisma
  engine host is unreachable it warns and continues (mock/dev/CI don't need the
  generated client); on Vercel it runs normally.
- Custom expiry is capped at **30 days**; download limits at **1000**.
