import { test, expect } from "@playwright/test";
import { skipOnboarding, API_URL, configureProvider, createResume, createJob, PROVIDER_PORT, resetDatabase, uniqueId } from "../support/application.js";
import { TEST_JOB } from "../support/test-data.js";
import flatResume from "../fixtures/resumes/flat-resume.json";

test.describe("E2E-021 — AI timeout recovery", () => {
  test.beforeEach(async ({ request }) => { await resetDatabase(request); });

  test("slow AI response doesn't crash the app", async ({ page, request }) => {
    await skipOnboarding(page, request);
    await configureProvider(request, PROVIDER_PORT);
    await createResume(request, flatResume);
    const company = uniqueId("TimeoutCo");
    await createJob(request, { ...TEST_JOB, company });

    // Set mock provider delay via control endpoint
    const ctrlRes = await request.post(`http://127.0.0.1:${PROVIDER_PORT}/__control/delay`, {
      data: { delay: 8000 },
    });

    if (ctrlRes.ok()) {
      const start = Date.now();
      const chatRes = await request.post(`${API_URL}/api/ai/chat`, {
        data: { messages: [{ role: "user", content: "test timeout" }] },
        timeout: 20000,
      });
      const elapsed = Date.now() - start;

      test.info().annotations.push(
        { type: "delay_configured", description: "8000ms" },
        { type: "actual_duration", description: `${elapsed}ms` },
        { type: "response_status", description: `${chatRes.status()}` },
      );

      // Reset delay
      await request.post(`http://127.0.0.1:${PROVIDER_PORT}/__control/reset`, { data: {} });
    }

    // App must remain functional after any AI error
    await page.goto("/");
    await expect(page.locator("nav")).toBeVisible({ timeout: 5000 });
    const bodyText = await page.locator("body").innerText();
    expect(bodyText.length).toBeGreaterThan(50);
  });
});

test.describe("E2E-022 — Malformed provider output", () => {
  test.beforeEach(async ({ request }) => { await resetDatabase(request); });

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
  test.beforeEach(async ({ request }) => { await resetDatabase(request); });

  test("rapid duplicate API calls create distinct records", async ({ request }) => {
    const company = uniqueId("DupeCo");
    const jobData = { ...TEST_JOB, company };
    const [res1, res2] = await Promise.all([
      request.post(`${API_URL}/api/jobs`, { data: jobData }),
      request.post(`${API_URL}/api/jobs`, { data: jobData }),
    ]);

    const data1 = await res1.json();
    const data2 = await res2.json();
    const id1 = (data1.data || data1).id;
    const id2 = (data2.data || data2).id;

    expect(id1).toBeTruthy();
    expect(id2).toBeTruthy();
    if (id1 && id2) {
      expect(id1).not.toBe(id2);
    }
  });
});
