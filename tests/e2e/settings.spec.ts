import { test, expect } from "@playwright/test";
import { skipOnboarding, navigateTo, API_URL, PROVIDER_PORT, configureProvider, clearProvider, resetDatabase } from "../support/application.js";

test.describe("E2E-002 — Provider configuration @smoke", () => {
  test.beforeEach(async ({ request }) => { await resetDatabase(request); });

  test("configure provider, verify persistence and masking", async ({ page, request }) => {
    await skipOnboarding(page, request);
    await configureProvider(request, PROVIDER_PORT);

    await navigateTo(page, "/settings");
    await expect(page.locator("nav")).toBeVisible({ timeout: 5000 });

    const pageText = await page.locator("body").innerText();
    expect(pageText).not.toContain("sk-test-synthetic-key-not-real");

    const health = await request.get(`${API_URL}/api/health`);
    const healthData = await health.json();
    expect(healthData.ai).toBe(true);
  });

  test("remove credentials and verify correct behavior", async ({ page, request }) => {
    await skipOnboarding(page, request);
    await configureProvider(request, PROVIDER_PORT);
    await clearProvider(request);

    const health = await request.get(`${API_URL}/api/health`);
    const healthData = await health.json();
    expect(healthData.ai).toBe(false);
  });
});

test.describe("E2E-023 — Invalid credentials", () => {
  test.beforeEach(async ({ request }) => { await resetDatabase(request); });

  test("simulated rejected credentials show safe error", async ({ page, request }) => {
    await skipOnboarding(page, request);

    await request.post(`${API_URL}/api/settings`, {
      data: {
        active_provider: "openai",
        openai_key: "sk-invalid-key-for-testing",
        openai_model: "test-model",
      },
    });

    const chatRes = await request.post(`${API_URL}/api/ai/chat`, {
      data: { messages: [{ role: "user", content: "test" }] },
    });
    const chatData = await chatRes.json();

    if (!chatData.ok) {
      expect(chatData.error).not.toContain("sk-invalid");
      expect(chatData.error).not.toContain("Bearer");
    }
  });
});
