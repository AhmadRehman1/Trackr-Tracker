// The A to Z of firms: finding one, and seeing only what's open now (site/public/firms.js).

import { test, expect } from "./helpers.js";

const rows = (page) => page.locator("#az .az-list li:visible");

test("typing a firm's name or initials puts it under the box, and narrows the A to Z", async ({ page }) => {
  await page.goto("/firms");
  const all = await rows(page).count();
  const box = page.getByLabel("Find a firm");
  await expect(page.getByRole("heading", { name: "Taking applications now" })).toBeVisible();

  for (const q of ["jp morgan", "jpm", "J.P. Mor"]) {
    await box.fill(q);
    const hits = page.getByRole("list", { name: "Matching firms" });
    await expect(hits.getByRole("link").first(), q).toHaveText("J.P. Morgan");
    await expect(hits.getByRole("link").first()).toBeInViewport();
  }
  expect(await rows(page).count()).toBeLessThan(all);
  await expect(page.getByRole("heading", { name: "Taking applications now" })).toBeHidden();

  await box.fill("");
  await expect(rows(page)).toHaveCount(all);
  await expect(page.locator("#firm-hits")).toBeHidden();

  // Enter opens the first one.
  await box.fill("goldman");
  await box.press("Enter");
  await expect(page).toHaveURL(/\/firms\/goldman-sachs$/);
});

test("a name nobody has says so, offers the full list, and clears", async ({ page }) => {
  await page.goto("/firms");
  const all = await rows(page).count();
  await page.getByLabel("Find a firm").fill("zzzz");
  await expect(page.locator("#firm-count")).toHaveText("0 firms");
  await expect(page.getByText("No firm here matches “zzzz”.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Search every programme" })).toHaveAttribute("href", "/opportunities?q=zzzz");
  await page.getByRole("button", { name: "Clear the search" }).click();
  await expect(rows(page)).toHaveCount(all);
  await expect(page.getByLabel("Find a firm")).toBeFocused();
});

test("Open now only leaves the firms taking applications, and turns off again", async ({ page }) => {
  await page.goto("/firms");
  const all = await rows(page).count();
  const only = page.getByRole("button", { name: "Open now only" });
  await only.click();
  await expect(only).toHaveAttribute("aria-pressed", "true");
  const open = await page.locator("#az .az-list li.is-open").count();
  expect(open).toBeGreaterThan(0);
  expect(open).toBeLessThan(all);
  await expect(rows(page)).toHaveCount(open);
  await only.click();
  await expect(rows(page)).toHaveCount(all);
});
