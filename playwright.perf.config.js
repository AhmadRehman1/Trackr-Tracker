import { defineConfig, devices } from "@playwright/test";

// Speed checks with a full-size list (e2e/perf.spec.js): 2,200 listings
// (e2e/seed-large.js) on an emulated mid-range Android phone with its CPU
// slowed down. Its own port and database (site/.wrangler/perf), so it never
// mixes with the main tests' four sample listings.
// Run: npx playwright test -c playwright.perf.config.js
const isCI = !!process.env.CI;
const port = Number(process.env.PERF_PORT ?? 8798);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./e2e",
  testMatch: "perf.spec.js",
  // One at a time: timings taken side by side would slow each other down.
  workers: 1,
  fullyParallel: false,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [["github"], ["list"]] : [["list"]],
  globalSetup: "./e2e/seed-large.js",
  use: {
    baseURL,
    trace: "retain-on-failure",
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  },
  projects: [{ name: "android-slow", use: { ...devices["Pixel 7"] } }],
  webServer: {
    command: "./e2e/server.sh",
    url: baseURL,
    env: { E2E_PORT: String(port), E2E_PERSIST: ".wrangler/perf", PERF_PORT: String(port) },
    reuseExistingServer: !isCI,
    timeout: 180_000,
  },
});
