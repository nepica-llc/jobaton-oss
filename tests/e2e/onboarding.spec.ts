import { test, expect } from "@playwright/test";
import { resetOnboarding, clearProvider, API_URL } from "../support/application.js";

test.describe("E2E-001 — First-time onboarding @smoke", () => {
  test("onboarding dialog appears for a fresh user", async ({ page, request }) => {
    await resetOnboarding(request);
    await clearProvider(request);
    await page.goto("/");

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible({ timeout: 10000 });
    await expect(dialog.getByText("Welcome to Jobaton")).toBeVisible();
  });

  test("completing onboarding via API makes dialog disappear", async ({ page, request }) => {
    const profileRes = await request.get(`${API_URL}/api/profile`);
    const profile = await profileRes.json();
    const data = profile.data || profile || {};
    await request.put(`${API_URL}/api/profile`, { data: { ...data, onboarded: true } });

    await page.goto("/");
    await expect(page.locator("nav")).toBeVisible({ timeout: 5000 });
    const dialog = page.getByRole("dialog");
    await expect(dialog).not.toBeVisible({ timeout: 3000 });
  });

  test("onboarding persists after refresh", async ({ page, request }) => {
    const profileRes = await request.get(`${API_URL}/api/profile`);
    const profile = await profileRes.json();
    const data = profile.data || profile || {};
    await request.put(`${API_URL}/api/profile`, { data: { ...data, onboarded: true } });

    await page.goto("/");
    await expect(page.locator("nav")).toBeVisible({ timeout: 5000 });
    await page.reload();
    await expect(page.locator("nav")).toBeVisible({ timeout: 5000 });
    const dialog = page.getByRole("dialog");
    await expect(dialog).not.toBeVisible({ timeout: 3000 });
  });
});
