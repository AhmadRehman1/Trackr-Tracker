import { test, expect } from "./helpers.js";

// Finding your place in a long list (site/app/src/components/Finder.jsx):
// the bar under the header on phones, the rail beside the list on wide
// screens, and the list staying where you are when a firm opens or closes,
// a filter changes, or you come back to the page.

const day = (days) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const listing = (key, company, over) => ({ key, company, title: `Programme ${key}`, url: "https://example.com/", kind: "Spring week", deadline: null, eventDate: null, details: null, active: true, tags: [], ...over });

// 60 firms: 20 closing next week (the first with a dozen programmes), 20 closing in three, 20 that open later.
const LISTINGS = [
  ...Array.from({ length: 12 }, (_, i) => listing(`big-${i}`, "Aardvark Capital", { deadline: day(9) })),
  ...Array.from({ length: 19 }, (_, i) => listing(`a${i}`, `Bank ${String(i).padStart(2, "0")}`, { deadline: day(10), kind: i % 2 ? "Placement" : "Spring week" })),
  ...Array.from({ length: 20 }, (_, i) => listing(`b${i}`, `Fund ${String(i).padStart(2, "0")}`, { deadline: day(24) })),
  ...Array.from({ length: 20 }, (_, i) => listing(`c${i}`, `Later ${String(i).padStart(2, "0")}`, { details: "Not open yet", opening: { opens: day(60), lastYear: null } })),
];

// The routes below stand in for the server, so nothing may answer for them.
test.use({ serviceWorkers: "block" });

test.beforeEach(async ({ page }) => {
  // The page without the listings the server put in it, so the app asks for these.
  await page.route(/\/opportunities(\?|$)/, async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, body: (await res.text()).replace(/<script[^>]*id="boot-data"[\s\S]*?<\/script>/, "") });
  });
  await page.route("**/api/demo", (route) => route.fulfill({ json: { listings: LISTINGS, statuses: [], firstUpload: null, lastChecked: null } }));
  // These firms aren't on the server, so their pages are one that is. A cut-down page made up here
  // set off the browser's own crossfade error now and then, which no real page does.
  await page.route(/\/firms\/bank/, async (route) => route.fulfill({ response: await route.fetch({ url: new URL("/firms/goldman-sachs", route.request().url()).toString() }) }));
});

const firm = (page, name) => page.locator("li.firm-group").filter({ has: page.getByText(name, { exact: true }) });
const topOf = (locator) => locator.evaluate((el) => Math.round(el.getBoundingClientRect().top));
const scrollTo = (page, locator, from) => locator.evaluate((el, from) => window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - from, behavior: "instant" }), from);

async function openList(page, search = "?type=all") {
  await page.goto(`/opportunities${search}`);
  await page.getByRole("button", { name: /^Show all \d+ firms$/ }).click();
  await expect(page.locator("li.firm-group")).toHaveCount(40);
  // The rows' entrance is over.
  await page.waitForTimeout(1000);
}

test("section headings say how many programmes are at that stage, and at how many firms", async ({ page }) => {
  await openList(page);
  await expect(page.locator(".group-head").first()).toHaveText("Taking applications51 programmes at 40 firms");
  await expect(page.locator("#summary")).toHaveText("71 listings at 60 firms");
});

