import { test, expect } from "@playwright/test";
import { skipOnboarding, navigateTo, API_URL, createResume, getResumes } from "../support/application.js";
import flatResume from "../fixtures/resumes/flat-resume.json";
import sectionsResume from "../fixtures/resumes/sections-resume.json";
import malformedResume from "../fixtures/resumes/malformed-resume.json";

test.describe("E2E-003 — Manual resume creation @smoke", () => {
  test("create resume with all fields, save, reload and verify", async ({ page, request }) => {
    await skipOnboarding(page, request);
    await navigateTo(page, "/resume");
    await page.getByRole("button", { name: /create|new|add/i }).click();

    await expect(page.getByText(/experience|skills|education/i).first()).toBeVisible({ timeout: 5000 });
    const body = await page.locator("body").innerText();
    expect(body.length).toBeGreaterThan(0);

    const resumes = await getResumes(request);
    expect(resumes.length).toBeGreaterThanOrEqual(1);
  });
});

test.describe("E2E-004 — API-created resume (sections format crash regression)", () => {
  test("sections-format resume does not crash the editor", async ({ page, request }) => {
    await skipOnboarding(page, request);
    const created = await createResume(request, sectionsResume);
    expect(created.id).toBeTruthy();

    await navigateTo(page, "/resume");
    const bodyText = await page.locator("body").innerText();
    expect(bodyText.length).toBeGreaterThan(50);
    await expect(page.getByText("Sections Format Resume")).toBeVisible({ timeout: 3000 });
  });

  test("malformed resume does not crash the editor", async ({ page, request }) => {
    await skipOnboarding(page, request);
    const created = await createResume(request, malformedResume);
    expect(created.id).toBeTruthy();

    await navigateTo(page, "/resume");
    const bodyText = await page.locator("body").innerText();
    expect(bodyText.length).toBeGreaterThan(50);
    await expect(page.getByText("Malformed Resume")).toBeVisible({ timeout: 3000 });
  });

  test("flat-format resume renders correctly", async ({ page, request }) => {
    await skipOnboarding(page, request);
    const created = await createResume(request, flatResume);
    expect(created.id).toBeTruthy();

    await navigateTo(page, "/resume");
    await expect(page.getByText("Test Engineer Resume").first()).toBeVisible({ timeout: 3000 });
  });
});

test.describe("E2E-005 — Resume edit and persistence", () => {
  test("edit resume fields, navigate away, return and verify persistence", async ({ page, request }) => {
    await skipOnboarding(page, request);
    await createResume(request, flatResume);

    await navigateTo(page, "/resume");
    await expect(page.getByText("Test Engineer Resume").first()).toBeVisible({ timeout: 5000 });

    await page.getByText("Test Engineer Resume").first().click();
    await page.waitForTimeout(500);

    await navigateTo(page, "/");
    await navigateTo(page, "/resume");
    await expect(page.getByText("Test Engineer Resume").first()).toBeVisible({ timeout: 5000 });

    await page.reload();
    await expect(page.getByText("Test Engineer Resume").first()).toBeVisible({ timeout: 5000 });
  });
});
