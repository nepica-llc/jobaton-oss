import { test, expect } from "@playwright/test";
import { resetOnboarding, clearProvider, navigateTo, dismissDialogs, API_URL, configureProvider, createResume, createJob, getJobs, getResumes, PROVIDER_PORT, resetDatabase, uniqueId } from "../support/application.js";
import { TEST_JOB } from "../support/test-data.js";
import flatResume from "../fixtures/resumes/flat-resume.json";

test.describe("E2E-025 — Complete job seeker lifecycle @smoke", () => {
  test.beforeEach(async ({ request }) => { await resetDatabase(request); });

  test("full journey: onboard → resume → job → prep → cleanup", async ({ page, request }) => {
    // 1. Fresh onboarding via real UI
    await resetOnboarding(request);
    await clearProvider(request);
    await page.goto("/");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible({ timeout: 10000 });
    await dialog.getByRole("button", { name: "Continue without AI" }).click();
    await dialog.getByRole("button", { name: "Skip for now" }).click();
    await expect(dialog).not.toBeVisible({ timeout: 5000 });
    await expect(page.locator("nav")).toBeVisible({ timeout: 5000 });
    await page.screenshot({ path: "test-results/lifecycle-01-onboarded.png" });

    // 2. Configure AI provider
    await configureProvider(request, PROVIDER_PORT);
    const health = await request.get(`${API_URL}/api/health`);
    const healthData = await health.json();
    expect(healthData.ai).toBe(true);

    // 3. Create resume
    const resumeUid = uniqueId("LifecycleResume");
    const resume = await createResume(request, { ...flatResume, name: resumeUid });
    expect(resume.id).toBeTruthy();

    // 4. Verify resume in UI
    await navigateTo(page, "/resume");
    await expect(page.getByText(resumeUid)).toBeVisible({ timeout: 5000 });

    // 5. Create job
    const company = uniqueId("LifecycleCo");
    const job = await createJob(request, { ...TEST_JOB, company });
    expect(job.id).toBeTruthy();

    // 6. Verify job in UI
    await navigateTo(page, "/jobs");
    await expect(page.getByText(company)).toBeVisible({ timeout: 5000 });

    // 7. Open job prep page
    await page.getByText(company).click();
    await dismissDialogs(page);
    await page.waitForTimeout(1000);
    await expect(page.getByRole("heading", { name: "Senior Software Engineer" })).toBeVisible({ timeout: 5000 });

    // 8. Navigate through AI features (ATS, cover letter, etc.)
    const atsTab = page.getByText(/ATS/i).first();
    if (await atsTab.isVisible({ timeout: 2000 }).catch(() => false)) {
      await atsTab.click();
      await page.waitForTimeout(2000);
    }

    const coverTab = page.getByText(/cover letter/i).first();
    if (await coverTab.isVisible({ timeout: 2000 }).catch(() => false)) {
      await coverTab.click();
      await page.waitForTimeout(2000);
    }

    await page.screenshot({ path: "test-results/lifecycle-07-job-prep.png" });

    // 9. Verify data counts
    const resumes = await getResumes(request);
    const jobs = await getJobs(request);
    expect((resumes as any[]).some((r: any) => r.name === resumeUid)).toBe(true);
    expect((jobs as any[]).some((j: any) => j.company === company)).toBe(true);

    // 10. Delete the job
    const delRes = await request.delete(`${API_URL}/api/jobs/${job.id}`);
    expect(delRes.status()).toBeLessThan(500);

    // 11. Verify deletion
    const jobsAfter = await getJobs(request);
    expect((jobsAfter as any[]).some((j: any) => j.id === job.id)).toBe(false);

    // 12. App still works
    await navigateTo(page, "/");
    await expect(page.locator("nav")).toBeVisible({ timeout: 5000 });
    await expect(page.getByText("Dashboard")).toBeVisible();
    await page.screenshot({ path: "test-results/lifecycle-12-complete.png" });
  });
});
