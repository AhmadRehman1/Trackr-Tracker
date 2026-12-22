// Test preparation: finding a firm, or every firm that uses a test (site/public/prep.js).

import { test, expect } from "./helpers.js";

const cards = (page) => page.locator(".prep-card:visible");
const firms = (page) => page.locator(".prep-card[id]:visible");

test("a firm is found by name, however it's typed", async ({ page }) => {
  await page.goto("/test-prep");
  const all = await cards(page).count();
  const box = page.getByLabel("Find a firm or a test");
  for (const q of ["jp morgan", "jpmorgan", "J.P. Mor"]) {
    await box.fill(q);
    await expect(firms(page), q).toHaveCount(1);
    await expect(page.locator("#j-p-morgan"), q).toBeInViewport();
  }
  await expect(page.locator("#prep-count")).toHaveText("1 firm");
  await box.fill("");
  await expect(cards(page)).toHaveCount(all);
});

test("a test's button shows every firm that uses it, as many as it says, and turns off again", async ({ page }) => {
  await page.goto("/test-prep");
  const all = await cards(page).count();
  for (const chip of await page.locator("#prep-common button").all()) {
    const [, name, n] = (await chip.innerText()).match(/^(.+?)\s+(\d+)$/s);
    await chip.click();
    await expect(chip).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".prep-card[id]:visible .tests", { hasText: name }), name).toHaveCount(Number(n));
    await chip.click();
    await expect(chip).toHaveAttribute("aria-pressed", "false");
  }
  await expect(cards(page)).toHaveCount(all);
});

test("a search that finds nothing says so and clears", async ({ page }) => {
  await page.goto("/test-prep");
  const all = await cards(page).count();
  await page.getByLabel("Find a firm or a test").fill("zzzz");
  await expect(page.getByText("Nothing here matches “zzzz”.")).toBeVisible();
  await page.getByRole("button", { name: "Clear the search" }).click();
  await expect(cards(page)).toHaveCount(all);
  await expect(page.getByLabel("Find a firm or a test")).toBeFocused();
});