test("on a phone a bar stays with you: where you are, search, type and filters", async ({ page, viewport, expectAccessible }) => {
  test.skip(viewport.width >= 1024, "the filters stay beside the list on wide screens");
  await openList(page);
  const bar = page.locator(".list-bar");
  await page.evaluate(() => scrollTo(0, 0));
  await expect(bar).toBeHidden();
  await scrollTo(page, firm(page, "Bank 10"), 200);
  await expect(bar).toBeVisible();
  await expect(page.locator("#bar-places")).toContainText("Taking applications");
  await expectAccessible();

  // Searched from where you are: the matches start under the bar, and the keyboard's still in the box.
  await page.locator("#bar-search").click();
  const box = bar.getByLabel("Search the list");
  await expect(box).toBeFocused();
  await page.keyboard.type("Fund 07");
  await expect(page.locator("li.firm-group")).toHaveCount(1);
  await expect(box).toBeFocused();
  await expect(firm(page, "Fund 07")).toBeInViewport();
  await bar.getByRole("button", { name: "Clear search" }).click();
  await expect(page.locator("li.firm-group")).toHaveCount(40);

  // Another type: from its top.
  await scrollTo(page, firm(page, "Bank 10"), 200);
  await bar.getByLabel("Type").selectOption("placements");
  await expect(page.locator("li.firm-group").first()).toBeInViewport();
  await expect(bar).toBeVisible();
  // Even with the types a few pixels under the header: at the list's top they end right at its foot, and
  // which side of it they land on is down to the browser's rounding.
  await page.evaluate(() => scrollBy({ top: document.getElementById("type-chips").getBoundingClientRect().bottom - document.querySelector(".top").offsetHeight - 6, behavior: "instant" }));
  await page.waitForTimeout(400);
  await expect(bar).toBeVisible();
  await bar.getByLabel("Type").selectOption("all");

  // Filters open under the bar, and say what they'd show.
  await scrollTo(page, firm(page, "Bank 10"), 200);
  await bar.getByRole("button", { name: /^Filters/ }).click();
  await page.getByRole("button", { name: "Open now" }).click();
  await expect(page.getByRole("button", { name: "Show 51 listings" })).toBeInViewport();
  await expectAccessible();
  await page.getByRole("button", { name: "Show 51 listings" }).click();
  await expect(page.locator(".panel-foot")).toHaveCount(0);
  await expect(bar.getByRole("button", { name: /^Filters 1/ })).toBeVisible();
  // Esc closes it, back on its button.
  await bar.getByRole("button", { name: /^Filters/ }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator("#bar-filters")).toBeFocused();
});

test("the rail counts the firms in each stretch of the list, goes there, and says where you are", async ({ page, viewport, expectAccessible }) => {
  await openList(page);
  await scrollTo(page, firm(page, "Bank 03"), 300);
  if (viewport.width < 1200) await page.locator("#bar-places").click();
  const rail = page.locator("#list-rail");
  await expect(rail.locator(".mark-n")).toHaveText(["20 firms", "20 firms", "20 firms"]);
  await expect(rail.locator(".mark").first()).toHaveAttribute("aria-current", "true");
  await expectAccessible();
  // Further than what's drawn so far.
  await rail.getByRole("button").nth(2).click();
  await expect(firm(page, "Later 00")).toBeInViewport();
  await expect(firm(page, "Later 00").getByRole("button").first()).toBeFocused();
  await expect(rail.locator(".mark").nth(2)).toHaveAttribute("aria-current", "true");
  await expect(firm(page, "Later 00")).toContainText(/Opens \d/);
});

test("opening a firm, and closing it from further down, leaves it where it is", async ({ page, viewport }) => {
  await openList(page);
  const big = firm(page, "Aardvark Capital");
  const head = big.locator(".firm-head");
  await scrollTo(page, big, 300);
  const before = await topOf(head);
  await head.getByRole("button").click();
  await expect(big.locator("li.card")).toHaveCount(12);
  expect(Math.abs((await topOf(head)) - before)).toBeLessThanOrEqual(1);
  // Inside it, its name holds under the header.
  await scrollTo(page, big.locator("li.card").nth(8), viewport.height / 2);
  await expect(head).toBeInViewport();
  const held = await topOf(head);
  await head.getByRole("button").click();
  await expect(big.locator("li.card")).toHaveCount(0);
  expect(Math.abs((await topOf(head)) - held)).toBeLessThanOrEqual(1);
});

