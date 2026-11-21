import { test, expect, card, freshTracker, savedTracker } from "./helpers.js";

test("a status change is saved to the server and still there after a reload", async ({ page, request, tokens }, testInfo) => {
  const token = await freshTracker(request, tokens[`status-${testInfo.project.name}`]);
  await page.goto(`/opportunities#t=${token}`);
  await card(page, "Goldman Sachs").getByLabel("Status").selectOption("applied");

  await expect.poll(async () => (await savedTracker(request, token)).progress["trackr:1"]?.status).toBe("applied");
  await page.reload();
  await page.getByRole("tab", { name: /^My applications/ }).click();
  await expect(card(page, "Goldman Sachs").getByLabel("Status")).toHaveValue("applied");
});

test("a note is saved to the server", async ({ page, request, tokens }, testInfo) => {
  const token = await freshTracker(request, tokens[`note-${testInfo.project.name}`]);
  await page.goto(`/opportunities#t=${token}`);
  await page.locator("#type-chips").getByRole("button", { name: /^Events/ }).click();
  const kpmg = card(page, "KPMG");
  await kpmg.getByRole("button", { name: /^Details/ }).click();
  await kpmg.getByRole("button", { name: "Add note" }).click();
  await expect(kpmg.getByLabel("Notes")).toBeFocused();
  await kpmg.getByLabel("Notes").fill("Bring a printed CV");

  await expect.poll(async () => (await savedTracker(request, token)).progress["targetjobs:event-3"]?.note).toBe("Bring a printed CV");
});

test("without a tracker, marking something applied is kept on this device", async ({ page }) => {
  await page.goto("/opportunities");
  await card(page, "J.P. Morgan").getByLabel("Status").selectOption("applied");
  await expect(card(page, "J.P. Morgan").getByLabel("Status")).toHaveValue("applied");

  await page.reload();
  await page.getByRole("tab", { name: /^My applications/ }).click();
  await expect(card(page, "J.P. Morgan").getByLabel("Status")).toHaveValue("applied");
});

test("search narrows the list", async ({ page }) => {
  await page.goto("/opportunities");
  await expect(page.getByRole("listitem").filter({ hasText: "Goldman Sachs" })).toHaveCount(1);
  await page.getByPlaceholder("Search listings").fill("kpmg");
  await expect(card(page, "KPMG")).toHaveCount(1);
  await expect(page.getByRole("listitem").filter({ hasText: "Goldman Sachs" })).toHaveCount(0);
});

test("a wrong personal link shows nobody's tracker", async ({ page }) => {
  await page.goto("/opportunities#t=not-a-real-token");
  // It falls back to the front page, where anyone can look.
  await expect(page.getByRole("link", { name: "Get started" }).first()).toBeVisible();
  await expect(page.getByText(/^Hi Tester/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Settings" })).toHaveCount(0);
});

test("a row's details stay open when the list is drawn again", async ({ page }) => {
  await page.goto("/opportunities");
  await page.locator("#type-chips").getByRole("button", { name: /^Events/ }).click();
  const kpmg = card(page, "KPMG");
  await kpmg.getByRole("button", { name: /^Details/ }).click();
  await expect(kpmg.getByRole("button", { name: "Add note" })).toBeVisible();
  // Another tab and back draws the whole list again from scratch.
  await page.getByRole("tab", { name: /^My applications/ }).click();
  await page.getByRole("tab", { name: /^Opportunities/ }).click();
  await expect(kpmg.getByRole("button", { name: /^Less/ })).toBeVisible();
  await expect(kpmg.getByRole("button", { name: "Add note" })).toBeVisible();
});
