import { test, expect, STATIC_PAGES } from "./helpers.js";

for (const path of ["/", "/opportunities", ...STATIC_PAGES]) {
  test(`${path} loads with one heading, its fonts, and no sideways scroll`, async ({ page }) => {
    const res = await page.goto(path);
    expect(res.status()).toBe(200);
    await expect(page).toHaveTitle(/Ahmad's Trackr/);
    await expect(page.locator("h1:visible")).toHaveCount(1);
    expect(await page.evaluate(async () => (await document.fonts.ready, document.fonts.check("15px 'Schibsted Grotesk'")))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
}

test("a page that doesn't exist gets the 404 page", async ({ page }) => {
  const res = await page.goto("/no-such-page");
  expect(res.status()).toBe(404);
  await expect(page).toHaveTitle(/Page not found/);
});

test("the live list shows open listings before ones opening later", async ({ page }) => {
  await page.goto("/opportunities");
  const groups = page.getByRole("heading", { level: 2 }).filter({ hasText: /^(Taking applications|Opening later|Closed)/ });
  await expect(groups).toHaveText([/^Taking applications/, /^Opening later/]);
  await expect(page.getByText("Closes in 2 days")).toBeVisible();
});
