// The long pages: a contents list that says where you are, jumps that land
// clear of the header, and a first screen that leads somewhere.
import { test, expect } from "./helpers.js";

const RUNS = {
  operators: [{ f: "standard", s: 7, m: 12, p: 58, l: "7 / 12", t: Date.UTC(2026, 11, 20, 12) }],
  "numerical-reasoning": [
    { f: "free", s: 9, m: 12, p: 75, l: "9 / 12", t: Date.UTC(2026, 11, 20, 12) },
    { f: "free", s: 4, m: 12, p: 33, l: "4 / 12", t: Date.UTC(2026, 11, 21, 12) },
  ],
  "reaction-time": [{ f: "standard", s: 0, m: null, p: null, l: "Stopped", t: Date.UTC(2026, 11, 21, 13) }],
};
const withScores = (page) => page.addInitScript((runs) => localStorage.setItem("trackr-practice", JSON.stringify(runs)), RUNS);

/** The foot of whatever is stuck to the top of the window: the header, and the strip of sections on a phone. */
const stuck = (page) =>
  page.evaluate(() => {
    const top = document.querySelector("header.top").getBoundingClientRect().bottom;
    const toc = document.querySelector(".toc")?.getBoundingClientRect();
    return toc && toc.width > innerWidth * 0.9 ? Math.max(top, toc.bottom) : top;
  });

for (const [path, picks] of [["/practice", ["Games and memory", "Speed", "Your progress"]], ["/test-prep", ["Trading firms", "Banks and advisory firms", "Practice by test"]], ["/privacy", ["Your rights", "About this policy", "Questions and complaints"]], ["/terms", ["Acceptable use", "Our responsibility to you"]]]) {
  test(`${path}: its contents mark where you are, and a jump lands just under the header`, async ({ page }) => {
    await page.goto(path);
    const nav = page.locator(".toc, .doc-contents");
    for (const name of picks) {
      const link = nav.getByRole("link", { name, exact: true });
      await link.click();
      await expect(link).toHaveAttribute("aria-current", "true");
      await expect(nav.locator("[aria-current]")).toHaveCount(1);
      const id = (await link.getAttribute("href")).slice(1);
      await expect(page).toHaveURL(new RegExp(`#${id}$`));
      const heading = page.locator(`h2#${id}, #${id} > h2`);
      await expect(async () => {
        const gap = (await heading.boundingBox()).y - (await stuck(page));
        expect(gap).toBeGreaterThan(8);
        expect(gap).toBeLessThan(120);
      }).toPass({ timeout: 5000 });
      await expect(link).toHaveAttribute("aria-current", "true"); // still, once it has landed
    }
    if (path === "/terms") {
      // The last section is too short to reach the top; it's still the one you chose.
      const last = nav.getByRole("link", { name: "Contact", exact: true });
      await last.click();
      await expect(page.locator("h2#contact")).toBeInViewport();
      await expect(last).toHaveAttribute("aria-current", "true");
    }
    // Reading on by hand moves the mark.
    if (path === "/practice") {
      await page.mouse.move(600, 600);
      await page.evaluate(() => (dispatchEvent(new WheelEvent("wheel")), document.getElementById("abstract").scrollIntoView()));
      await expect(nav.locator("[aria-current]")).toHaveText("Abstract and logical");
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
}

test("with reduced motion a jump is a jump", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/practice");
  const y = await page.evaluate(() => {
    document.querySelector('.toc a[href="#progress"]').click();
    return [scrollY, document.documentElement.className];
  });
  expect(y[0]).toBeGreaterThan(2000);
  expect(y[1]).not.toContain("is-gliding");
});

test("someone coming back to /practice sees where they left off, and nothing moves to make room for it", async ({ page, expectAccessible }) => {
  await withScores(page);
  await page.addInitScript(() => {
    window.__moved = 0;
    new PerformanceObserver((l) => l.getEntries().forEach((e) => (window.__moved += e.value))).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto("/practice");
  const back = page.getByRole("region", { name: "Where you left off" });
  // Newest first, with the best of the runs; a game that was only stopped isn't one.
  await expect(back.getByRole("listitem")).toHaveText([/^Numerical reasoning\s*Best 9 \/ 12, 21 Dec$/, /^Operators\s*Best 7 \/ 12, 20 Dec$/]);
  await expect(back.getByRole("link", { name: /^Numerical reasoning/ })).toBeInViewport();
  expect(await page.evaluate(() => window.__moved)).toBeLessThan(0.02);
  await expectAccessible();
  await back.getByRole("link", { name: "See all your scores" }).click();
  await expect(page.getByRole("heading", { name: "Your progress" })).toBeInViewport();
});

test("someone new to /practice isn't shown an empty box", async ({ page, expectAccessible }) => {
  await page.goto("/practice");
  await expect(page.locator("#left-off")).toBeHidden();
  await expect(page.getByLabel("Find your firm or test")).toBeInViewport();
  await expectAccessible();
});

test("a phone shows twelve firms, then the rest; a search or a link looks through them all", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/practice");
  const shown = page.locator(".firm-grid > li:not(.firm-panel):visible");
  await expect(shown).toHaveCount(12);
  await page.getByLabel("Find your firm or test").fill("optiver");
  await expect(shown).toHaveCount(1);
  await page.getByLabel("Find your firm or test").fill("");
  await expect(shown).toHaveCount(12);
  await page.getByRole("button", { name: /^Show all \d+ firms$/ }).click();
  expect(await shown.count()).toBeGreaterThan(40);
  await expect(shown.nth(12).getByRole("button")).toBeFocused();
  await page.goto("/firms");
  await page.goto("/practice#firm-optiver");
  await expect(page.locator("#firm-optiver")).toBeVisible();
});

test("/test-prep: the first screen leads to the search, and a firm's card to its drills", async ({ page }) => {
  await page.goto("/test-prep");
  const start = page.getByRole("link", { name: "Find your firm’s test" });
  await expect(start).toBeInViewport();
  await expect(page.getByRole("link", { name: "Practise with timed drills", exact: true })).toBeInViewport();
  await start.click();
  const box = page.getByLabel("Find a firm or a test");
  await expect(box).toBeFocused();
  await expect(box).toBeInViewport();
  await page.keyboard.type("barclays");
  await expect(page.locator("#barclays")).toBeInViewport();
  await expect(page.locator(".toc li:visible")).toHaveCount(1); // no links to sections with nothing in them
  await page.locator("#barclays").getByRole("link", { name: /^Practise with \d+ timed drills? for Barclays$/ }).click();
  await expect(page.locator("#firm-barclays")).toBeVisible();
});

test("no words sit on the city's lit windows on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [path, box, last] of [["/how-it-works", ".page-top", ".lede"], ["/no-such-page", ".lost", ".lost-links"]]) {
    await page.goto(path);
    const room = await page.locator(box).evaluate((el, sel) => {
      const city = parseFloat(getComputedStyle(el, "::before").backgroundSize.split(" ")[1]);
      return el.getBoundingClientRect().bottom - city - el.querySelector(sel).getBoundingClientRect().bottom;
    }, last);
    expect(room, path).toBeGreaterThanOrEqual(0);
  }
});
