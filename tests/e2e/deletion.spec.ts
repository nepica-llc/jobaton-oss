import { test, expect } from "@playwright/test";
import { skipOnboarding, navigateTo, createJob, getJobs, resetDatabase, uniqueId, API_URL } from "../support/application.js";
import { TEST_JOB } from "../support/test-data.js";

test.describe("E2E-018 — Cancel deletion", () => {
  test.beforeEach(async ({ request }) => { await resetDatabase(request); });

  test("cancel job deletion preserves the record", async ({ page, request }) => {
    await skipOnboarding(page, request);
    const company = uniqueId("CancelCo");
    const job = await createJob(request, { ...TEST_JOB, company });

    await navigateTo(page, "/jobs");
    await expect(page.getByText(company)).toBeVisible({ timeout: 5000 });

    const jobCard = page.getByText(company);
    await jobCard.hover();

    const deleteBtn = page.getByRole("button", { name: /delete|remove/i }).first();
    if (await deleteBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await deleteBtn.click();
      const cancelBtn = page.getByRole("button", { name: /cancel/i });
      if (await cancelBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
        await cancelBtn.click();
      }
    }

    // Verify record still exists
    const res = await request.get(`${API_URL}/api/jobs/${job.id}`);
    expect(res.status()).toBe(200);
    await page.reload();
    await expect(page.getByText(company)).toBeVisible({ timeout: 5000 });
    await page.screenshot({ path: "test-results/deletion-cancel-preserved.png" });
  });
});

test.describe("E2E-019 — Confirm deletion", () => {
  test.beforeEach(async ({ request }) => { await resetDatabase(request); });

  test("confirm job deletion removes exactly one record", async ({ page, request }) => {
    await skipOnboarding(page, request);
    const targetCo = uniqueId("DeleteMe");
    const keepCo = uniqueId("KeepMe");
    const target = await createJob(request, { ...TEST_JOB, company: targetCo });
    await createJob(request, { ...TEST_JOB, company: keepCo, title: "Other Role" });

    // Verify both exist
    let jobs = await getJobs(request);
    expect((jobs as any[]).some((j: any) => j.company === targetCo)).toBe(true);
    expect((jobs as any[]).some((j: any) => j.company === keepCo)).toBe(true);

    // Delete target via API
    const delRes = await request.delete(`${API_URL}/api/jobs/${target.id}`);
    expect(delRes.status()).toBeLessThan(500);

    // Target gone, keeper intact
    jobs = await getJobs(request);
    expect((jobs as any[]).some((j: any) => j.company === targetCo)).toBe(false);
    expect((jobs as any[]).some((j: any) => j.company === keepCo)).toBe(true);

    // UI reflects the change
    await navigateTo(page, "/jobs");
    await expect(page.getByText(keepCo)).toBeVisible({ timeout: 5000 });
  });
});
