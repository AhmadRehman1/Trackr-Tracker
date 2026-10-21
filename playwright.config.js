import { defineConfig, devices } from "@playwright/test";

// Browser tests for the tracker website (e2e/). `npm run test:e2e` starts the
// site locally (e2e/server.sh) and adds sample listings (e2e/seed.js).
const isCI = !!process.env.CI;
const port = Number(process.env.E2E_PORT ?? 8788);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  reporter: isCI ? [["github"], ["html", { open: "never" }]] : [["list"], ["html", { open: "never" }]],
  globalSetup: "./e2e/seed.js",
  use: {
    baseURL,
    trace: isCI ? "on-first-retry" : "retain-on-failure",
    screenshot: "only-on-failure",
    // A browser already on the machine (e.g. a sandbox without Playwright's
    // own download); CI uses Playwright's.
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 } } },
    { name: "phone", use: { ...devices["Desktop Chrome"], viewport: { width: 375, height: 812 }, hasTouch: true } },
  ],
  webServer: {
    command: "./e2e/server.sh",
    url: baseURL,
    env: { E2E_PORT: String(port) },
    reuseExistingServer: !isCI,
    timeout: 180_000,
  },
});
