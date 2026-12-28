import { test, expect } from "@playwright/test";
import { skipOnboarding, navigateTo, dismissDialogs, API_URL, createJob, getJobs, resetDatabase, uniqueId } from "../support/application.js";
import { TEST_JOB } from "../support/test-data.js";

test.describe("E2E-007 — Job creation @smoke", () => {
  test.beforeEach(async ({ request }) => { await resetDatabase(request); });

  test("create a job manually, verify fields persist", async ({ page, request }) => {
    await skipOnboarding(page, request);
    const company = uniqueId("JobCo");
    const job = await createJob(request, { ...TEST_JOB, company });

    await navigateTo(page, "/jobs");
    await expect(page.getByText(company)).toBeVisible({ timeout: 5000 });

    // Verify via API
    const jobs = await getJobs(request);
    const created = (jobs as any[]).find((j: any) => j.company === company);
    expect(created).toBeTruthy();
    expect(created.title).toBe(TEST_JOB.title);
  });
});

test.describe("E2E-008 — Job descriptions", () => {
  test.beforeEach(async ({ request }) => { await resetDatabase(request); });

  test("API-created job preserves raw_description", async ({ page, request }) => {
    await skipOnboarding(page, request);
    const company = uniqueId("DescCo");
    const created = await createJob(request, { ...TEST_JOB, company });

    await navigateTo(page, "/jobs");
    await expect(page.getByText(company)).toBeVisible({ timeout: 5000 });
    await page.getByText(company).click();
    await dismissDialogs(page);
    await page.waitForTimeout(1000);

    await expect(page.getByRole("heading", { name: "Senior Software Engineer" })).toBeVisible({ timeout: 5000 });

    // Verify raw_description saved via API
    const res = await request.get(`${API_URL}/api/jobs/${created.id}`);
    const job = await res.json();
    const data = job.data || job;
    expect(data.raw_description).toContain("TypeScript");
  });

  test("job description survives page refresh", async ({ page, request }) => {
    await skipOnboarding(page, request);
    const company = uniqueId("RefreshCo");
    const created = await createJob(request, { ...TEST_JOB, company });

    await navigateTo(page, "/jobs");
    await page.getByText(company).click();
    await dismissDialogs(page);
    await page.waitForTimeout(500);

    await page.reload();
    await dismissDialogs(page);

    await expect(page.getByRole("heading", { name: "Senior Software Engineer" })).toBeVisible({ timeout: 5000 });
    const res = await request.get(`${API_URL}/api/jobs/${created.id}`);
    const job = await res.json();
    expect((job.data || job).raw_description).toContain("TypeScript");
  });
});
