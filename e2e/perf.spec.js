import { test, expect } from "@playwright/test";
import { gzipSync } from "node:zlib";
import { AxeBuilder } from "@axe-core/playwright";
import { COUNT } from "./seed-large.js";

// How fast the list is with a full-size list (e2e/seed-large.js) on an
// emulated mid-range Android phone, its CPU slowed 4 times (about a
// mid-range phone against a laptop). Run by playwright.perf.config.js.
//
// Each is timed several times and the middle one counts, so one slow moment on a
// busy machine doesn't fail it. The budgets are the slowest of those middle
// timings in the first runs, locally and on CI (QA-REPORT.md, Speed budgets),
// plus a quarter, rounded up, with the first listing capped at 3 seconds. A
// change that makes the list noticeably slower fails here; raise a budget
// only for a slowdown that's worth it, and say so in QA-REPORT.md.
// PERF_BUDGET_FIRST and PERF_BUDGET_SEARCH override them (Infinity: report only).
export const CPU_SLOWDOWN = Number(process.env.PERF_CPU_SLOWDOWN ?? 4);
export const BUDGET_MS = {
  // Slowest middle timing 2,887 ms (CI), plus a quarter, is over the cap: 3,000.
  firstListing: Number(process.env.PERF_BUDGET_FIRST ?? 3000),
  // Slowest middle timing 108 ms (CI), plus a quarter: 135.
  search: Number(process.env.PERF_BUDGET_SEARCH ?? 150),
};
// Five of each: CI's machines vary, a first visit by up to half again.
const RUNS = { firstListing: 5, search: 5 };

// The first firm (folded) or listing the app draws: the plain HTML that
// comes first for search engines is a different list (ul.seo-list).
const FIRST = "li.firm-group, li.card:not(.skeleton)";

/** A page on the slowed phone that notes when the app first draws a listing. */
async function slowPage(page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU_SLOWDOWN });
  await page.addInitScript((first) => {
    new MutationObserver((_, observer) => {
      if (!document.querySelector(first)) return;
      observer.disconnect();
      requestAnimationFrame(() => (window.__firstListing = performance.now()));
    }).observe(document, { childList: true, subtree: true });
  }, FIRST);
  page.on("pageerror", (e) => {
    throw e;
  });
  return page;
}

test.beforeEach(({ page }) => slowPage(page));

const middle = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

function report(testInfo, name, value, budget, unit = "ms", runs = []) {
  const text = `${Math.round(value)} ${unit}${budget == null ? "" : ` (budget ${budget} ${unit})`}${runs.length ? `, runs: ${runs.map(Math.round).join(", ")}` : ""}`;
  testInfo.annotations.push({ type: name, description: text });
  console.log(`${name}: ${text}`);
}

test(`with ${COUNT} listings, the first one shows within budget`, async ({ page, browser }, testInfo) => {
  const res = await page.goto("/opportunities");
  // The page carries the whole list (as plain HTML and as the app's data);
  // gzipped is about what a phone downloads.
  const body = await res.body();
  report(testInfo, "page size", body.length / 1024, null, "KB");
  report(testInfo, "page size gzipped", gzipSync(body).length / 1024, null, "KB");
  await expect(page.locator("#type-chips").getByRole("button", { name: /^All\b/ })).toHaveText(new RegExp(`^All ${COUNT.toLocaleString("en-GB")}$|^All ${COUNT}$`));
  // Left, so it isn't still drawing (slowed) while the next ones are timed.
  await page.goto("about:blank");
  // A first visit each time: a new browser profile, nothing kept from before.
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, baseURL } = testInfo.project.use;
  const runs = [];
  const waits = [];
  for (let i = 0; i < RUNS.firstListing; i++) {
    const context = await browser.newContext({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, baseURL });
    const fresh = await slowPage(await context.newPage());
    await fresh.goto("/opportunities");
    await fresh.waitForFunction(() => window.__firstListing);
    // From the page's first byte: the phone's own work (reading the page,
    // starting the app, drawing). The wait before it is the local test
    // server building the page, nothing like Cloudflare's, so it's only reported.
    const { first, server } = await fresh.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0];
      return { first: window.__firstListing - nav.responseStart, server: nav.responseStart };
    });
    runs.push(first);
    waits.push(server);
    await context.close();
  }
  const ms = middle(runs);
  report(testInfo, "test server's wait", middle(waits), null, "ms", waits);
  report(testInfo, "first listing", ms, BUDGET_MS.firstListing, "ms", runs);
  expect(ms).toBeLessThan(BUDGET_MS.firstListing);
});

test(`with all ${COUNT} listings showing, search narrows the list within budget`, async ({ page }, testInfo) => {
  await page.goto("/opportunities");
  await page.locator("#type-chips").getByRole("button", { name: /^All\b/ }).click();
  // The whole list (a batch of 40 firms drawn), not the visitor's preview of a dozen.
  await page.getByRole("button", { name: /^Show all \d+ firms$/ }).click();
  await expect.poll(() => page.locator("li.firm-group").count()).toBeGreaterThanOrEqual(40);
  // Typed in one go, timed in the page until only that firm is left in the
  // list; then cleared (not timed) for the next go.
  const search = (q) =>
    page.evaluate(async (q) => {
      const input = document.getElementById("q");
      const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      const start = performance.now();
      setValue.call(input, q);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await new Promise((done, fail) => {
        const check = () => {
          const firms = [...document.querySelectorAll("li.firm-group .firm")].map((f) => f.textContent);
          if (q ? firms.length && firms.every((f) => f.includes(q)) : firms.length >= 40) done();
          else if (performance.now() - start > 20_000) fail(new Error(`still showing ${firms.length} firms`));
          else requestAnimationFrame(check);
        };
        requestAnimationFrame(check);
      });
      return performance.now() - start;
    }, q);
  const runs = [];
  for (let i = 0; i < RUNS.search; i++) {
    runs.push(await search("Goldman Sachs"));
    await search("");
  }
  const ms = middle(runs);
  report(testInfo, "search", ms, BUDGET_MS.search, "ms", runs);
  expect(ms).toBeLessThan(BUDGET_MS.search);
});

test(`with all ${COUNT} listings showing, nothing scrolls sideways and there are no accessibility violations`, async ({ page }) => {
  await page.goto("/opportunities");
  await page.locator("#type-chips").getByRole("button", { name: /^All\b/ }).click();
  await expect(page.locator("li.firm-group").first()).toBeVisible();
  // A visitor sees a dozen firms first; then the whole list, a batch at a
  // time as they scroll down.
  await page.getByRole("button", { name: /^Show all \d+ firms$/ }).click();
  await expect.poll(() => page.locator("li.firm-group").count()).toBeGreaterThanOrEqual(40);
  await page.locator("li.show-all").scrollIntoViewIfNeeded();
  await expect.poll(() => page.locator("li.firm-group").count()).toBeGreaterThanOrEqual(80);
  await page.evaluate(() => scrollTo(0, 0));
  // A firm opened, so its programmes are checked too.
  await page.locator("li.firm-group .firm-head button").first().click();
  await expect(page.locator("li.card:not(.skeleton)").first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  await expect
    .poll(async () => {
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
    }, { timeout: 15_000 })
    .toEqual([]);
});
