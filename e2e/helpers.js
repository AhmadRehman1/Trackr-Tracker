import { test as base, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { LISTINGS } from "./seed.js";

export { expect };

export const STATIC_PAGES = ["/how-it-works.html", "/whats-new.html", "/faq.html", "/signup.html", "/test-prep.html", "/privacy.html", "/terms.html", "/accessibility.html"];
// Drawn by the Worker from the listings (site/src/firms.js).
export const FIRM_PAGES = ["/closing", "/firms", "/firms/goldman-sachs", "/firms/goldman-sachs?l=trackr%3A1"];

export const test = base.extend({
  /** Personal-link tokens of the people e2e/seed.js added, by name. */
  tokens: async ({}, use) => use(JSON.parse(process.env.E2E_TOKENS)),

  /**
   * Fails the test on any uncaught error in the page, and on anything the
   * Content Security Policy (site/public/_headers) blocked: an inline script
   * or style, or a file from another site, that works in development but
   * not for visitors.
   */
  page: async ({ page }, use) => {
    const errors = [];
    const blocked = [];
    page.on("pageerror", (e) => errors.push(e.message));
    // The browser's own report of each violation, from every page the test opens.
    await page.exposeFunction("__cspViolation", (v) => blocked.push(v));
    await page.addInitScript(() =>
      addEventListener("securitypolicyviolation", (e) => window.__cspViolation(`${e.effectiveDirective} blocked ${e.blockedURI || "inline"} on ${location.pathname}`)),
    );
    // And the console's, in case the page was gone before the event arrived.
    page.on("console", (m) => /Content Security Policy/i.test(m.text()) && blocked.push(m.text()));
    await use(page);
    expect(errors, "uncaught errors in the page").toEqual([]);
    expect(blocked, "blocked by the Content Security Policy").toEqual([]);
  },

  /**
   * Accessibility violations (WCAG 2.2 AA) on the page as it is now. Retried
   * until the page settles, since a panel fading in has low contrast for a
   * moment; a real problem still fails once the retries run out. 15 seconds,
   * as one scan in WebKit on CI's machines can take more than 5.
   */
  expectAccessible: async ({ page }, use) => {
    await use(async () => {
      await expect
        .poll(async () => {
          const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
          return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
        }, { timeout: 15_000 })
        .toEqual([]);
    });
  },
});

/** A listing's card in the list, found by its firm. */
export function card(page, company) {
  return page.getByRole("listitem").filter({ has: page.getByText(company, { exact: true }) });
}

/**
 * Someone new, opening their link for the first time: setting up asks their
 * year first; this skips it, onto their tracker.
 */
export async function skipSetup(page) {
  await expect(page.getByRole("heading", { name: /What year are you in\?/ })).toBeVisible();
  await page.getByRole("button", { name: "Skip for now" }).click();
  await expect(page.getByRole("tab", { name: /My applications/ })).toBeVisible();
}

/** The tracker the server has saved for someone, as /api/me returns it. */
export async function savedTracker(request, token) {
  const res = await request.get("/api/me", { headers: { Authorization: `Bearer ${token}` } });
  expect(res.ok()).toBe(true);
  return res.json();
}

/**
 * The personal-link token of this test's own person (e2e/seed.js), with
 * their tracker cleared first, so a retry or a repeat starts afresh.
 */
export async function freshTracker(request, token) {
  for (const { key } of LISTINGS) {
    const res = await request.put(`/api/progress/${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { status: "not_started", note: "" },
    });
    expect(res.ok()).toBe(true);
  }
  return token;
}
