import { defineConfig, devices } from "@playwright/test";

// Read-only checks of the live website (e2e/smoke/), run after every deploy
// and each morning by .github/workflows/smoke.yml. No local site, no sample
// data: they look at whatever SMOKE_URL serves (the live site by default),
// never send a form or touch the admin API, and block the analytics script
// so they aren't counted as visitors.
// Run: SMOKE_URL=https://ahmadstrackr.me npx playwright test -c playwright.smoke.config.js
const isCI = !!process.env.CI;
const baseURL = (process.env.SMOKE_URL || "https://ahmadstrackr.me").replace(/\/+$/, "");

export default defineConfig({
  testDir: "./e2e/smoke",
  fullyParallel: true,
  forbidOnly: isCI,
  // The site may be mid-deploy: two more tries before it counts as down.
  retries: 2,
  reporter: isCI ? [["github"], ["list"]] : [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    // The service worker would keep copies and fetch around the checks' request blocking.
    serviceWorkers: "block",
  },
  // Each browser's own user agent with "trackr-smoke" added, so the site's
  // logs show these as this check, not a visitor.
  projects: [
    { name: "live-desktop", use: { ...devices["Desktop Chrome"], userAgent: `${devices["Desktop Chrome"].userAgent} trackr-smoke` } },
    { name: "live-android", use: { ...devices["Pixel 7"], userAgent: `${devices["Pixel 7"].userAgent} trackr-smoke` } },
  ],
});
