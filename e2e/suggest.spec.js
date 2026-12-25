import { test, expect } from "./helpers.js";

// "Find programmes for you": the button under the list's search and the
// panel it opens down the right-hand side (a sheet on phones). The local site has no Workers AI (deploy.sh
// adds it), so answers come from the question's own words: the model's side
// is tested in test/suggest.test.js.

const launcherOf = (page) => page.locator("#assistant-launcher");

/** The panel, opened from the button under the search, with focus in its question box. */
async function openPanel(page, path = "/opportunities") {
  await page.goto(path);
  await launcherOf(page).click();
  const panel = page.getByRole("dialog", { name: "Find programmes for you" });
  await expect(panel).toBeVisible();
  await expect(panel.getByLabel("What are you looking for?")).toBeFocused();
  return panel;
}

test("the button under the search opens the panel; Esc and Close put it away and focus goes back", async ({ page }) => {
  await page.goto("/opportunities");
  await expect(launcherOf(page)).toHaveAccessibleName(/^Find programmes for you/);
  const panel = await openPanel(page);
  await expect(launcherOf(page)).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(launcherOf(page)).toBeFocused();
  await launcherOf(page).click();
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: /^Close/ }).click();
  await expect(panel).toBeHidden();
  await expect(launcherOf(page)).toBeFocused();
});

test("a visitor describes what they want and gets picks from the list, each saying why", async ({ page, expectAccessible }) => {
  const panel = await openPanel(page);
  // Starts on the first-year programmes; the others are a tap away.
  await expect(panel.getByRole("button", { name: "Spring weeks, insight and events" })).toHaveAttribute("aria-pressed", "true");
  await expect(panel.getByRole("button", { name: "Internships" })).toHaveAttribute("aria-pressed", "false");
  await expect(panel.getByRole("link", { name: "Privacy policy" })).toHaveAttribute("href", "/privacy#sharing");

  await panel.getByLabel("What are you looking for?").fill("Something at Goldman, please");
  await panel.getByRole("button", { name: "Suggest programmes" }).click();
  const found = panel.getByRole("heading", { name: /^1 pick for “Something at Goldman, please”/ });
  await expect(found).toBeVisible();
  // The answer's heading takes focus, and a screen reader hears one line about it.
  await expect(found).toBeFocused();
  await expect(panel.getByRole("status")).toHaveText("1 programme found");
  await expect(panel.getByText("from 4 programmes on today’s list")).toBeVisible();
  const pick = panel.getByRole("listitem").filter({ hasText: "Goldman Sachs" });
  await expect(pick.getByRole("link", { name: /^Spring Week 2027/ })).toBeVisible();
  await expect(pick.getByText("You asked about Goldman Sachs.")).toBeVisible();
  await expect(pick.getByText("Why it fits")).toBeVisible();
  await expectAccessible();

  // It's an ordinary card: mark it, and it's on your applications.
  await pick.getByLabel("Status").selectOption("applied");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("tab", { name: /My applications\s*1/ })).toBeVisible();

  // Closing keeps the answer; Clear takes it away.
  await launcherOf(page).click();
  await expect(panel.getByRole("heading", { name: /^1 pick for/ })).toBeVisible();
  await panel.getByRole("button", { name: "Clear suggestions" }).click();
  await expect(panel.getByRole("heading", { name: /^1 pick for/ })).toHaveCount(0);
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
  // The answer's heading takes the focus just after it shows: clearing the box before then can miss it.
  await expect(panel.getByRole("heading", { name: /^1 pick for “Goldman”/ })).toBeFocused();
  // Asking with nothing written says what to write.
  await panel.getByLabel("What are you looking for?").fill("");
  await panel.getByRole("button", { name: "Suggest programmes" }).click();
  await expect(panel.getByText(/Say what you’re looking for first/)).toBeVisible();
});

test("the button is on the list and in your tracker, not floating over the front page; the menu's link opens the panel", async ({ page, tokens }) => {
  await page.goto("/");
  await expect(page.locator("#hero-title")).toBeVisible();
  await expect(launcherOf(page)).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Find programmes for you" })).toHaveCount(0);
  // Product → Find programmes for you: the list, with the panel open.
  await page.goto("/opportunities#find");
  await expect(page.getByRole("dialog", { name: "Find programmes for you" })).toBeVisible();
  await expect(page).toHaveURL(/\/opportunities$/);
  await page.goto(`/#t=${tokens.reader}`);
  await expect(page.getByText(/^Good (morning|afternoon|evening), Tester/)).toBeVisible();
  await expect(launcherOf(page)).toBeVisible();
});
