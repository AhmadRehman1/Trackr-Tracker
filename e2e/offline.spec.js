import { readFileSync } from "node:fs";
import { test, expect } from "./helpers.js";

// The service worker (site/public/sw.js) keeps the site's own files on the
// phone, so the tracker still opens with no signal.
const sw = readFileSync(new URL("../site/public/sw.js", import.meta.url), "utf8");
const SHELL = JSON.parse(/const SHELL = (\[[^\]]*\]);/.exec(sw)[1]);

test.describe("offline", () => {
  // Playwright's WebKit can't be taken offline with a service worker in
  // charge; an iPhone is checked by hand instead (QA-REPORT.md).
  test.skip(({ browserName }) => browserName !== "chromium", "service workers offline: Chromium only");

  test("the list still opens with no signal, once it has been visited", async ({ page, context }) => {
    // The console's errors too: offline, a file the page needs that isn't kept shows up there.
    const consoleErrors = [];
    page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
    await page.goto("/opportunities");
    await page.evaluate(() => navigator.serviceWorker.ready);
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    await expect(page.getByRole("button", { name: /Goldman Sachs/ })).toBeVisible();

    await context.setOffline(true);
    await page.reload();
    await expect(page.locator("h1:visible")).toHaveCount(1);
    // The listings it last had, not an empty list.
    await expect(page.getByRole("button", { name: /Goldman Sachs/ })).toBeVisible();
    // An information page it kept opens too.
    await page.goto("/faq");
    await expect(page.locator("h1:visible")).toHaveCount(1);
    await context.setOffline(false);
    expect(consoleErrors.filter((e) => !/Failed to load resource|net::ERR_INTERNET_DISCONNECTED/.test(e)), "errors while offline").toEqual([]);
  });
});

test.describe("the service worker's files", () => {
  // Plain requests, the same whatever the browser: once is enough.
  test.beforeEach(({}, testInfo) => test.skip(testInfo.project.name !== "desktop", "once, on desktop"));

  // One that's missing makes the whole install fail (cache.addAll), so the
  // site silently never works offline.
  test("every file it keeps exists", async ({ request }) => {
    expect(SHELL.length).toBeGreaterThan(10);
    for (const path of SHELL) {
      const res = await request.get(path);
      expect(res.status(), path).toBe(200);
    }
  });

  // The scripts, styles and fonts the pages it keeps load, so they look
  // and work the same offline (the app's own build files, /assets/, are kept as they load).
  test("every file the pages it keeps load is kept too", async ({ request }) => {
    const pages = SHELL.filter((p) => !/\.\w+$/.test(p));
    const missing = new Set();
    for (const path of pages) {
      const html = await (await request.get(path)).text();
      for (const [, file] of html.matchAll(/<(?:script[^>]*\ssrc|link[^>]*\srel="(?:stylesheet|preload)"[^>]*\shref)="(\/[^"?#]+)"/g)) {
        if (!file.startsWith("/assets/") && !SHELL.includes(file)) missing.add(`${file} (on ${path})`);
      }
    }
    expect([...missing]).toEqual([]);
  });
});
