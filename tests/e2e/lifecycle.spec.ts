import { test, expect } from "@playwright/test";
import { skipOnboarding, navigateTo, API_URL, configureProvider, createResume, createJob, getJobs, getResumes, PROVIDER_PORT } from "../support/application.js";
import { TEST_JOB } from "../support/test-data.js";
import flatResume from "../fixtures/resumes/flat-resume.json";

test.describe("E2E-025 — Complete job seeker lifecycle @smoke", () => {
  test("full journey: onboard → resume → job → prep → cleanup", async ({ page, request }) => {
    // 1. Onboarding — mark complete via API (no skip buttons in current UI)
    await skipOnboarding(page, request);

    // 2. Configure AI provider
    await configureProvider(request, PROVIDER_PORT);
    const health = await request.get(`${API_URL}/api/health`);
    const healthData = await health.json();
    expect(healthData.ai).toBe(true);

    // 3. Create resume via API
    const resume = await createResume(request, flatResume);
    expect(resume.id).toBeTruthy();

    // 4. Verify resume appears in UI
    await navigateTo(page, "/resume");
    await expect(page.getByText("Test Engineer Resume").first()).toBeVisible({ timeout: 5000 });

    // 5. Create job
    const job = await createJob(request, TEST_JOB);
    expect(job.id || job.ok).toBeTruthy();

    // 6. Verify job in UI
    await navigateTo(page, "/jobs");
    await expect(page.getByText("Acme Corp").first()).toBeVisible({ timeout: 5000 });

    // 7. Open job prep page
    await page.getByText("Acme Corp").first().click();
    await page.waitForTimeout(1000);
    const pageText = await page.locator("body").innerText();
    expect(pageText).toContain("Senior Software Engineer");

    // 8. Verify data counts
    const resumes = await getResumes(request);
    const jobs = await getJobs(request);
    expect(resumes.length).toBeGreaterThanOrEqual(1);
    expect(jobs.length).toBeGreaterThanOrEqual(1);

    // 9. Delete our specific job via API
    const createdJobId = job.id || job.ok;
    const delRes = await request.delete(`${API_URL}/api/jobs/${createdJobId}`);
    expect(delRes.status()).toBeLessThan(500);

    // 10. Verify our job was deleted
    const jobsAfter = await getJobs(request);
    const ourJobStillExists = (jobsAfter.data || jobsAfter).some((j: any) => j.id === createdJobId);
    expect(ourJobStillExists).toBe(false);

    // 11. App still works after deletion
    await navigateTo(page, "/");
    await expect(page.locator("nav")).toBeVisible({ timeout: 5000 });
    await expect(page.getByText("Dashboard")).toBeVisible();
  });
});
