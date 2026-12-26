/**
 * Builds the API exactly the way Vercel does (`node scripts/build-api.mjs` ->
 * dist-api/index.cjs), loads that artifact in plain Node (no tsx, no bundler at
 * runtime), and exercises it over HTTP. This proves the serverless bundle is
 * self-contained and loadable without the dev toolchain.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const BUNDLE = "dist-api/index.cjs";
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
      SESSION_SECRET: "a-very-long-and-random-session-secret-value-for-testing",
      PORT: String(PORT),
    },
    stdio: "pipe",
  });

  // Wait for the server to accept connections.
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
          SESSION_SECRET: "a-very-long-and-random-session-secret-value-for-testing",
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
    // The body is invalid JSON -> friendly validation/parse error, not a crash.
    expect(res.status).toBeGreaterThanOrEqual(400);
    const body = await res.json();
    expect(body.error.message).toBeTruthy();
  });
});
