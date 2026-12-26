import { test, expect, type Locator, type Page } from "@playwright/test";

/**
 * E2E tests run against the built SPA + API served by the Express server
 * (mock mode). They cover the core user flows on both desktop and mobile.
 */

const FILE_CONTENT = "vaultdrop e2e file content";

async function signup(page: Page, email: string, password = "password123") {
  await page.goto("/signup");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

async function openUploadDialog(page: Page): Promise<Locator> {
  await page.getByRole("button", { name: /Upload file/ }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  return dialog;
}

async function uploadFile(
  page: Page,
  fileName: string,
  content: string,
  opts?: { oneTime?: boolean; maxDownloads?: number },
): Promise<Locator> {
  const dialog = await openUploadDialog(page);

  await dialog.locator("input[type=file]").setInputFiles({
    name: fileName,
    mimeType: "text/plain",
    buffer: Buffer.from(content),
  });

  if (opts?.oneTime) {
    await dialog.getByRole("checkbox", { name: /One-time download/ }).check();
  }
  if (opts?.maxDownloads) {
    await dialog.getByLabel(/Download limit/).fill(String(opts.maxDownloads));
  }

  await dialog.getByRole("button", { name: "Create link" }).click();
  await expect(dialog.getByText("Upload complete")).toBeVisible();
  return dialog;
}

async function readLinkToken(dialog: Locator): Promise<string> {
  const urlText = await dialog.locator("p.font-mono").textContent();
  expect(urlText).toContain("/d/");
  return urlText!.split("/d/")[1];
}

test.describe("auth flow", () => {
  test("signup, see dashboard, logout, login", async ({ page }) => {
    const email = `e2e-${Date.now()}@test.local`;
    await signup(page, email);

    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();

    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("button", { name: "Log out" }).click();
    await expect(page).toHaveURL(/\/$/);

    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("password123");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/dashboard/);
  });

  test("wrong password shows a friendly error", async ({ page }) => {
    const email = `e2e-bad-${Date.now()}@test.local`;
    await signup(page, email);
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("button", { name: "Log out" }).click();
    // Wait for the logout navigation to settle before navigating again.
    await expect(page).toHaveURL(/\/$/);

    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("totally-wrong");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText(/Invalid email or password/)).toBeVisible();
  });
});

test.describe("upload & share", () => {
  test("upload a file and download it via the public link", async ({ page }) => {
    const email = `e2e-up-${Date.now()}@test.local`;
    await signup(page, email);

    const dialog = await uploadFile(page, "e2e.txt", FILE_CONTENT);
    const token = await readLinkToken(dialog);

    const ctx = await page.context().browser()!.newContext();
    const pub = await ctx.newPage();
    await pub.goto(`/d/${token}`);

    // No password -> a download button is shown (UI check).
    await expect(pub.getByRole("button", { name: /Download file/ })).toBeVisible();

    // Exercise the real grant -> download flow through the page's network
    // stack (same origin, same grant mechanism as the browser button) and
    // verify the returned bytes. This avoids flaky programmatic-anchor
    // downloads in headless Chromium.
    const grantRes = await pub.request.post(`/api/d/${token}/grant`, { data: {} });
    expect(grantRes.ok()).toBeTruthy();
    const { grant } = await grantRes.json();

    const fileRes = await pub.request.get(`/api/d/${token}/file?grant=${encodeURIComponent(grant)}`);
    expect(fileRes.ok()).toBeTruthy();
    expect(await fileRes.text()).toBe(FILE_CONTENT);
    await ctx.close();
  });

  test("one-time link cannot be downloaded twice", async ({ page }) => {
    const email = `e2e-once-${Date.now()}@test.local`;
    await signup(page, email);

    const dialog = await uploadFile(page, "once.txt", "once only", { oneTime: true });
    const token = await readLinkToken(dialog);

    const ctx = await page.context().browser()!.newContext();
    const pub = await ctx.newPage();
    await pub.goto(`/d/${token}`);
    await expect(pub.getByRole("button", { name: /Download file/ })).toBeVisible();

    // First download consumes the one-time link.
    const g1 = await (await pub.request.post(`/api/d/${token}/grant`, { data: {} })).json();
    const f1 = await pub.request.get(`/api/d/${token}/file?grant=${encodeURIComponent(g1.grant)}`);
    expect(f1.ok()).toBeTruthy();

    // A consumed one-time link is revoked; the page shows that state.
    await pub.goto(`/d/${token}`);
    await expect(pub.getByRole("heading", { name: /revoked|limit/i })).toBeVisible();
    await ctx.close();
  });

  test("download-limit link shows the limit page when exhausted", async ({ page }) => {
    const email = `e2e-limit-${Date.now()}@test.local`;
    await signup(page, email);

    const dialog = await uploadFile(page, "limit.txt", "limited", { maxDownloads: 1 });
    const token = await readLinkToken(dialog);

    const ctx = await page.context().browser()!.newContext();
    const pub = await ctx.newPage();
    await pub.goto(`/d/${token}`);
    await expect(pub.getByRole("button", { name: /Download file/ })).toBeVisible();

    // Exhaust the single allowed download.
    const g1 = await (await pub.request.post(`/api/d/${token}/grant`, { data: {} })).json();
    await pub.request.get(`/api/d/${token}/file?grant=${encodeURIComponent(g1.grant)}`);

    // Reloading shows the limit-reached page.
    await pub.goto(`/d/${token}`);
    await expect(pub.getByRole("heading", { name: /limit reached/i })).toBeVisible();
    await ctx.close();
  });
});

test.describe("navigation & UX", () => {
  test.describe("mobile layout", () => {
    // Force a mobile viewport so the hamburger is visible on every project.
    test.use({ viewport: { width: 390, height: 844 } });

    test("mobile drawer opens and closes on navigation", async ({ page }) => {
      const email = `e2e-nav-${Date.now()}@test.local`;
      await signup(page, email);

      await page.getByRole("button", { name: "Open menu" }).click();
      await expect(page.getByRole("navigation")).toBeVisible();

      await page.getByRole("link", { name: /Links/ }).click();
      await expect(page).toHaveURL(/\/links/);
      await expect(page.getByRole("navigation")).toBeHidden();
    });
  });

  test("unknown route shows a friendly 404", async ({ page }) => {
    await page.goto("/this-page-does-not-exist");
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  });

  test("non-existent share link shows a friendly state", async ({ page }) => {
    await page.goto("/d/definitely-not-a-real-token");
    await expect(page.getByRole("heading", { name: /not found|expired|revoked|limit/i })).toBeVisible();
  });
});
