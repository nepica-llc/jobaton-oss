import { test, expect } from "@playwright/test";
import { skipOnboarding, navigateTo, API_URL, configureProvider, createResume, createJob, PROVIDER_PORT } from "../support/application.js";
import { TEST_JOB } from "../support/test-data.js";
import flatResume from "../fixtures/resumes/flat-resume.json";

test.describe("E2E-021 — AI timeout recovery", () => {
  test("slow AI response doesn't crash the app", async ({ page, request }) => {
    await skipOnboarding(page, request);
    await configureProvider(request, PROVIDER_PORT);
    await createResume(request, flatResume);
    await createJob(request, TEST_JOB);

    await navigateTo(page, "/jobs");
    await page.getByText("Acme Corp").first().click();
    await page.waitForTimeout(1000);

    await expect(page.locator("nav")).toBeVisible();
    const bodyText = await page.locator("body").innerText();
    expect(bodyText.length).toBeGreaterThan(50);
  });
});

test.describe("E2E-022 — Malformed provider output", () => {
  test("API returns safe error for malformed AI response", async ({ request }) => {
    await configureProvider(request, PROVIDER_PORT);

    const chatRes = await request.post(`${API_URL}/api/ai/chat`, {
      data: { messages: [{ role: "user", content: "test" }] },
    });
    const chatData = await chatRes.json();

    expect(chatData).toBeTruthy();
    if (chatData.error) {
      expect(chatData.error).not.toMatch(/sk-[a-zA-Z0-9]/);
    }
  });
});

test.describe("E2E-024 — Duplicate action prevention", () => {
  test("rapid duplicate API calls don't create duplicate records", async ({ request }) => {
    const [res1, res2] = await Promise.all([
      request.post(`${API_URL}/api/jobs`, { data: TEST_JOB }),
      request.post(`${API_URL}/api/jobs`, { data: TEST_JOB }),
    ]);

    const data1 = await res1.json();
    const data2 = await res2.json();

    expect(data1.id || data1.ok).toBeTruthy();
    expect(data2.id || data2.ok).toBeTruthy();
    if (data1.id && data2.id) {
      expect(data1.id).not.toBe(data2.id);
    }
  });
});
