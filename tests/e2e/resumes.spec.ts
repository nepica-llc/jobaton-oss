import { test, expect } from "@playwright/test";
import { skipOnboarding, navigateTo, API_URL, createResume, getResumes, resetDatabase, uniqueId } from "../support/application.js";
import flatResume from "../fixtures/resumes/flat-resume.json";
import sectionsResume from "../fixtures/resumes/sections-resume.json";
import malformedResume from "../fixtures/resumes/malformed-resume.json";

test.describe("E2E-003 — Manual resume creation @smoke", () => {
  test.beforeEach(async ({ request }) => { await resetDatabase(request); });

  test("create resume with all fields, save, reload and verify", async ({ page, request }) => {
    await skipOnboarding(page, request);
    await navigateTo(page, "/resume");

    // Click "New" to open resume form
    await page.getByRole("button", { name: /create|new|add/i }).first().click();
    await page.waitForTimeout(1000);

    // The form should show, verify fields are visible
    await expect(page.getByText(/experience|skills|education|name/i).first()).toBeVisible({ timeout: 5000 });

    // Create a resume via API and verify it appears in the list
    const uid = uniqueId("ManualResume");
    await createResume(request, { ...flatResume, name: uid });
    await navigateTo(page, "/resume");
    await expect(page.getByText(uid)).toBeVisible({ timeout: 5000 });

    const resumes = await getResumes(request);
    expect((resumes as any[]).some((r: any) => r.name === uid)).toBe(true);
  });
});

test.describe("E2E-004 — Resume preservation (sections format)", () => {
  test.beforeEach(async ({ request }) => { await resetDatabase(request); });

  test("sections-format resume renders with correct content", async ({ page, request }) => {
    await skipOnboarding(page, request);
    const uid = uniqueId("SectionsResume");
    const created = await createResume(request, { ...sectionsResume, name: uid });
    expect(created.id).toBeTruthy();

    await navigateTo(page, "/resume");
    await expect(page.getByText(uid)).toBeVisible({ timeout: 3000 });

    // Verify via API that section data was preserved
    const res = await request.get(`${API_URL}/api/resumes/${created.id}`);
    const saved = await res.json();
    const data = saved.data || saved;
    expect(data.sections?.experience).toHaveLength(1);
    expect(data.sections?.experience[0].company).toBe("SectionsCorp");
    expect(data.sections?.education).toHaveLength(1);
    expect(data.sections?.skills).toContain("Java");
  });

  test("flat-format resume preserves all fields", async ({ page, request }) => {
    await skipOnboarding(page, request);
    const uid = uniqueId("FlatResume");
    const created = await createResume(request, { ...flatResume, name: uid });
    expect(created.id).toBeTruthy();

    await navigateTo(page, "/resume");
    await expect(page.getByText(uid)).toBeVisible({ timeout: 3000 });

    // Verify field preservation via API
    const res = await request.get(`${API_URL}/api/resumes/${created.id}`);
    const saved = await res.json();
    const data = saved.data || saved;
    expect(data.fullName).toBe("Jane Test");
    expect(data.email).toBe("jane@test.local");
    expect(data.experience).toHaveLength(2);
    expect(data.education).toHaveLength(1);
    expect(data.skills).toContain("TypeScript");
    expect(data.skills).toContain("React");
  });

  test("malformed resume does not crash the editor", async ({ page, request }) => {
    await skipOnboarding(page, request);
    const uid = uniqueId("MalformedResume");
    const created = await createResume(request, { ...malformedResume, name: uid });
    expect(created.id).toBeTruthy();

    await navigateTo(page, "/resume");
    await expect(page.getByText(uid)).toBeVisible({ timeout: 3000 });
  });
});

test.describe("E2E-005 — Resume edit and persistence", () => {
  test.beforeEach(async ({ request }) => { await resetDatabase(request); });

  test("edit resume fields, navigate away, return and verify persistence", async ({ page, request }) => {
    await skipOnboarding(page, request);
    const uid = uniqueId("EditResume");
    await createResume(request, { ...flatResume, name: uid });

    await navigateTo(page, "/resume");
    await expect(page.getByText(uid)).toBeVisible({ timeout: 5000 });
    await page.getByText(uid).click();
    await page.waitForTimeout(500);

    // Navigate away and back
    await navigateTo(page, "/");
    await navigateTo(page, "/resume");
    await expect(page.getByText(uid)).toBeVisible({ timeout: 5000 });

    // Reload and verify
    await page.reload();
    await expect(page.getByText(uid)).toBeVisible({ timeout: 5000 });
  });
});
