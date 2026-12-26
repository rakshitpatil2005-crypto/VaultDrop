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
    actionTimeout: 15000,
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
  },
});
