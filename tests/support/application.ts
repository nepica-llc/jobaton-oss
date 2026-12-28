import { type Page, type APIRequestContext, expect } from "@playwright/test";

export const API_PORT = 3044;
export const WEB_PORT = 5199;
export const PROVIDER_PORT = 3055;
export const BASE_URL = `http://localhost:${WEB_PORT}`;
export const API_URL = `http://localhost:${API_PORT}`;
export const PROVIDER_URL = `http://localhost:${PROVIDER_PORT}`;

export async function configureProvider(request: APIRequestContext, providerPort: number) {
  await request.post(`${API_URL}/api/settings`, {
    data: {
      active_provider: "openai",
      openai_key: "sk-test-synthetic-key-not-real",
      openai_model: "test-model",
      openai_base_url: `http://127.0.0.1:${providerPort}/v1`,
    },
  });
}

export async function clearProvider(request: APIRequestContext) {
  await request.post(`${API_URL}/api/settings`, {
    data: { active_provider: "openai", openai_key: "" },
  });
}

export async function skipOnboarding(page: Page, request?: APIRequestContext) {
  // Fast path: set onboarded on profile via API to skip all dialogs
  if (request) {
    const profileRes = await request.get(`${API_URL}/api/profile`);
    const profile = await profileRes.json();
    const data = profile.data || profile || {};
    await request.put(`${API_URL}/api/profile`, {
      data: { ...data, onboarded: true },
    });
  }
  await page.goto("/");
  await dismissDialogs(page);
  await expect(page.locator("nav")).toBeVisible({ timeout: 5000 });
}

export async function dismissDialogs(page: Page) {
  const dialog = page.getByRole("dialog");
  for (let i = 0; i < 3; i++) {
    if (!await dialog.isVisible({ timeout: 1500 }).catch(() => false)) break;
    for (const label of ["Continue without AI", "Skip for now", "Skip tour"]) {
      const btn = dialog.getByRole("button", { name: label });
      if (await btn.isVisible({ timeout: 300 }).catch(() => false)) await btn.click();
    }
  }
}

export async function navigateTo(page: Page, path: string) {
  await page.goto(path);
  await dismissDialogs(page);
}

export async function resetOnboarding(request: APIRequestContext) {
  const profileRes = await request.get(`${API_URL}/api/profile`);
  const profile = await profileRes.json();
  const data = profile.data || profile || {};
  data.onboarded = false;
  await request.put(`${API_URL}/api/profile`, { data });
}

export async function createResume(request: APIRequestContext, data: Record<string, any> = {}) {
  const res = await request.post(`${API_URL}/api/resumes`, { data });
  const json = await res.json();
  return json.data || json;
}

export async function createJob(request: APIRequestContext, data: Record<string, any> = {}) {
  const res = await request.post(`${API_URL}/api/jobs`, { data });
  const json = await res.json();
  return json.data || json;
}

export async function getResumes(request: APIRequestContext) {
  const res = await request.get(`${API_URL}/api/resumes`);
  const json = await res.json();
  return json.data || json;
}

export async function getJobs(request: APIRequestContext) {
  const res = await request.get(`${API_URL}/api/jobs`);
  const json = await res.json();
  return json.data || json;
}

let _counter = 0;
export function uniqueId(prefix = "test") {
  return `${prefix}-${Date.now()}-${++_counter}`;
}

export async function resetDatabase(request: APIRequestContext) {
  const [jobs, resumes, coverLetters] = await Promise.all([
    request.get(`${API_URL}/api/jobs`).then(r => r.json()).then(j => j.data || j || []),
    request.get(`${API_URL}/api/resumes`).then(r => r.json()).then(j => j.data || j || []),
    request.get(`${API_URL}/api/cover-letters`).then(r => r.json()).then(j => j.data || j || []),
  ]);
  await Promise.all([
    ...(jobs as any[]).map((j: any) => request.delete(`${API_URL}/api/jobs/${j.id}`).catch(() => {})),
    ...(resumes as any[]).map((r: any) => request.delete(`${API_URL}/api/resumes/${r.id}`).catch(() => {})),
    ...(coverLetters as any[]).map((c: any) => request.delete(`${API_URL}/api/cover-letters/${c.id}`).catch(() => {})),
  ]);
  await request.put(`${API_URL}/api/profile`, { data: { onboarded: true } });
  await request.post(`${API_URL}/api/settings`, { data: { active_provider: "", openai_key: "" } });
}
