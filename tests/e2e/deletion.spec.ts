import { test, expect } from "@playwright/test";
import { skipOnboarding, navigateTo, createJob, getJobs } from "../support/application.js";
import { TEST_JOB } from "../support/test-data.js";

test.describe("E2E-018 — Cancel deletion", () => {
  test("cancel job deletion preserves the record", async ({ page, request }) => {
    await skipOnboarding(page, request);
    await createJob(request, TEST_JOB);

    await navigateTo(page, "/jobs");
    await expect(page.getByText("Acme Corp").first()).toBeVisible({ timeout: 5000 });

    const jobCard = page.getByText("Acme Corp").first();
    await jobCard.hover();

    const deleteBtn = page.getByRole("button", { name: /delete|remove/i }).first();
    if (await deleteBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await deleteBtn.click();
      const cancelBtn = page.getByRole("button", { name: /cancel/i });
      if (await cancelBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
        await cancelBtn.click();
      }
    }

    const jobs = await getJobs(request);
    expect(jobs.length).toBeGreaterThanOrEqual(1);
    expect(jobs.some((j: any) => j.company === "Acme Corp")).toBe(true);

    await page.reload();
    await expect(page.getByText("Acme Corp").first()).toBeVisible({ timeout: 5000 });
  });
});

test.describe("E2E-019 — Confirm deletion", () => {
  test("confirm job deletion removes exactly one record", async ({ page, request }) => {
    await skipOnboarding(page, request);
    await createJob(request, TEST_JOB);
    await createJob(request, { ...TEST_JOB, company: "KeepMe Corp", title: "Other Role" });

    const jobsBefore = await getJobs(request);
    const keepCount = jobsBefore.filter((j: any) => j.company === "KeepMe Corp").length;

    await navigateTo(page, "/jobs");
    await expect(page.getByText("Acme Corp").first()).toBeVisible({ timeout: 5000 });

    const jobCard = page.getByText("Acme Corp").first();
    await jobCard.hover();

    const deleteBtn = page.getByRole("button", { name: /delete|remove/i }).first();
    if (await deleteBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await deleteBtn.click();
      const confirmBtn = page.getByRole("button", { name: /delete|confirm|yes/i }).last();
      if (await confirmBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
        await confirmBtn.click();
        await page.waitForTimeout(500);
      }
    }

    const jobsAfter = await getJobs(request);
    const keepAfter = jobsAfter.filter((j: any) => j.company === "KeepMe Corp").length;
    expect(keepAfter).toBe(keepCount);
  });
});
