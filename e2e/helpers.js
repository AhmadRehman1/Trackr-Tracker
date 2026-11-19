import { test as base, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { LISTINGS } from "./seed.js";

export { expect };

export const STATIC_PAGES = ["/how-it-works.html", "/faq.html", "/signup.html", "/test-prep.html", "/privacy.html", "/terms.html", "/accessibility.html"];
// Drawn by the Worker from the listings (site/src/firms.js).
export const FIRM_PAGES = ["/firms", "/firms/goldman-sachs", "/firms/goldman-sachs?l=trackr%3A1"];

export const test = base.extend({
  /** Personal-link tokens of the people e2e/seed.js added, by name. */
  tokens: async ({}, use) => use(JSON.parse(process.env.E2E_TOKENS)),

  /** Fails the test on any uncaught error in the page. */
  page: async ({ page }, use) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await use(page);
    expect(errors, "uncaught errors in the page").toEqual([]);
  },

  /**
   * Accessibility violations (WCAG 2.2 AA) on the page as it is now. Retried
   * until the page settles, since a panel fading in has low contrast for a
   * moment; a real problem still fails once the retries run out.
   */
  expectAccessible: async ({ page }, use) => {
    await use(async () => {
      await expect
        .poll(async () => {
          const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
          return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
        }, { timeout: 5_000 })
        .toEqual([]);
    });
  },
});

/** A listing's card in the list, found by its firm. */
export function card(page, company) {
  return page.getByRole("listitem").filter({ has: page.getByText(company, { exact: true }) });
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
