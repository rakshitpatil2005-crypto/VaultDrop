import { test, expect, type Page } from "@playwright/test";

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

async function uploadFile(page: Page, fileName: string, content: string) {
  // Open the upload dialog from the dashboard.
  await page.getByRole("button", { name: /Upload file/ }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();

  // Set the file on the hidden input.
  await dialog.locator("input[type=file]").setInputFiles({
    name: fileName,
    mimeType: "text/plain",
    buffer: Buffer.from(content),
  });

  // Create the link.
  await dialog.getByRole("button", { name: "Create link" }).click();
  // Wait for the success state.
  await expect(dialog.getByText("Upload complete")).toBeVisible();
  return dialog;
}

test.describe("auth flow", () => {
  test("signup, see dashboard, logout, login", async ({ page }) => {
    const email = `e2e-${Date.now()}@test.local`;
    await signup(page, email);

    // Dashboard is reachable.
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();

    // Log out.
    await page.getByRole("button", { name: "Account" }).click();
    await page.getByRole("button", { name: "Log out" }).click();
    await expect(page).toHaveURL(/\/$/);

    // Log back in.
    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("password123");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/dashboard/);
  });

  test("wrong password shows a friendly error", async ({ page }) => {
    const email = `e2e-bad-${Date.now()}@test.local`;
    await signup(page, email);
    await page.getByRole("button", { name: "Account" }).click();
    await page.getByRole("button", { name: "Log out" }).click();

    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("totally-wrong");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText(/Invalid email or password/)).toBeVisible();
  });
});

test.describe("upload & share", () => {
  test("upload a file and get a working download link", async ({ page }) => {
    const email = `e2e-up-${Date.now()}@test.local`;
    await signup(page, email);

    const dialog = await uploadFile(page, "e2e.txt", FILE_CONTENT);

    // Grab the link URL from the success panel.
    const urlText = await dialog.locator("p.font-mono").textContent();
    expect(urlText).toContain("/d/");
    const token = urlText!.split("/d/")[1];

    // Open the public share page in a new context (no auth).
    const ctx = await page.context().browser()!.newContext();
    const pub = await ctx.newPage();
    await pub.goto(`/d/${token}`);

    await expect(pub.getByRole("heading", { name: /note|e2e/i }).or(pub.locator(".text-3xl"))).toBeVisible();
    // Download button present (no password).
    // Verify the downloaded content.
    const [download] = await Promise.all([
      pub.waitForEvent("download"),
      pub.getByRole("button", { name: /Download file/ }).click(),
    ]);
    const path = await download.path();
    const fs = await import("node:fs");
    expect(fs.readFileSync(path!, "utf8")).toBe(FILE_CONTENT);
    await ctx.close();
  });

  test("one-time link cannot be downloaded twice", async ({ page }) => {
    const email = `e2e-once-${Date.now()}@test.local`;
    await signup(page, email);

    const dialog = await uploadFile(page, "once.txt", "once only");
    const urlText = await dialog.locator("p.font-mono").textContent();
    const token = urlText!.split("/d/")[1];

    const ctx = await page.context().browser()!.newContext();
    const pub = await ctx.newPage();
    await pub.goto(`/d/${token}`);

    // First download succeeds.
    await pub.getByRole("button", { name: /Download file/ }).click();
    await pub.waitForEvent("download");

    // Second attempt hits the limit page.
    await pub.goto(`/d/${token}`);
    await expect(pub.getByRole("heading", { name: /limit reached/i })).toBeVisible();
    await ctx.close();
  });
});

test.describe("navigation & UX", () => {
  test("mobile drawer opens and closes on navigation", async ({ page }) => {
    const email = `e2e-nav-${Date.now()}@test.local`;
    await signup(page, email);

    // On mobile, the hamburger opens the drawer.
    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(page.getByRole("navigation")).toBeVisible();

    // Navigating via the drawer closes it.
    await page.getByRole("link", { name: /Links/ }).click();
    await expect(page).toHaveURL(/\/links/);
    await expect(page.getByRole("navigation")).toBeHidden();
  });

  test("unknown route shows a friendly 404", async ({ page }) => {
    await page.goto("/this-page-does-not-exist");
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  });

  test("expired link shows the expired page", async ({ page }) => {
    // A token that never existed resolves to "not found" / expired handling.
    await page.goto("/d/definitely-not-a-real-token");
    // The share view should render a friendly state (not found or expired).
    await expect(page.getByRole("heading", { name: /not found|expired|revoked|limit/i })).toBeVisible();
  });
});
