import { defineConfig, devices } from "@playwright/test";
import path from "node:path";

const API_PORT = 3044;
const WEB_PORT = 5199;

const testDataDir = path.resolve(__dirname, ".test-data");

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [
    ["html", { open: "never", outputFolder: "playwright-report" }],
    ["json", { outputFile: "test-results/results.json" }],
    ["list"],
  ],
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  globalSetup: "./tests/support/global-setup.ts",
  projects: [
    {
      name: "chromium-desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "chromium-laptop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 768 } },
      grep: /@smoke/,
    },
    {
      name: "chromium-mobile",
      use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } },
      grep: /@smoke/,
    },
  ],
  webServer: [
    {
      command: `node --import tsx api/src/index.ts`,
      port: API_PORT,
      reuseExistingServer: !process.env.CI,
      env: {
        ...process.env,
        API_PORT: String(API_PORT),
        DATA_DIR: testDataDir,
        HOST: "127.0.0.1",
        NODE_ENV: "test",
      },
      timeout: 15000,
    },
    {
      command: `node ${path.resolve(__dirname, "node_modules/vite/bin/vite.js")} --port ${WEB_PORT} --strictPort`,
      port: WEB_PORT,
      reuseExistingServer: !process.env.CI,
      cwd: path.resolve(__dirname, "web"),
      env: { ...process.env, API_PORT: String(API_PORT) },
      timeout: 15000,
    },
  ],
});
