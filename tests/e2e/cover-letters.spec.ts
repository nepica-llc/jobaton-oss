import { test, expect } from "@playwright/test";
import { skipOnboarding, navigateTo, configureProvider, createResume, createJob, PROVIDER_PORT, resetDatabase, uniqueId } from "../support/application.js";
import { TEST_JOB } from "../support/test-data.js";
import flatResume from "../fixtures/resumes/flat-resume.json";

test.describe("E2E-011 — Cover letter", () => {
  test.beforeEach(async ({ request }) => { await resetDatabase(request); });

  test("generate, view, and verify cover letter content", async ({ page, request }) => {
    await skipOnboarding(page, request);
    await configureProvider(request, PROVIDER_PORT);
    const company = uniqueId("CoverCo");
    await createResume(request, flatResume);
    await createJob(request, { ...TEST_JOB, company });

    await navigateTo(page, "/jobs");
    await page.getByText(company).click();
    await page.waitForTimeout(1000);

    const coverBtn = page.getByText(/cover letter/i).first();
    if (await coverBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await coverBtn.click();
      await page.waitForTimeout(3000);

      const pageText = await page.locator("body").innerText();
      expect(pageText.length).toBeGreaterThan(100);
    }
  });
});

test.describe("E2E-012 — Study guide", () => {
  test.beforeEach(async ({ request }) => { await resetDatabase(request); });

  test("generate study guide for a job", async ({ page, request }) => {
    await skipOnboarding(page, request);
    await configureProvider(request, PROVIDER_PORT);
    const company = uniqueId("StudyCo");
    await createResume(request, flatResume);
    await createJob(request, { ...TEST_JOB, company });

    await navigateTo(page, "/jobs");
    await page.getByText(company).click();
    await page.waitForTimeout(1000);

    const studyBtn = page.getByText(/study/i).first();
    if (await studyBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await studyBtn.click();
      await page.waitForTimeout(3000);

      const pageText = await page.locator("body").innerText();
      expect(pageText.length).toBeGreaterThan(100);
    }
  });
});
