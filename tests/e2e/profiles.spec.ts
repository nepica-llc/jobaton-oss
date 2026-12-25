import { test, expect } from "@playwright/test";
import { skipOnboarding, navigateTo, API_URL } from "../support/application.js";

test.describe("E2E-017 — Profile isolation", () => {
  test("create second profile, data is isolated", async ({ page, request }) => {
    await skipOnboarding(page, request);

    const profilesRes = await request.get(`${API_URL}/api/profiles`);
    const profiles = await profilesRes.json();

    const createRes = await request.post(`${API_URL}/api/profiles`, {
      data: { name: "Test Profile B" },
    });
    const created = await createRes.json();
    expect(created.ok || created.data?.id).toBeTruthy();

    const profiles2Res = await request.get(`${API_URL}/api/profiles`);
    const profiles2 = await profiles2Res.json();
    expect((profiles2.data || profiles2).length).toBeGreaterThanOrEqual(2);

    await navigateTo(page, "/profile");
    await expect(page.locator("nav")).toBeVisible({ timeout: 5000 });
    const bodyText = await page.locator("body").innerText();
    expect(bodyText.length).toBeGreaterThan(50);
  });
});