test("Back from a firm's page comes back to the same place, with the same firms open", async ({ page }) => {
  await openList(page);
  await scrollTo(page, firm(page, "Bank 15"), 400);
  await firm(page, "Bank 15").getByRole("button").first().click();
  const link = firm(page, "Bank 15").getByRole("link", { name: /tests, dates/ });
  await expect(link).toBeVisible();
  const before = await topOf(firm(page, "Bank 15"));
  await link.click();
  await expect(page.getByRole("heading", { level: 1, name: /^Goldman Sachs/ })).toBeVisible();
  await page.goBack();
  await expect(link).toBeVisible();
  await expect.poll(async () => Math.abs((await topOf(firm(page, "Bank 15"))) - before)).toBeLessThanOrEqual(1);
});

test("after a row's status changes and it leaves, the keyboard carries on from the next one", async ({ page }) => {
  await openList(page);
  const big = firm(page, "Aardvark Capital");
  await big.getByRole("button").first().click();
  await big.getByLabel("Status").first().focus();
  await big.getByLabel("Status").first().selectOption("applied");
  await expect(big.locator("li.card")).toHaveCount(11);
  await expect(big.locator("li.card").first().getByRole("link").first()).toBeFocused();
});

test("scrolling moves nothing but the page, and nothing you tab to is under the header", async ({ page }) => {
  await page.addInitScript(() => {
    window.__shift = 0;
    new PerformanceObserver((list) => list.getEntries().forEach((e) => (window.__shift += e.hadRecentInput ? 0 : e.value))).observe({ type: "layout-shift", buffered: true });
  });
  await openList(page);
  await page.evaluate(() => ((window.__shift = 0), scrollTo(0, 0)));
  for (let i = 0; i < 25; i++) {
    await page.evaluate(() => scrollBy({ top: 160, behavior: "instant" }));
    await page.waitForTimeout(30);
  }
  expect(await page.evaluate(() => window.__shift)).toBeLessThan(0.01);
  // Backwards from here, each firm's button in turn.
  await firm(page, "Fund 05").getByRole("button").first().focus();
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Shift+Tab");
    // Asked until it's so: Safari scrolls to what has the focus a moment after giving it, not in the same step as Chrome does.
    await expect
      .poll(() =>
        page.evaluate(() => {
          const el = document.activeElement;
          const r = el.getBoundingClientRect();
          const on = document.elementFromPoint(r.left + 24, r.top + 4);
          return el.contains(on) ? null : `${el.textContent.trim()} under ${on?.className}`;
        }),
      )
      .toBeNull();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});

test("a search with no results says so and clears; so does a stage with nothing in it", async ({ page, viewport }) => {
  await openList(page);
  await page.locator("#q").fill("zzzz");
  await expect(page.getByText("Nothing matches “zzzz”.")).toBeInViewport();
  await page.locator("#cards").getByRole("button", { name: "Clear search" }).click();
  await expect(page.locator("#q")).toHaveValue("");
  if (viewport.width < 1024) await page.getByRole("button", { name: "Filters and sort" }).click();
  await page.locator("#status-filter").selectOption("active");
  await expect(page.getByText("Nothing in progress here.")).toBeVisible();
  await page.getByRole("button", { name: "Show programmes to do" }).click();
  await expect(page.locator("li.firm-group").first()).toBeVisible();
});

test("on a phone, Esc closes the filters even when it's pressed the moment they open", async ({ page, viewport }) => {
  test.skip(viewport.width >= 1024, "the filters stay beside the list on wide screens");
  await openList(page);
  await scrollTo(page, firm(page, "Bank 10"), 200);
  await expect(page.locator(".list-bar")).toBeVisible();
  // As soon as the page says they're open, before anything else can run.
  await page.evaluate(
    () =>
      new Promise((done) => {
        const button = document.getElementById("bar-filters");
        new MutationObserver((_, watch) => {
          watch.disconnect();
          document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
          done();
        }).observe(button, { attributeFilter: ["aria-expanded"] });
        button.focus();
        button.click();
      }),
  );
  await expect(page.locator("#bar-filters")).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("#bar-filters")).toBeFocused();
});
