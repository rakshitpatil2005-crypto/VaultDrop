import { defineConfig, devices } from "@playwright/test";

// E2E runs fully in-memory ("mock") mode: no Supabase/Vercel credentials needed.
// The server serves the built SPA from dist/ and the /api routes on one origin,
// so cookies, uploads and downloads all work without external services.
const PORT = 3000;
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  timeout: 45000,
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
    actionTimeout: 20000,
    acceptDownloads: true,
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"] },
    },
  ],
  webServer: {
    command: "npm run build && node dist-api/index.cjs",
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 180000,
    stdout: "pipe",
    stderr: "pipe",
    // Deterministic, secret-free test environment. Pinning these here means the
    // server always starts in mock mode with a valid session secret regardless
    // of any NODE_ENV=production set by the ambient CI environment (which would
    // otherwise reject the default SESSION_SECRET and crash at startup).
    env: {
      NODE_ENV: "test",
      VAULTDROP_ENV: "mock",
      PORT: String(PORT),
      VAULTDROP_BASE_URL: BASE_URL,
      SESSION_SECRET: "e2e-test-session-secret-not-for-production-use",
      // The e2e suite signs up many accounts from one IP; raise the per-IP
      // rate limits so tests don't trip the production protection.
      VAULTDROP_SIGNUP_RATE_MAX: "1000",
      VAULTDROP_LOGIN_RATE_MAX: "1000",
    },
  },
});
