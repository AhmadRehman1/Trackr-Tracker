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
  // Every type, so the programme that isn't open yet (an insight programme) is in the list too.
  await page.getByRole("button", { name: /^All\b/ }).click();
  const groups = page.getByRole("heading", { level: 2 }).filter({ hasText: /^(Taking applications|Opening later|Closed)/ });
  await expect(groups).toHaveText([/^Taking applications/, /^Opening later/]);
  await expect(page.getByText("Closes in 2 days")).toBeVisible();
});

test("the list opens on spring weeks, with a tab for each type and its count, and firms that open to their programmes", async ({ page }) => {
  await page.goto("/opportunities");
  const tabs = page.locator("#type-chips");
  await expect(tabs.getByRole("button", { name: /^Spring weeks 2$/ })).toHaveAttribute("aria-pressed", "true");
  await expect(tabs.getByRole("button", { name: /^Events 1$/ })).toBeVisible();
  // Only spring weeks to begin with: the event is a tab away.
  await expect(page.getByText("KPMG", { exact: true })).toHaveCount(0);
  await tabs.getByRole("button", { name: /^Events/ }).click();
  const kpmg = page.getByRole("button", { name: /KPMG/ });
  await expect(kpmg).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("link", { name: /Insight Evening/ })).toBeVisible();
  // A firm folds away and opens again.
  await kpmg.click();
  await expect(page.getByRole("link", { name: /Insight Evening/ })).toHaveCount(0);
  await kpmg.click();
  await expect(page.getByRole("link", { name: /Insight Evening/ })).toBeVisible();
});
