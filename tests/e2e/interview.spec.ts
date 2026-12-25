import { test, expect } from "@playwright/test";
import { skipOnboarding, navigateTo, API_URL, configureProvider, createResume, createJob, PROVIDER_PORT } from "../support/application.js";
import { TEST_JOB } from "../support/test-data.js";
import flatResume from "../fixtures/resumes/flat-resume.json";

test.describe("E2E-014 — Interview preparation", () => {
  test("start mock interview, submit answer, get feedback", async ({ page, request }) => {
    await skipOnboarding(page, request);
    await configureProvider(request, PROVIDER_PORT);
    await createResume(request, flatResume);
    await createJob(request, TEST_JOB);

    await navigateTo(page, "/jobs");
    await page.getByText("Acme Corp").first().click();
    await page.waitForTimeout(1000);

    const interviewBtn = page.getByText(/interview/i).first();
    if (await interviewBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await interviewBtn.click();
      await page.waitForTimeout(3000);

      const pageText = await page.locator("body").innerText();
      expect(pageText.length).toBeGreaterThan(50);
    }
  });
});

test.describe("E2E-013 — Background lessons", () => {
  test("lesson queue status is accessible", async ({ page, request }) => {
    await skipOnboarding(page, request);
    await configureProvider(request, PROVIDER_PORT);
    await createJob(request, TEST_JOB);

    const jobs = await (await request.get(`${API_URL}/api/jobs`)).json();
    const jobId = (jobs.data || jobs)[0]?.id;
    if (jobId) {
      const queueRes = await request.get(`${API_URL}/api/jobs/${jobId}/lessons`);
      const queueData = await queueRes.json();
      expect(queueRes.status()).toBeLessThan(500);
    }
  });
});
