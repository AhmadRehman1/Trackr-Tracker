// The practice drills in a real browser: sitting one from start to score,
// the clock running out, stopping, and coming back. The answers themselves
// are checked in test/practice-answers.test.js.
import { test, expect } from "./helpers.js";

const start = async (page, path) => {
  await page.clock.install({ time: new Date("2026-12-22T10:00:00Z") });
  await page.goto(path);
  await page.getByRole("button", { name: /^Start/ }).first().click();
};
const line = (page, name) => page.locator(".result-lines div").filter({ has: page.locator("dt", { hasText: new RegExp(`^${name}$`) }) }).locator("dd");
const kept = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("trackr-practice") || "{}"));

test("sit a paper: flag, go back, finish, see the score and the questions again, and find it on the practice page", async ({ page, expectAccessible }) => {
  await start(page, "/practice/numerical-reasoning?format=free");
  const picked = page.locator('.opt[aria-checked="true"]');
  await page.locator(".opt").nth(1).click();
  // Flagging draws the question again: the answer just picked has to survive it.
  await page.getByRole("button", { name: "Flag for later" }).click();
  await expect(picked).toHaveCount(1);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.locator(".opt").first().click();
  await page.getByRole("button", { name: "Question 1, answered, flagged" }).click();
  await expect(picked).toContainText("B");
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await expect(page.getByText("10 questions still unanswered. Finish anyway?")).toBeVisible();
  await page.getByRole("button", { name: "Finish and mark it" }).click();
  await expect(page.locator(".score-main")).toHaveText(/^\d+ \/ 12$/);
  await expect(line(page, "Skipped or blank")).toHaveText("10");

  // A question on a table can't be learned from without the table.
  const again = page.locator(".rv-again").first();
  await again.getByText("See the question again").click();
  await expect(again.getByRole("table")).toBeVisible();
  await expect(again.getByText("Right answer")).toBeVisible();
  await expectAccessible();

  const score = await page.locator(".score-main").textContent();
  await page.goto("/practice");
  const back = page.getByRole("region", { name: "Where you left off" });
  await expect(back.getByRole("link", { name: /^Numerical reasoning/ })).toContainText(`Best ${score}, 22 Dec`);
});

test("an answer picked but not sent still counts when the clock runs out", async ({ page }) => {
  await start(page, "/practice/numerical-reasoning?format=fixed");
  await page.locator(".opt").first().click();
  await page.clock.fastForward(60 * 60 * 1000);
  await expect(page.locator(".score-main")).toBeVisible();
  await expect(line(page, "Skipped or blank")).toHaveText("11");
});

test("a game stopped early, or a paper left blank, isn't kept as a score", async ({ page }) => {
  await start(page, "/practice/reaction-time");
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(page.getByText("stopped early, so this run isn’t kept")).toBeVisible();
  await page.goto("/practice/operators");
  await page.getByRole("button", { name: /^Start/ }).first().click();
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await page.getByRole("button", { name: "Finish and mark it" }).click();
  await expect(page.getByText("nothing answered, so this run isn’t kept")).toBeVisible();
  expect(await kept(page)).toEqual({});
});

test("typing on the calculator doesn't answer the question, and a new sum starts afresh", async ({ page }) => {
  await start(page, "/practice/case-exhibits");
  await page.getByRole("button", { name: "Calculator" }).click();
  await page.keyboard.type("12*4");
  await page.keyboard.press("Enter");
  const screen = page.locator(".calc-screen");
  await expect(screen).toHaveText("48");
  await page.keyboard.type("3");
  await expect(screen).toHaveText("3");
  await expect(page.locator('.opt[aria-checked="true"]')).toHaveCount(0);
  await expect(page.locator(".run-count")).toHaveText("Question 1 of 10");
});

test("the keyboard keeps its place from one question to the next", async ({ page }) => {
  await start(page, "/practice/numerical-reasoning?format=free");
  await page.keyboard.press("b");
  await expect(page.locator('.opt[aria-checked="true"]')).toContainText("B");
  await page.getByRole("button", { name: "Next", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".run-count")).toHaveText("Question 2 of 12");
  await expect(page.getByRole("button", { name: "Next", exact: true })).toBeFocused();
});

test("leaving half way asks first", async ({ page }) => {
  await start(page, "/practice/operators");
  await page.keyboard.press("a");
  const asked = page.waitForEvent("dialog");
  await page.close({ runBeforeUnload: true });
  const dialog = await asked;
  expect(dialog.type()).toBe("beforeunload");
  await dialog.dismiss();
  await expect(page.locator(".run-count")).toHaveText(/^Question \d/);
});

test("the drills' blue looks blue, and the other colour is named as it looks, in both themes", async ({ page }) => {
  for (const [colorScheme, name] of [["light", "black"], ["dark", "white"]]) {
    await page.emulateMedia({ colorScheme });
    await page.goto("/practice/inductive-reasoning");
    await page.getByRole("button", { name: /^Start/ }).first().click();
    const labels = await page.locator(".tile-svg").evaluateAll((s) => s.map((x) => x.getAttribute("aria-label")));
    expect(labels).toHaveLength(9);
    for (const l of labels) expect(l).toMatch(new RegExp(` (${name}|blue) `));
    const blue = await page.evaluate(() => {
      const probe = document.createElement("i");
      probe.style.color = "var(--drill-blue)";
      document.getElementById("drill").append(probe);
      return getComputedStyle(probe).color.match(/\d+/g).map(Number);
    });
    expect(blue[2]).toBeGreaterThan(blue[0] + 90);
    page.once("dialog", (d) => d.accept());
  }
});
