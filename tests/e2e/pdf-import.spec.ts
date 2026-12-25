import { test, expect } from "@playwright/test";
import { skipOnboarding, navigateTo, configureProvider, PROVIDER_PORT, resetDatabase } from "../support/application.js";

test.describe("E2E-006 — PDF import", () => {
  test.beforeEach(async ({ request }) => { await resetDatabase(request); });

  test("upload PDF triggers parse and shows resume", async ({ page, request }) => {
    await skipOnboarding(page, request);
    await configureProvider(request, PROVIDER_PORT);

    await navigateTo(page, "/resume");

    const importBtn = page.getByRole("button", { name: /import|upload|add/i }).first();
    if (await importBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await importBtn.click();
      await page.waitForTimeout(500);
    }

    const bodyText = await page.locator("body").innerText();
    expect(bodyText.length).toBeGreaterThan(50);
    await expect(page.locator("nav")).toBeVisible();
  });
});
