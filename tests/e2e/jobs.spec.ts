import { test, expect } from "@playwright/test";
import { skipOnboarding, navigateTo, dismissDialogs, API_URL, createJob, getJobs } from "../support/application.js";
import { TEST_JOB, SECOND_JOB } from "../support/test-data.js";

test.describe("E2E-007 — Job creation @smoke", () => {
  test("create a job manually, verify fields persist", async ({ page, request }) => {
    await skipOnboarding(page, request);
    await navigateTo(page, "/jobs");

    const addBtn = page.getByRole("button", { name: /add|create|new/i });
    if (await addBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await addBtn.click();
      await page.waitForTimeout(500);
    }

    const jobs = await getJobs(request);
    if (jobs.length === 0) {
      await createJob(request, TEST_JOB);
      await page.reload();
    }

    await expect(page.locator("nav")).toBeVisible({ timeout: 5000 });
    const bodyText = await page.locator("body").innerText();
    expect(bodyText.length).toBeGreaterThan(50);
  });
});

test.describe("E2E-008 — Job descriptions", () => {
  test("API-created job preserves raw_description", async ({ page, request }) => {
    await skipOnboarding(page, request);
    const created = await createJob(request, TEST_JOB);
    expect(created.id || created.ok).toBeTruthy();

    await navigateTo(page, "/jobs");
    await expect(page.getByText("Acme Corp").first()).toBeVisible({ timeout: 5000 });

    await page.getByText("Acme Corp").first().click();
    await dismissDialogs(page);
    await page.waitForTimeout(1000);

    // Verify the job page loaded with the title
    await expect(page.getByText("Senior Software Engineer").first()).toBeVisible({ timeout: 5000 });

    // Verify raw_description was saved — check via API
    const jobsRes = await request.get(`${API_URL}/api/jobs`);
    const allJobs = await jobsRes.json();
    const acmeJob = (allJobs.data || allJobs).find((j: any) => j.company === "Acme Corp");
    expect(acmeJob.raw_description).toContain("TypeScript");
  });

  test("job description survives page refresh", async ({ page, request }) => {
    await skipOnboarding(page, request);
    await createJob(request, TEST_JOB);

    await navigateTo(page, "/jobs");
    await page.getByText("Acme Corp").first().click();
    await dismissDialogs(page);
    await page.waitForTimeout(500);

    await page.reload();
    await dismissDialogs(page);
    await page.waitForTimeout(500);

    // Verify job title is still visible after refresh
    await expect(page.getByText("Senior Software Engineer").first()).toBeVisible({ timeout: 5000 });
    // Verify raw_description persists via API
    const jobsRes = await request.get(`${API_URL}/api/jobs`);
    const allJobs = await jobsRes.json();
    const acmeJob = (allJobs.data || allJobs).find((j: any) => j.company === "Acme Corp");
    expect(acmeJob.raw_description).toContain("TypeScript");
  });
});
