/**
 * Builds the API exactly the way Vercel does and loads it the way Vercel does,
 * then exercises it over HTTP. Two loading paths are covered:
 *
 * 1. The built bundle (`dist-api/index.cjs`) spawned as a listening server —
 *    proves the serverless bundle is self-contained and loadable in plain Node.
 * 2. The bundle's **default export** (the serverless handler Vercel invokes)
 *    served via `http.createServer(handler)` — proves the exact function
 *    Vercel calls serves the nested `/api/*` routes, and that the vercel.json
 *    rewrite actually routes `/api/*` to it. This guards against the API
 *    routes silently disappearing (e.g. a missing rewrite or a broken handler).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import http from "node:http";
import { readFileSync, existsSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const require = createRequire(import.meta.url);
const BUNDLE = "dist-api/index.cjs";
// require() resolves relative to this test file; the bundle lives at the repo
// root, so resolve it against the working directory (the repo root in CI/test).
const BUNDLE_ABS = resolve(process.cwd(), BUNDLE);
const VERCEL_JSON = "vercel.json";
const SESSION_SECRET = "a-very-long-and-random-session-secret-value-for-testing";

// ---- shared listening-server setup (built bundle, plain Node) ----
const PORT = 4123;
const BASE = `http://127.0.0.1:${PORT}`;
let server: ReturnType<typeof spawn> | null = null;

beforeAll(async () => {
  // Clean + build the API the way the Vercel build does.
  if (existsSync("dist-api")) rmSync("dist-api", { recursive: true, force: true });
  execFileSync("node", ["scripts/build-api.mjs"], { cwd: process.cwd(), stdio: "pipe" });
  expect(existsSync(BUNDLE)).toBe(true);

  // Load the bundle in plain Node and start listening.
  server = spawn(process.execPath, [BUNDLE], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NODE_ENV: "development",
      VAULTDROP_ENV: "mock",
      VAULTDROP_BASE_URL: BASE,
      SESSION_SECRET,
      PORT: String(PORT),
    },
    stdio: "pipe",
  });

  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return;
    } catch {
      /* not up yet */
    }
    await sleep(150);
  }
  throw new Error("API server did not become ready in time");
});

afterAll(() => {
  if (server) {
    server.kill("SIGTERM");
    server = null;
  }
});

