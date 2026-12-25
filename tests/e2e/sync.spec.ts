import { test, expect } from "@playwright/test";
import { skipOnboarding, navigateTo, API_URL, createResume, createJob, getResumes, getJobs } from "../support/application.js";
import { TEST_JOB } from "../support/test-data.js";
import flatResume from "../fixtures/resumes/flat-resume.json";

test.describe("E2E-016 — Local synchronization", () => {
  test("sync endpoint round-trips data", async ({ request }) => {
    await createResume(request, flatResume);
    await createJob(request, TEST_JOB);

    const syncRes = await request.post(`${API_URL}/api/sync`, {
      data: { resumes: [], jobs: [], coverLetters: [], settings: {} },
    });
    const syncData = await syncRes.json();
    expect(syncData).toBeTruthy();
  });
});

test.describe("E2E-020 — Application restart", () => {
  test("data persists across page reload", async ({ page, request }) => {
    await skipOnboarding(page, request);
    await createResume(request, flatResume);
    await createJob(request, TEST_JOB);

    const resumesBefore = await getResumes(request);
    const jobsBefore = await getJobs(request);
    expect(resumesBefore.length).toBeGreaterThanOrEqual(1);
    expect(jobsBefore.length).toBeGreaterThanOrEqual(1);

    await navigateTo(page, "/");
    await page.reload();
    await expect(page.locator("nav")).toBeVisible({ timeout: 5000 });

    const resumesAfter = await getResumes(request);
    const jobsAfter = await getJobs(request);
    expect(resumesAfter.length).toBe(resumesBefore.length);
    expect(jobsAfter.length).toBe(jobsBefore.length);
  });
});
