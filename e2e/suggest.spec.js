import { test, expect } from "./helpers.js";

// "Find programmes for you" on the live list, against the stand-in for
// OpenAI (e2e/fake-openai.js), which picks the listings that share a word
// with the question.

/** The panel, with its form open (on phones it folds behind a button). */
async function openPanel(page) {
  await page.goto("/opportunities");
  const panel = page.locator("#suggest");
  await expect(panel.getByRole("heading", { name: "Find programmes for you" })).toBeVisible();
  const toggle = panel.locator("button[aria-controls='suggest-form']");
  if (await toggle.isVisible()) {
    await expect(toggle).toHaveText("Describe what you want");
    await toggle.click();
    await expect(toggle).toHaveText("Hide");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
  }
  return panel;
}

test("a visitor describes what they want and gets picks from the list, each saying why", async ({ page, expectAccessible }) => {
  const panel = await openPanel(page);
  const box = panel.getByLabel("What are you looking for?");
  await expect(box).toBeVisible();
  // Starts on the first-year programmes; the others are a tap away.
  await expect(panel.getByRole("button", { name: "Spring weeks, insight and events" })).toHaveAttribute("aria-pressed", "true");
  await expect(panel.getByRole("button", { name: "Internships" })).toHaveAttribute("aria-pressed", "false");
  await expect(panel.getByText(/sent to OpenAI/)).toBeVisible();

  await box.fill("Something at Goldman, please");
  await panel.getByRole("button", { name: "Suggest programmes" }).click();
  await expect(panel.getByText(/^1 pick for “Something at Goldman, please”/)).toBeVisible();
  await expect(panel.getByText("from 4 programmes on today’s list")).toBeVisible();
  const pick = panel.getByRole("listitem").filter({ hasText: "Goldman Sachs" });
  await expect(pick.getByRole("link", { name: /Spring Week 2027/ })).toBeVisible();
  await expect(pick.getByText("You asked about goldman, and this is one.")).toBeVisible();
  await expect(pick.getByText("Why it fits")).toBeVisible();
  await expectAccessible();

  // It's an ordinary card: mark it, and it's on your applications.
  await pick.getByLabel("Status").selectOption("applied");
  await expect(page.getByRole("tab", { name: /My applications\s*1/ })).toBeVisible();

  // Switching tabs and back keeps the picks; Clear takes them away.
  await page.getByRole("tab", { name: /My applications/ }).click();
  await page.getByRole("tab", { name: /Opportunities/ }).click();
  await expect(panel.getByText(/^1 pick for/)).toBeVisible();
  await panel.getByRole("button", { name: "Clear suggestions" }).click();
  await expect(panel.getByText(/^1 pick for/)).toHaveCount(0);
  await expect(panel.getByLabel("What are you looking for?")).toHaveValue("");
});

test("nothing fits: it says so, and offers to try different words", async ({ page }) => {
  const panel = await openPanel(page);
  const box = panel.getByLabel("What are you looking for?");
  await box.fill("nothing like this exists");
  await box.press("Enter");
  await expect(panel.getByText("Nothing on today’s list fits “nothing like this exists”.")).toBeVisible();
  await expect(panel.getByText("Nothing on the list is close to that.")).toBeVisible();
  await panel.getByRole("button", { name: "Try different words" }).click();
  await expect(box).toBeFocused();
});

test("when suggestions fail, the person is told and can try again", async ({ page }) => {
  const panel = await openPanel(page);
  await panel.getByLabel("What are you looking for?").fill("make it fail");
  await panel.getByRole("button", { name: "Suggest programmes" }).click();
  await expect(panel.getByText("Couldn’t get suggestions just now. Try again in a minute.")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Try again" })).toBeVisible();
  // Asking with nothing written says what to write.
  await panel.getByLabel("What are you looking for?").fill("");
  await panel.getByRole("button", { name: "Suggest programmes" }).click();
  await expect(panel.getByText(/Say what you’re looking for first/)).toBeVisible();
});
