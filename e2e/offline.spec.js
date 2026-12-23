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
    // A snowy picture of the City it never loaded gives the same one without the snow.
    const size = (path) => page.evaluate(async (path) => (await (await fetch(path)).blob()).size, path);
    expect(await size("/sky/winter/city-phone.webp")).toBe(await size("/sky/city-phone.webp"));
    await context.setOffline(false);
    expect(consoleErrors.filter((e) => !/Failed to load resource|net::ERR_INTERNET_DISCONNECTED/.test(e)), "errors while offline").toEqual([]);
  });
});

// What happened on 23 December 2026: the day's free database allowance ran out.
test.describe("when the database can't be read", () => {
  // Safari's requests go round the stand-in for /api/me once the service worker is in charge, and it plays no part here.
  test.use({ serviceWorkers: "block" });
  test("when the site can't read its database, your tracker shows your last copy; a device without one is told it's the site", async ({ page, tokens }) => {
    await page.goto(`/#t=${tokens.reader}`);
    await expect(page.getByText(/^Good (morning|afternoon|evening), Tester/)).toBeVisible();
    await expect.poll(() => page.evaluate(() => !!localStorage.getItem("tracker-copy"))).toBe(true);
    await page.route("**/api/me", (route) => route.fulfill({ status: 500, json: { error: "Something went wrong" } }));
    await page.reload();
    await expect(page.getByText("The site is having trouble: showing your last copy")).toBeVisible();
    await expect(page.getByRole("button", { name: /Goldman Sachs/ }).first()).toBeVisible();

    await page.evaluate(() => localStorage.removeItem("tracker-copy"));
    await page.goto("/faq");
    await page.evaluate(() => localStorage.removeItem("tracker-copy"));
    await page.goto("/");
    await expect(page.getByText("The site is having trouble. Your applications are safe, so try again later.")).toBeVisible();
    expect(await page.evaluate(() => !!localStorage.getItem("tracker-token")), "still signed in").toBe(true);
  });
});

// Someone with a tracker who opens the list is sent on to it at "/". The
// page they're leaving shouldn't start setting up offline mode: the browser
// cancels it as the page goes (Safari reports that as an error), and "/"
// sets it up anyway.
test("offline mode is set up on the page someone stays on, not one sending them on", async ({ page, tokens }) => {
  // Every page in this tab notes where it asked for the service worker (kept across the move).
  await page.addInitScript(() => {
    const sw = navigator.serviceWorker;
    if (!sw) return;
    const register = sw.register.bind(sw);
    sw.register = (...args) => {
      sessionStorage.setItem("registered", JSON.stringify([...JSON.parse(sessionStorage.getItem("registered") ?? "[]"), location.pathname]));
      return register(...args);
    };
  });
  await page.goto(`/opportunities#t=${tokens.reader}`);
  await expect(page).toHaveURL(/127\.0\.0\.1:\d+\/(#.*)?$/);
  await expect(page.getByText(/^Good (morning|afternoon|evening), Tester/)).toBeVisible();
  await expect.poll(() => page.evaluate(() => JSON.parse(sessionStorage.getItem("registered") ?? "[]"))).toEqual(["/"]);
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
