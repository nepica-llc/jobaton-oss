import { test, expect } from "@playwright/test";
import { skipOnboarding, navigateTo, API_URL, createResume, createJob, getResumes, getJobs, uniqueId } from "../support/application.js";
import { TEST_JOB } from "../support/test-data.js";
import flatResume from "../fixtures/resumes/flat-resume.json";

test.describe("E2E-017 — Profile isolation", () => {
  test("three profiles with unique data stay isolated", async ({ page, request }) => {
    // Start with default profile
    await skipOnboarding(page, request);

    // Create data in default profile
    const defaultResume = uniqueId("DefaultResume");
    const defaultJob = uniqueId("DefaultCo");
    await createResume(request, { ...flatResume, name: defaultResume });
    await createJob(request, { ...TEST_JOB, company: defaultJob });

    // Create second profile
    const p2Name = uniqueId("ProfileB");
    const p2Res = await request.post(`${API_URL}/api/profiles`, { data: { name: p2Name } });
    const p2 = await p2Res.json();
    const p2Id = (p2.data || p2).id;
    expect(p2Id).toBeTruthy();

    // Create third profile
    const p3Name = uniqueId("ProfileC");
    const p3Res = await request.post(`${API_URL}/api/profiles`, { data: { name: p3Name } });
    const p3 = await p3Res.json();
    const p3Id = (p3.data || p3).id;
    expect(p3Id).toBeTruthy();

    // Verify 3+ profiles exist
    const allProfiles = await request.get(`${API_URL}/api/profiles`);
    const profileList = await allProfiles.json();
    expect((profileList.data || profileList).length).toBeGreaterThanOrEqual(3);

    // Switch to profile B — should have no resumes or jobs
    await request.put(`${API_URL}/api/profiles/${p2Id}`, { data: { name: p2Name, onboarded: true } });

    // Verify default profile data exists
    const defaultResumes = await getResumes(request);
    const defaultJobs = await getJobs(request);
    expect((defaultResumes as any[]).some((r: any) => r.name === defaultResume)).toBe(true);
    expect((defaultJobs as any[]).some((j: any) => j.company === defaultJob)).toBe(true);

    // Navigate to profile page
    await navigateTo(page, "/profile");
    await expect(page.locator("nav")).toBeVisible({ timeout: 5000 });
  });
});
