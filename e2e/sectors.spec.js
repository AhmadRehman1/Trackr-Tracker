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

test("a list that isn't yours says it's not in your emails, and one tap adds it", async ({ page, request, tokens }, testInfo) => {
  const token = tokens[`sectors-add-${testInfo.project.name}`];
  await page.goto(`/#t=${token}`);
  await expect(page.locator("#cards")).toContainText("Goldman Sachs");
  await expect(page.locator("#list-add")).toHaveCount(0);
  await tabs(page).getByRole("button", { name: "UK Law" }).click();
  await expect(page.locator("#list-add")).toContainText("UK Law isn’t one of your lists, so it’s not in your emails.");
  await page.getByRole("button", { name: "Add UK Law" }).click();
  await expect(page.getByText("Added UK Law to your lists.")).toBeVisible();
  await expect(page.locator("#list-add")).toHaveCount(0);
  await expect.poll(async () => (await savedTracker(request, token)).me.sectors).toEqual(["finance", "law"]);
});

test("the morning email's link opens Settings at your lists, once", async ({ page, request, tokens }, testInfo) => {
  const token = tokens[`sectors-link-${testInfo.project.name}`];
  await page.goto(`/#t=${token}&lists=1`);
  const group = page.locator("#set-sectors");
  await expect(group.getByRole("checkbox", { name: /^UK Finance/ })).toBeFocused();
  await expect(group).toBeInViewport();
  await group.getByRole("checkbox", { name: /^UK Tech/ }).check();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect.poll(async () => (await savedTracker(request, token)).me.sectors).toEqual(["finance", "tech"]);
  // Coming back later is just your tracker.
  await page.reload();
  await expect(page.locator("#cards")).toContainText("Goldman Sachs");
  await expect(page.locator("#settings")).toHaveCount(0);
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
