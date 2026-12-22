import { test, expect } from "./helpers.js";

// Saved searches (Browse.jsx, site/src/worker.js). The emails are test/saved.test.js.

test("a search is saved, opens again from the list, and goes with an Undo", async ({ page, tokens, expectAccessible }, testInfo) => {
  await page.goto(`/#t=${tokens[`saved1-${testInfo.project.name}`]}`);
  await expect(page.locator("#q")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save this search" })).toHaveCount(0); // nothing to save yet
  await page.locator("#q").fill("goldman");
  await page.getByRole("button", { name: "Save this search" }).click();
  await expect(page.getByText("Search saved", { exact: true })).toBeVisible();
  const saved = page.getByRole("region", { name: "Saved searches" });
  await expect(saved.getByRole("button", { name: /^“goldman”/ })).toBeVisible();
  await expectAccessible();

  // Still there next time, and it puts the search back.
  await page.goto("/opportunities");
  await expect(page.locator("#q")).toHaveValue("");
  await saved.getByRole("button", { name: /^“goldman”/ }).click();
  await expect(page.locator("#q")).toHaveValue("goldman");

  await saved.getByRole("button", { name: /^Remove “goldman”/ }).click();
  await expect(saved).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(saved.getByRole("button", { name: /^“goldman”/ })).toBeVisible();
});

test("a visitor isn't offered it: there's no email to send", async ({ page }) => {
  await page.goto("/opportunities?q=goldman&type=all");
  await expect(page.getByText("Clear filters", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Save this search" })).toHaveCount(0);
});
