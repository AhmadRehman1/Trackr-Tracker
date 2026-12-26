import { test, expect, savedTracker } from "./helpers.js";

// UK Finance, UK Tech, UK Law and UK Engineering: the row above the list's
// types (Browse.jsx, SectorTabs), and Settings.

const tabs = (page) => page.locator("#sector-tabs");

test("someone who joined before there were four is on UK Finance, and can look at the others", async ({ page, tokens }, testInfo) => {
  await page.goto(`/#t=${tokens[`sectors-${testInfo.project.name}`]}`);
  await expect(tabs(page).getByRole("button", { name: "UK Finance" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#cards")).toContainText("Goldman Sachs");
  await expect(page.locator("#cards")).not.toContainText("Forsters");
  await tabs(page).getByRole("button", { name: "UK Law" }).click();
  // Law has no spring weeks here, so it opens on what it has.
  await expect(page.locator("#cards")).toContainText("Forsters");
  await expect(page.locator(".type-tab[aria-pressed='true']")).toHaveAttribute("data-type", "internships");
  await expect(page).toHaveURL(/sector=law/);
  await tabs(page).getByRole("button", { name: "UK Finance" }).click();
  await expect(page.locator("#cards")).toContainText("Goldman Sachs");
  await expect(page).not.toHaveURL(/sector=/);
});

test("Settings changes whose lists they are, and needs at least one", async ({ page, request, tokens }, testInfo) => {
  const token = tokens[`sectors-set-${testInfo.project.name}`];
  await page.goto(`/#t=${token}`);
  await page.locator("#gear").click();
  const group = page.locator("#set-sectors");
  await expect(group.getByRole("checkbox", { name: /^UK Finance/ })).toBeChecked();
  await group.getByRole("checkbox", { name: /^UK Finance/ }).uncheck();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Pick at least one list.")).toBeVisible();
  await group.getByRole("checkbox", { name: /^UK Engineering/ }).check();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect.poll(async () => (await savedTracker(request, token)).me.sectors).toEqual(["engineering"]);
  await expect(page.locator("#cards")).toContainText("Lubrizol");
});

test("a visitor sees all four, and a link can open one", async ({ page }) => {
  await page.goto("/opportunities?type=all");
  await expect(tabs(page).getByRole("button", { name: "Every list" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#cards")).toContainText("Forsters");
  await expect(page.locator("#cards")).toContainText("Goldman Sachs");
  await page.goto("/opportunities?sector=engineering");
  await expect(page.locator("#cards")).toContainText("Lubrizol");
  await expect(page.locator("#cards")).not.toContainText("Goldman Sachs");
});
