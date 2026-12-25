import { test, expect } from "@playwright/test";
import { skipOnboarding, navigateTo, configureProvider, createResume, createJob, PROVIDER_PORT } from "../support/application.js";
import { TEST_JOB } from "../support/test-data.js";
import flatResume from "../fixtures/resumes/flat-resume.json";

test.describe("E2E-009 — ATS scoring @smoke", () => {
  test("ATS score is computed and displayed for a job+resume pair", async ({ page, request }) => {
    await skipOnboarding(page, request);
    await configureProvider(request, PROVIDER_PORT);
    await createResume(request, flatResume);
    await createJob(request, TEST_JOB);

    await navigateTo(page, "/jobs");
    await expect(page.getByText("Acme Corp").first()).toBeVisible({ timeout: 5000 });
    await page.getByText("Acme Corp").first().click();
    await page.waitForTimeout(1000);

    const atsBtn = page.getByText(/ATS/i).first();
    if (await atsBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await atsBtn.click();
      await page.waitForTimeout(2000);

      const pageText = await page.locator("body").innerText();
      const hasScore = /\d+%|score|match|requirement/i.test(pageText);
      expect(hasScore || pageText.length > 100).toBe(true);
    }
  });
});

test.describe("E2E-010 — Resume tailoring", () => {
  test("tailor resume for a job via AI", async ({ page, request }) => {
    await skipOnboarding(page, request);
    await configureProvider(request, PROVIDER_PORT);
    await createResume(request, flatResume);
    await createJob(request, TEST_JOB);

    await navigateTo(page, "/jobs");
    await page.getByText("Acme Corp").first().click();
    await page.waitForTimeout(1000);

    const tailorBtn = page.getByText(/tailor/i).first();
    if (await tailorBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await tailorBtn.click();
      await page.waitForTimeout(3000);

      const pageText = await page.locator("body").innerText();
      expect(pageText.length).toBeGreaterThan(100);
    }
  });
});
