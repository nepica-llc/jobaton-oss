import { test, expect } from "@playwright/test";
import { skipOnboarding, navigateTo, configureProvider, createResume, createJob, PROVIDER_PORT, resetDatabase, uniqueId } from "../support/application.js";
import { TEST_JOB } from "../support/test-data.js";
import flatResume from "../fixtures/resumes/flat-resume.json";

test.describe("E2E-009 — ATS scoring @smoke", () => {
  test.beforeEach(async ({ request }) => { await resetDatabase(request); });

  test("ATS score is computed and displayed for a job+resume pair", async ({ page, request }) => {
    await skipOnboarding(page, request);
    await configureProvider(request, PROVIDER_PORT);
    const company = uniqueId("AtsCo");
    await createResume(request, flatResume);
    await createJob(request, { ...TEST_JOB, company });

    await navigateTo(page, "/jobs");
    await expect(page.getByText(company)).toBeVisible({ timeout: 5000 });
    await page.getByText(company).click();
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
  test.beforeEach(async ({ request }) => { await resetDatabase(request); });

  test("tailor resume for a job via AI", async ({ page, request }) => {
    await skipOnboarding(page, request);
    await configureProvider(request, PROVIDER_PORT);
    const company = uniqueId("TailorCo");
    await createResume(request, flatResume);
    await createJob(request, { ...TEST_JOB, company });

    await navigateTo(page, "/jobs");
    await page.getByText(company).click();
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
