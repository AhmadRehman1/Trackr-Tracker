import { test, expect } from "./helpers.js";

// "Find programmes for you" on the live list. The local site has no Workers
// AI (deploy.sh adds it), so it matches on the question's own words: the
// model's side is tested in test/suggest.test.js.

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
  await expect(panel.getByText(/An AI model on Cloudflare/)).toBeVisible();

  await box.fill("Something at Goldman, please");
  await panel.getByRole("button", { name: "Suggest programmes" }).click();
  await expect(panel.getByText(/^1 pick for “Something at Goldman, please”/)).toBeVisible();
  await expect(panel.getByText("from 4 programmes on today’s list")).toBeVisible();
  const pick = panel.getByRole("listitem").filter({ hasText: "Goldman Sachs" });
  await expect(pick.getByRole("link", { name: /Spring Week 2027/ })).toBeVisible();
  await expect(pick.getByText("You asked about Goldman Sachs.")).toBeVisible();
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
  await expect(panel.getByText(/Try a broader area/)).toBeVisible();
  await panel.getByRole("button", { name: "Try different words" }).click();
  await expect(box).toBeFocused();
});

test("when the site can't be reached, the person is told and can try again", async ({ page }) => {
  const panel = await openPanel(page);
  // The page's own fetch fails for this one request, as it does with no
  // signal. (Playwright's request interception doesn't behave the same in
  // WebKit: see offline.spec.js.)
  await page.evaluate(() => {
    const real = window.fetch;
    window.fetch = (url, init) => {
      if (String(url).includes("/api/suggest")) {
        window.fetch = real;
        return Promise.reject(new TypeError("Load failed"));
      }
      return real(url, init);
    };
  });
  await panel.getByLabel("What are you looking for?").fill("Goldman");
  await panel.getByRole("button", { name: "Suggest programmes" }).click();
  await expect(panel.getByText("Couldn’t reach the site. Check your connection and try again.")).toBeVisible();
  // Back online: asking again works.
  await panel.getByRole("button", { name: "Try again" }).click();
  await expect(panel.getByText(/^1 pick for “Goldman”/)).toBeVisible();
  // Asking with nothing written says what to write.
  await panel.getByLabel("What are you looking for?").fill("");
  await panel.getByRole("button", { name: "Suggest programmes" }).click();
  await expect(panel.getByText(/Say what you’re looking for first/)).toBeVisible();
});