describe("built API (plain Node)", () => {
  it("exposes a health endpoint", async () => {
    const res = await fetch(`${BASE}/api/health`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.mode).toBe("mock");
  });

  it("runs the full signup -> login -> me -> upload -> download flow", async () => {
    // signup
    const signupRes = await fetch(`${BASE}/api/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "build@test.local", password: "password123", displayName: "Build" }),
    });
    expect(signupRes.status).toBe(201);
    const cookie = signupRes.headers.get("set-cookie")?.split(";")[0] ?? "";
    expect(cookie).toContain("vaultdrop_session=");

    // me
    const meRes = await fetch(`${BASE}/api/auth/me`, { headers: { cookie } });
    expect(meRes.status).toBe(200);
    const me = await meRes.json();
    expect(me.user.email).toBe("build@test.local");

    // prepare upload
    const payload = "hello vaultdrop";
    const prep = await fetch(`${BASE}/api/files/prepare`, {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({
        fileName: "note.txt",
        fileType: "text/plain",
        sizeBytes: Buffer.byteLength(payload),
        options: { expiry: "1d" },
      }),
    });
    expect(prep.status).toBe(201);
    const prepBody = await prep.json();
    expect(prepBody.token).toBeTruthy();

    // direct upload bytes
    const upRes = await fetch(`${BASE}/api/files/direct?ticket=${encodeURIComponent(prepBody.ticketId)}`, {
      method: "POST",
      headers: { "Content-Type": "text/plain", cookie },
      body: payload,
    });
    expect(upRes.status).toBe(200);

    // complete
    const compRes = await fetch(`${BASE}/api/files/complete`, {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({ ticket: prepBody.ticketId }),
    });
    expect(compRes.status).toBe(201);
    const { link } = await compRes.json();
    expect(link.url).toContain("/d/");

    // public info
    const token = link.url.split("/d/")[1];
    const infoRes = await fetch(`${BASE}/api/d/${token}/info`);
    expect(infoRes.status).toBe(200);
    const info = await infoRes.json();
    expect(info.status).toBe("ok");
    expect(info.fileName).toBe("note.txt");

    // grant + download
    const grantRes = await fetch(`${BASE}/api/d/${token}/grant`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(grantRes.status).toBe(200);
    const { grant } = await grantRes.json();

    const dlRes = await fetch(`${BASE}/api/d/${token}/file?grant=${encodeURIComponent(grant)}`);
    expect(dlRes.status).toBe(200);
    expect(await dlRes.text()).toBe(payload);

    // one-time link is now consumed
    const dl2 = await fetch(`${BASE}/api/d/${token}/file?grant=${encodeURIComponent(grant)}`);
    expect(dl2.status).toBeGreaterThanOrEqual(400);
  });

  it("fails clearly when supabase mode is requested without DATABASE_URL", () => {
    let threw = false;
    let message = "";
    try {
      execFileSync(process.execPath, [BUNDLE], {
        cwd: process.cwd(),
        env: {
          NODE_ENV: "development",
          VAULTDROP_ENV: "supabase",
          SUPABASE_URL: "https://example.supabase.co",
          SUPABASE_SERVICE_ROLE_KEY: "some-key",
          DATABASE_URL: "",
          SESSION_SECRET,
        },
        stdio: "pipe",
      });
    } catch (e) {
      threw = true;
      message = ((e as { stderr?: Buffer }).stderr ?? Buffer.from("")).toString();
    }
    expect(threw).toBe(true);
    expect(message).toMatch(/DATABASE_URL/);
    expect(message).toMatch(/missing/i);
  });

  it("returns friendly errors for malformed JSON", async () => {
    const res = await fetch(`${BASE}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{ not valid json",
    });
    expect(res.status).toBeGreaterThanOrEqual(400);
    const body = await res.json();
    expect(body.error.message).toBeTruthy();
  });

  it("cron cleanup rejects requests without a valid CRON_SECRET", async () => {
    // No authorization at all -> 401.
    const noAuth = await fetch(`${BASE}/api/cron/cleanup`, { method: "POST" });
    expect(noAuth.status).toBe(401);

    // x-vercel-cron header alone is NOT sufficient (it is spoofable).
    const cronOnly = await fetch(`${BASE}/api/cron/cleanup`, {
      method: "POST",
      headers: { "x-vercel-cron": "1" },
    });
    expect(cronOnly.status).toBe(401);

    // A wrong bearer secret is rejected.
    const wrong = await fetch(`${BASE}/api/cron/cleanup`, {
      method: "POST",
      headers: { Authorization: "Bearer not-the-secret" },
    });
    expect(wrong.status).toBe(401);
  });
});

describe("Vercel routing config", () => {
  it("routes all /api/* requests to the API function via a rewrite", () => {
    const cfg = JSON.parse(readFileSync(VERCEL_JSON, "utf8"));
    const rewrites = cfg.rewrites ?? [];

    // There must be a rewrite that matches /api/* and points to the API
    // function (api/index.ts is served at /api). Without this, Vercel returns
    // 404 for nested routes like /api/auth/signup without invoking the API.
    const apiRewrite = rewrites.find((r: { source: string; destination: string }) =>
      /^\/api\/.*/.test(r.source),
    );
    expect(apiRewrite).toBeDefined();
    expect(apiRewrite.destination).toMatch(/^\/api(\/index)?$/);

    // The SPA catch-all must still exist (and must not swallow /api/*).
    const spaRewrite = rewrites.find((r: { source: string }) => r.source.includes("((?!api/).*)"));
    expect(spaRewrite).toBeDefined();
    expect(spaRewrite.destination).toBe("/index.html");

    // The SPA rewrite source must not match /api/* paths.
    expect(spaRewrite.source).not.toMatch(/^\/api/);
  });
});

