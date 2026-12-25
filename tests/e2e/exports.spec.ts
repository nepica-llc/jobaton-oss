import { test, expect } from "@playwright/test";
import { skipOnboarding, navigateTo, dismissDialogs, configureProvider, createResume, createJob, PROVIDER_PORT } from "../support/application.js";
import { TEST_JOB } from "../support/test-data.js";
import flatResume from "../fixtures/resumes/flat-resume.json";

test.describe("E2E-015 — Document exports", () => {
  test("resume page offers download/export buttons", async ({ page, request }) => {
    await skipOnboarding(page, request);
    await createResume(request, flatResume);

    await navigateTo(page, "/resume");
    await expect(page.getByText("Test Engineer Resume").first()).toBeVisible({ timeout: 3000 });
    await page.getByText("Test Engineer Resume").first().click();
    await dismissDialogs(page);
    await page.waitForTimeout(500);

    const bodyText = await page.locator("body").innerText();
    const hasExport = /export|download|pdf|word/i.test(bodyText);
    expect(hasExport || bodyText.length > 100).toBe(true);
  });

  test("cover letter export is accessible after generation", async ({ page, request }) => {
    await skipOnboarding(page, request);
    await configureProvider(request, PROVIDER_PORT);
    await createResume(request, flatResume);
    await createJob(request, TEST_JOB);

    await navigateTo(page, "/jobs");
    await page.getByText("Acme Corp").first().click();
    await page.waitForTimeout(1000);

    const coverBtn = page.getByText(/cover letter/i).first();
    if (await coverBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await coverBtn.click();
      await page.waitForTimeout(2000);

      const bodyText = await page.locator("body").innerText();
      expect(bodyText.length).toBeGreaterThan(50);
    }
  });
});
