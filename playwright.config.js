import { defineConfig, devices } from "@playwright/test";

// Browser tests for the tracker website (e2e/). `npm run test:e2e` starts the
// site locally (e2e/server.sh) and adds sample listings (e2e/seed.js).
const isCI = !!process.env.CI;
const port = Number(process.env.E2E_PORT ?? 8788);
const mailPort = Number(process.env.E2E_MAIL_PORT ?? 8790);
const openaiPort = Number(process.env.E2E_OPENAI_PORT ?? 8791);
const baseURL = `http://127.0.0.1:${port}`;
// A Chromium already on the machine (e.g. a sandbox without Playwright's
// own download); CI uses Playwright's.
const chromium = process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {};

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  reporter: isCI ? [["github"], ["html", { open: "never" }]] : [["list"], ["html", { open: "never" }]],
  globalSetup: "./e2e/seed.js",
  // The speed checks and the live-site checks have their own configs
  // (playwright.perf.config.js, playwright.smoke.config.js).
  testIgnore: ["perf.spec.js", "smoke/**"],
  use: {
    baseURL,
    trace: isCI ? "on-first-retry" : "retain-on-failure",
    screenshot: "only-on-failure",
  },
  // The browsers most visitors use: a laptop, a mid-range Android phone and
  // an iPhone. The names match the test people in e2e/seed.js (PROJECTS).
  // `npx playwright test --project android` runs one.
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 }, launchOptions: chromium } },
    // Chrome on Android: a Pixel 7's user agent, touch, pixel density and
    // mobile viewport handling, on a 360 px screen, the narrowest common
    // Android width (a Pixel 7 is 412). That keeps the styles for screens
    // under 380 px (site/public/styles.css) tested, and shows anything that
    // scrolls sideways on a small phone.
    { name: "android", use: { ...devices["Pixel 7"], viewport: { width: 360, height: 780 }, screen: { width: 360, height: 800 }, launchOptions: chromium } },
    // Safari on an iPhone: Playwright's WebKit, the engine iOS Safari uses.
    // About 2.5 times slower than Chromium on CI's machines, so a minute a test.
    { name: "iphone", use: { ...devices["iPhone 13"] }, timeout: 60_000 },
  ],
  webServer: [
    // Where the site's sign-in emails go (a stand-in for Resend), so tests can open them.
    {
      command: "node e2e/fake-mail.js",
      url: `http://127.0.0.1:${mailPort}/`,
      env: { E2E_MAIL_PORT: String(mailPort) },
      reuseExistingServer: !isCI,
    },
    // Where "Find programmes for you" gets its picks (a stand-in for OpenAI).
    {
      command: "node e2e/fake-openai.js",
      url: `http://127.0.0.1:${openaiPort}/`,
      env: { E2E_OPENAI_PORT: String(openaiPort) },
      reuseExistingServer: !isCI,
    },
    {
      command: "./e2e/server.sh",
      url: baseURL,
      env: { E2E_PORT: String(port), E2E_MAIL_PORT: String(mailPort), E2E_OPENAI_PORT: String(openaiPort) },
      reuseExistingServer: !isCI,
      timeout: 180_000,
    },
  ],
});