describe("Vercel serverless handler (default export)", () => {
  // Vercel invokes the default export of api/index.ts as (req, res). Serve it
  // through http.createServer — the exact invocation shape Vercel uses — and
  // verify the nested routes are reachable through that handler.
  const HPORT = 4124;
  const HBASE = `http://127.0.0.1:${HPORT}`;
  let hServer: http.Server | null = null;

  beforeAll(async () => {
    const mod = require(BUNDLE_ABS) as { default?: (req: unknown, res: unknown) => void };
    const handler = mod.default ?? (mod as unknown as (req: unknown, res: unknown) => void);
    expect(typeof handler).toBe("function");
    hServer = http.createServer(handler as http.RequestListener);
    await new Promise<void>((resolve) => hServer!.listen(HPORT, "127.0.0.1", resolve));
  });

  afterAll(() => {
    if (hServer) {
      hServer.close();
      hServer = null;
    }
  });

  it("the default-export handler serves /api/health", async () => {
    const res = await fetch(`${HBASE}/api/health`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
  });

  it("the default-export handler serves nested routes /api/auth/signup and /api/auth/me", async () => {
    // Nested route: signup through the serverless handler (no listening server).
    const signupRes = await fetch(`${HBASE}/api/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "handler@test.local", password: "password123", displayName: "Handler" }),
    });
    expect(signupRes.status).toBe(201);
    const cookie = signupRes.headers.get("set-cookie")?.split(";")[0] ?? "";
    expect(cookie).toContain("vaultdrop_session=");

    // Nested route: me with the session cookie.
    const meRes = await fetch(`${HBASE}/api/auth/me`, { headers: { cookie } });
    expect(meRes.status).toBe(200);
    const me = await meRes.json();
    expect(me.user.email).toBe("handler@test.local");
  });

  it("the default-export handler rejects /api/cron/cleanup without CRON_SECRET", async () => {
    const res = await fetch(`${HBASE}/api/cron/cleanup`, {
      method: "POST",
      headers: { "x-vercel-cron": "1" },
    });
    expect(res.status).toBe(401);
  });
});

describe("cron cleanup with CRON_SECRET", () => {
  // A server configured with CRON_SECRET must accept the bearer and reject
  // everything else — proving the secret is required, not the x-vercel-cron
  // header.
  const CPORT = 4125;
  const CBASE = `http://127.0.0.1:${CPORT}`;
  const CRON_SECRET = "test-cron-secret-value-1234567890";
  let cServer: ReturnType<typeof spawn> | null = null;

  beforeAll(async () => {
    cServer = spawn(process.execPath, [BUNDLE], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        NODE_ENV: "development",
        VAULTDROP_ENV: "mock",
        VAULTDROP_BASE_URL: CBASE,
        SESSION_SECRET,
        CRON_SECRET,
        PORT: String(CPORT),
      },
      stdio: "pipe",
    });
    for (let i = 0; i < 40; i++) {
      try {
        const res = await fetch(`${CBASE}/api/health`);
        if (res.ok) return;
      } catch {
        /* not up yet */
      }
      await sleep(150);
    }
    throw new Error("cron test API server did not become ready in time");
  });

  afterAll(() => {
    if (cServer) {
      cServer.kill("SIGTERM");
      cServer = null;
    }
  });

  it("accepts the bearer secret and rejects x-vercel-cron alone / wrong secrets", async () => {
    // x-vercel-cron alone is still rejected even with CRON_SECRET configured.
    const cronOnly = await fetch(`${CBASE}/api/cron/cleanup`, {
      method: "POST",
      headers: { "x-vercel-cron": "1" },
    });
    expect(cronOnly.status).toBe(401);

    // Wrong secret rejected.
    const wrong = await fetch(`${CBASE}/api/cron/cleanup`, {
      method: "POST",
      headers: { Authorization: "Bearer wrong-secret" },
    });
    expect(wrong.status).toBe(401);

    // Correct secret accepted.
    const ok = await fetch(`${CBASE}/api/cron/cleanup`, {
      method: "POST",
      headers: { Authorization: `Bearer ${CRON_SECRET}` },
    });
    expect(ok.status).toBe(200);
    const body = await ok.json();
    expect(body.ok).toBe(true);
  });
});
