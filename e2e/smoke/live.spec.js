import { test as base, expect } from "../helpers.js";

// The live website, as a visitor gets it (playwright.smoke.config.js).
// Read only: a page may load anything from its own site, but nothing else
// (Cloudflare's analytics script would count this as a visit) and nothing
// but GET (so no form is ever sent, and no one is signed up or emailed).
// Never the admin API, and no secrets: these run from GitHub after each
// deploy and every morning.

// Fewer than this on /opportunities means the listings didn't load or
// mostly vanished (the site had about 1,460 in November 2026).
export const MIN_LISTINGS = 200;

const test = base.extend({
  context: async ({ context, baseURL }, use) => {
    const site = new URL(baseURL).origin;
    await context.route("**/*", (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const allowed = url.origin === site && ["GET", "HEAD"].includes(req.method()) && !url.pathname.startsWith("/api/admin") && !url.pathname.startsWith("/cdn-cgi/");
      return allowed ? route.continue() : route.abort("blockedbyclient");
    });
    await use(context);
  },
});

/** The page, checked for what every page needs: it loaded, its security headers, one heading. */
async function open(page, path) {
  const res = await page.goto(path);
  expect(res.status(), `${path} should load`).toBe(200);
  expect(res.headers()["content-security-policy"] ?? "", `${path} should send the Content-Security-Policy`).toContain("default-src 'self'");
  await expect(page.locator("h1:visible"), `${path} should have one heading`).toHaveCount(1);
  return res;
}

for (const path of ["/", "/spring-weeks", "/law-vacation-schemes", "/firms", "/firms/goldman-sachs", "/faq", "/how-it-works", "/signup"]) {
  test(`${path} is up, with its security headers and one heading`, async ({ page }) => {
    await open(page, path);
    // At most the page's width (less where a scrollbar takes up room).
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), "nothing scrolls sideways").toBeLessThanOrEqual(0);
  });
}

test(`/opportunities lists at least ${MIN_LISTINGS} programmes, for search engines and in the app`, async ({ page }) => {
  const res = await open(page, "/opportunities");
  // The plain HTML search engines read: one <li> per listing.
  const html = await res.text();
  const plain = /<ul class="seo-list">([\s\S]*?)<\/ul>/g;
  const items = [...html.matchAll(plain)].reduce((n, [, list]) => n + (list.match(/<li>/g) ?? []).length, 0);
  expect(items, "listings in the plain HTML").toBeGreaterThanOrEqual(MIN_LISTINGS);
  // The app, drawn from the same listings: the All tab counts them.
  const all = page.locator('#type-chips [data-type="all"] .count');
  await expect(all).toBeVisible();
  expect(Number((await all.textContent()).replace(/\D/g, "")), "listings in the app").toBeGreaterThanOrEqual(MIN_LISTINGS);
  await expect(page.locator("li.firm-group").first()).toBeVisible();
});

test("a page that doesn't exist gets the 404 page", async ({ page }) => {
  const res = await page.goto("/no-such-page-trackr-smoke");
  expect(res.status()).toBe(404);
  await expect(page).toHaveTitle(/Page not found/);
});
