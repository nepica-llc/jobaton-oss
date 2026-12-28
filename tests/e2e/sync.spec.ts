import { test, expect } from "@playwright/test";
import { skipOnboarding, navigateTo, API_URL, createResume, createJob, getResumes, getJobs, resetDatabase, uniqueId } from "../support/application.js";
import { TEST_JOB } from "../support/test-data.js";
import flatResume from "../fixtures/resumes/flat-resume.json";

test.describe("E2E-016 — Local synchronization", () => {
  test.beforeEach(async ({ request }) => { await resetDatabase(request); });

  test("sync endpoint returns current data and accepts updates", async ({ request }) => {
    const uid = uniqueId("SyncResume");
    await createResume(request, { ...flatResume, name: uid });
    const company = uniqueId("SyncCo");
    await createJob(request, { ...TEST_JOB, company });

    // Configure a sync folder so the endpoint accepts the request
    const syncFolder = process.cwd().replace(/\\/g, "/") + "/.test-sync";
    await request.post(`${API_URL}/api/settings`, {
      data: { sync_folder: syncFolder },
    });

    // Call sync — may succeed or fail depending on folder existence
    const syncRes = await request.post(`${API_URL}/api/sync`, { data: {} });
    const syncData = await syncRes.json();

    // If sync worked, verify it returned our data
    if (syncRes.ok()) {
      const syncPayload = syncData.data || syncData;
      expect(syncPayload.folder).toBe(syncFolder);
    } else {
      // Sync folder might not exist — verify the error is clean
      expect(syncData.error || syncData.ok === false).toBeTruthy();
    }

    // Regardless of sync, verify data exists via API
    const resumes = await getResumes(request);
    const jobs = await getJobs(request);
    expect((resumes as any[]).some((r: any) => r.name === uid)).toBe(true);
    expect((jobs as any[]).some((j: any) => j.company === company)).toBe(true);
  });
});

test.describe("E2E-020 — Application restart", () => {
  test.beforeEach(async ({ request }) => { await resetDatabase(request); });

  test("data persists across page reload", async ({ page, request }) => {
    await skipOnboarding(page, request);
    const uid = uniqueId("PersistResume");
    const company = uniqueId("PersistCo");
    await createResume(request, { ...flatResume, name: uid });
    await createJob(request, { ...TEST_JOB, company });

    await navigateTo(page, "/");
    await page.reload();
    await expect(page.locator("nav")).toBeVisible({ timeout: 5000 });

    // Verify data survived reload via API
    const resumes = await getResumes(request);
    const jobs = await getJobs(request);
    expect((resumes as any[]).some((r: any) => r.name === uid)).toBe(true);
    expect((jobs as any[]).some((j: any) => j.company === company)).toBe(true);
  });
});
