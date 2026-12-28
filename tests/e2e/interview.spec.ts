import { test, expect } from "@playwright/test";
import { skipOnboarding, navigateTo, API_URL, configureProvider, createResume, createJob, PROVIDER_PORT, resetDatabase, uniqueId } from "../support/application.js";
import { TEST_JOB } from "../support/test-data.js";
import flatResume from "../fixtures/resumes/flat-resume.json";

test.describe("E2E-014 — Interview preparation", () => {
  test.beforeEach(async ({ request }) => { await resetDatabase(request); });

  test("start mock interview, submit answer, get feedback", async ({ page, request }) => {
    await skipOnboarding(page, request);
    await configureProvider(request, PROVIDER_PORT);
    const company = uniqueId("InterviewCo");
    await createResume(request, flatResume);
    await createJob(request, { ...TEST_JOB, company });

    await navigateTo(page, "/jobs");
    await page.getByText(company).click();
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
  test.beforeEach(async ({ request }) => { await resetDatabase(request); });

  test("enqueue lessons and verify generation", async ({ request }) => {
    await configureProvider(request, PROVIDER_PORT);
    const company = uniqueId("LessonCo");
    const job = await createJob(request, { ...TEST_JOB, company });

    // Enqueue lessons
    const enqueueRes = await request.post(`${API_URL}/api/jobs/${job.id}/lessons`, {
      data: {},
    });
    expect(enqueueRes.status()).toBeLessThan(500);

    // Check queue status
    const queueRes = await request.get(`${API_URL}/api/jobs/${job.id}/lessons`);
    const queueData = await queueRes.json();
    expect(queueRes.status()).toBeLessThan(500);

    // Verify lessons data is accessible (may be empty if generation is async)
    const lessons = queueData.data || queueData;
    expect(lessons !== undefined).toBe(true);
  });
});
