import { test, expect } from "@playwright/test";
import { resetOnboarding, clearProvider } from "../support/application.js";

test.describe("E2E-001 — First-time onboarding @smoke", () => {
  test("complete onboarding without AI and without resume via UI", async ({ page, request }) => {
    await resetOnboarding(request);
    await clearProvider(request);
    await page.goto("/");

    // Setup phase appears
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible({ timeout: 10000 });
    await expect(dialog.getByText("Welcome to Jobaton")).toBeVisible();

    // Skip AI setup
    await dialog.getByRole("button", { name: "Continue without AI" }).click();

    // Upload phase appears
    await expect(dialog.getByText("Upload resume")).toBeVisible({ timeout: 3000 });

    // Skip resume upload
    await dialog.getByRole("button", { name: "Skip for now" }).click();

    // Dialog dismissed, dashboard reached
    await expect(dialog).not.toBeVisible({ timeout: 5000 });
    await expect(page.locator("nav")).toBeVisible({ timeout: 5000 });

    // Take screenshot of dashboard without credentials
    await page.screenshot({ path: "test-results/onboarding-dashboard-no-ai.png" });
  });

  test("onboarding persists after page refresh", async ({ page, request }) => {
    await resetOnboarding(request);
    await clearProvider(request);
    await page.goto("/");

    // Complete onboarding through UI
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible({ timeout: 10000 });
    await dialog.getByRole("button", { name: "Continue without AI" }).click();
    await dialog.getByRole("button", { name: "Skip for now" }).click();
    await expect(dialog).not.toBeVisible({ timeout: 5000 });

    // Refresh and verify onboarding does NOT reappear
    await page.reload();
    await expect(page.locator("nav")).toBeVisible({ timeout: 5000 });
    await expect(page.getByRole("dialog")).not.toBeVisible({ timeout: 3000 });
  });

  test("onboarding skip messaging explains AI requirement", async ({ page, request }) => {
    await resetOnboarding(request);
    await clearProvider(request);
    await page.goto("/");

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible({ timeout: 10000 });

    // Verify setup phase has AI messaging
    await expect(dialog.getByText("To unlock AI-powered tools")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Configure AI Provider" })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Continue without AI" })).toBeVisible();
    await expect(dialog.getByText(/configure your AI provider later in Settings/)).toBeVisible();

    // Take screenshot of onboarding skip controls
    await page.screenshot({ path: "test-results/onboarding-skip-controls.png" });
  });
});
