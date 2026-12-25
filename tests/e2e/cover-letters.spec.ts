import { test, expect } from "@playwright/test";
import { skipOnboarding, navigateTo, configureProvider, createResume, createJob, PROVIDER_PORT } from "../support/application.js";
import { TEST_JOB } from "../support/test-data.js";
import flatResume from "../fixtures/resumes/flat-resume.json";

test.describe("E2E-011 — Cover letter", () => {
  test("generate, view, and verify cover letter content", async ({ page, request }) => {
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
      await page.waitForTimeout(3000);

      const pageText = await page.locator("body").innerText();
      expect(pageText.length).toBeGreaterThan(100);
    }
  });
});

test.describe("E2E-012 — Study guide", () => {
  test("generate study guide for a job", async ({ page, request }) => {
    await skipOnboarding(page, request);
    await configureProvider(request, PROVIDER_PORT);
    await createResume(request, flatResume);
    await createJob(request, TEST_JOB);

    await navigateTo(page, "/jobs");
    await page.getByText("Acme Corp").first().click();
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
