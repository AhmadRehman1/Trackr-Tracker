import { test, expect, FIRM_PAGES, STATIC_PAGES } from "./helpers.js";

for (const path of ["/", "/opportunities", ...STATIC_PAGES, ...FIRM_PAGES]) {
  test(`${path} loads with one heading, its fonts, and no sideways scroll`, async ({ page }) => {
    const res = await page.goto(path);
    expect(res.status()).toBe(200);
    await expect(page).toHaveTitle(/Ahmad's Trackr/);
    await expect(page.locator("h1:visible")).toHaveCount(1);
    expect(await page.evaluate(async () => (await document.fonts.ready, document.fonts.check("15px 'Mona Sans'")))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
}

test("a page that doesn't exist gets the 404 page", async ({ page }) => {
  const res = await page.goto("/no-such-page");
  expect(res.status()).toBe(404);
  await expect(page).toHaveTitle(/Page not found/);
});

test("the live list shows open listings before ones opening later", async ({ page }) => {
  await page.goto("/opportunities");
  // Every type, so the programme that isn't open yet (an insight programme) is in the list too.
  await page.getByRole("button", { name: /^All\b/ }).click();
  const groups = page.getByRole("heading", { level: 2 }).filter({ hasText: /^(Taking applications|Opening later|Closed)/ });
  await expect(groups).toHaveText([/^Taking applications/, /^Opening later/]);
  await expect(page.getByText("Closes in 2 days")).toBeVisible();
});

test("the list opens on spring weeks, with a tab for each type and its count, and firms that open to their programmes", async ({ page }) => {
  await page.goto("/opportunities");
  const tabs = page.locator("#type-chips");
  // Two spring weeks and an insight programme: insight days and programmes are under Spring weeks, with no tab of their own.
  await expect(tabs.getByRole("button", { name: /^Spring weeks 3$/ })).toHaveAttribute("aria-pressed", "true");
  await expect(tabs.getByRole("button", { name: /^Insight/ })).toHaveCount(0);
  await expect(tabs.getByRole("button", { name: /^Events 1$/ })).toBeVisible();
  // Only spring weeks to begin with: the event is a tab away.
  await expect(page.getByText("KPMG", { exact: true })).toHaveCount(0);
  await tabs.getByRole("button", { name: /^Events/ }).click();
  const kpmg = page.getByRole("button", { name: /KPMG/ });
  await expect(kpmg).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("link", { name: /Insight Evening/ })).toBeVisible();
  // A firm folds away and opens again.
  await kpmg.click();
  await expect(page.getByRole("link", { name: /Insight Evening/ })).toHaveCount(0);
  await kpmg.click();
  await expect(page.getByRole("link", { name: /Insight Evening/ })).toBeVisible();
});

test("internships say whether first years can apply, and the list narrows by that, area and kind of firm", async ({ page, viewport }) => {
  await page.goto("/opportunities");
  await page.locator("#type-chips").getByRole("button", { name: /^Internships 3$/ }).click();
  await expect(page.locator("li.card").filter({ hasText: "2027 Summer Analyst Programme" }).getByText("Open to first years")).toBeVisible();
  await expect(page.locator("li.card").filter({ hasText: "2027 Summer Internship" }).getByText("Open to first years")).toHaveCount(0);
  // Details say how we know, and show the tags.
  const lazard = page.locator("li.card").filter({ hasText: "2027 Summer Internship" });
  await lazard.getByRole("button", { name: /^Details/ }).click();
  await expect(lazard.locator(".first-years")).toHaveText("First years can’t apply. The Trackr’s note says: “Open to penultimate-year students.”");
  await expect(lazard.getByRole("button", { name: /^Boutique bank/ })).toBeVisible();

  if (viewport.width < 1024) await page.getByRole("button", { name: /Filters and sort/ }).click();
  await page.getByRole("button", { name: "Open to first years" }).click();
  await expect(page.getByRole("link", { name: /^2027 Summer Analyst Programme/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /2027 Summer Internship/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Open to first years" }).click();

  // Area and firm type, each with its count.
  await expect(page.locator("#area-filter").locator("option", { hasText: "Investment banking (2)" })).toHaveCount(1);
  await page.locator("#firm-filter").selectOption("Bank");
  await expect(page.locator("#summary")).toHaveText("0 listings");
  await page.getByRole("button", { name: "Remove Bank", exact: true }).click();
  await page.locator("#area-filter").selectOption("Investment banking");
  await expect(page.locator("#summary")).toHaveText("2 listings at 2 firms");
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.locator(".picked")).toHaveCount(0);
  await expect(page.locator("#area-filter")).toHaveValue("");

  // Several areas at once: any of them, kept in the address, each taken off by itself.
  const areas = await page.locator("#area-filter option").evaluateAll((all) => all.slice(1).map((o) => o.value));
  const other = areas.find((a) => a !== "Investment banking");
  await page.locator("#area-filter").selectOption("Investment banking");
  await page.locator("#area-filter").selectOption(other);
  await expect(page.locator(".picked button")).toHaveCount(2);
  await expect(page.locator("#area-filter option").first()).toHaveText("Add another");
  await expect(page.locator("#summary")).not.toHaveText("2 listings at 2 firms");
  await expect.poll(() => new URL(page.url()).searchParams.get("area")?.split(",").sort()).toEqual(["Investment banking", other].sort());
  await page.getByRole("button", { name: `Remove ${other}`, exact: true }).click();
  await expect(page.locator("#area-filter")).toBeFocused();
  await expect(page.locator("#summary")).toHaveText("2 listings at 2 firms");
  await page.getByRole("button", { name: "Clear filters" }).click();

  // A search finds tags by their other names.
  await page.locator("#q").fill("M&A");
  await expect(page.getByRole("link", { name: /^2027 Summer Analyst Programme/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Insight Evening/ })).toHaveCount(0);
});

/**
 * What Share copies where there's no share sheet: Chromium's real clipboard.
 * Playwright's WebKit can't be given clipboard access, so there the copy is
 * recorded instead (the app's side is the same).
 */
async function copies(page, context, browserName) {
  if (browserName === "chromium") {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    return () => page.evaluate(() => navigator.clipboard.readText());
  }
  // Safari only copies straight after a tap, so the stand-in notes whether it still counted as one.
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: async (text) => void ((window.__copied = text), (window.__copiedOnTap = navigator.userActivation ? navigator.userActivation.isActive : "unknown")) },
    }),
  );
  return async () => {
    expect(await page.evaluate(() => window.__copiedOnTap), "copied straight after the tap").not.toBe(false);
    return page.evaluate(() => window.__copied);
  };
}

test("a firm's page lists its programmes, and Share copies a link that opens on that listing", async ({ page, context, browserName }) => {
  const copied = await copies(page, context, browserName);
  await page.goto("/opportunities");
  await page.getByRole("link", { name: /Goldman Sachs: tests, dates and every programme/ }).click();
  await expect(page).toHaveURL(/\/firms\/goldman-sachs$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Goldman Sachs spring weeks \d{4}$/);
  await expect(page.getByRole("link", { name: /^Spring Week 2027/ })).toBeVisible();
  // Where there's no share sheet, the link is copied.
  await page.evaluate(() => Object.defineProperty(navigator, "share", { value: undefined }));
  await page.getByRole("button", { name: /^Share Spring Week 2027/ }).click();
  await expect(page.getByRole("button", { name: /^Link copied/ })).toBeVisible();
  const text = await copied();
  expect(text).toMatch(/^Goldman Sachs: Spring Week 2027 \(closes .+\)\. Found on Ahmad’s Trackr: http:\/\/127\.0\.0\.1:\d+\/firms\/goldman-sachs\?l=trackr%3A1$/);
  await page.goto(text.split(" ").at(-1));
  await expect(page.getByRole("heading", { name: "Shared with you" })).toBeVisible();
});

test("Share on a listing in the app copies its link", async ({ page, context, browserName }) => {
  const copied = await copies(page, context, browserName);
  await page.addInitScript(() => Object.defineProperty(navigator, "share", { value: undefined }));
  await page.goto("/opportunities");
  await page.getByRole("button", { name: /^Details about Spring Week 2027/ }).click();
  await page.getByRole("button", { name: /^Share Spring Week 2027/ }).click();
  await expect(page.getByText("Link copied. Paste it into a group chat.")).toBeVisible();
  expect(await copied()).toMatch(/\/firms\/goldman-sachs\?l=trackr%3A1$/);
});

// What phones (an iPhone's Safari, Chrome on Android) do: the share sheet,
// with the listing's own link, from the app and from the firm's page.
test("where there's a share sheet (phones), Share opens it with the listing's link", async ({ page }) => {
  // Phones only open the share sheet straight after a tap: the stand-in notes whether it still counted as one.
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async (data) => void (window.__shared = { ...data, onTap: navigator.userActivation ? navigator.userActivation.isActive : "unknown" }),
    }),
  );
  // The same from the app and from the firm's page (site/public/share.js).
  const shared = {
    title: "Goldman Sachs: Spring Week 2027",
    text: expect.stringMatching(/^Goldman Sachs: Spring Week 2027 \(closes .+\)\. Found on Ahmad’s Trackr:$/),
    url: expect.stringMatching(/\/firms\/goldman-sachs\?l=trackr%3A1$/),
  };
  const sharedOnTap = async () => {
    await expect.poll(() => page.evaluate(() => window.__shared)).toMatchObject(shared);
    expect(await page.evaluate(() => window.__shared.onTap), "shared straight after the tap").not.toBe(false);
  };
  await page.goto("/opportunities");
  await page.getByRole("button", { name: /^Details about Spring Week 2027/ }).click();
  await page.getByRole("button", { name: /^Share Spring Week 2027/ }).click();
  await sharedOnTap();
  await page.goto("/firms/goldman-sachs");
  await page.getByRole("button", { name: /^Share Spring Week 2027/ }).click();
  await sharedOnTap();
});

/** Scrolls so a part of the front page's flight (Flight.jsx) is `q` of the way through its rest (0 to 1). */
const scrollLeg = (page, leg, q) =>
  page.locator(`.leg-${leg}`).evaluate((el, q) => {
    const words = el.firstElementChild;
    scrollTo({ top: el.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(words).top) + q * (el.offsetHeight - words.offsetHeight), behavior: "instant" });
  }, q);

for (const reducedMotion of ["no-preference", "reduce"]) {
  test(`the front page's flight holds each part on screen, forwards and back (${reducedMotion} motion)`, async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.emulateMedia({ reducedMotion });
    await page.goto("/");
    const title = (leg) => page.locator(`.leg-${leg} h2`);
    await expect(title("week")).toHaveText(/ closes? within a week\.$/);
    for (const leg of ["week", "mine", "dawn", "mine", "week"]) {
      for (const q of [0.1, 0.9]) {
        await scrollLeg(page, leg, q);
        await expect(title(leg)).toBeInViewport({ ratio: 1 });
      }
      // The picture fills the screen behind the words, wherever you are.
      const pin = await page.locator(".sky-pin").evaluate((el) => {
        const r = el.getBoundingClientRect();
        return [r.top <= 0, r.bottom >= innerHeight];
      });
      expect(pin).toEqual([true, true]);
    }
    // What it says is on the list: the count matches the link's own filter.
    const n = Number((await title("week").textContent()).replace("One", "1").match(/\d+/)[0]);
    await page.locator(".leg-week .leg-more").click();
    await expect(page).toHaveURL(/type=all&soon=1/);
    await expect(page.getByText(new RegExp(`^${n} listings?( at \\d+ firms)?$`)).first()).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test("the shading at the hero's foot fades away over the flight, so there's no line across the sky", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".flight")).toBeAttached();
  const { gap, above, below, tall } = await page.evaluate(() => {
    const hero = document.querySelector(".hero");
    const flight = document.querySelector(".flight");
    const first = (el, pseudo, at) => getComputedStyle(el, pseudo).backgroundImage.match(/rgba?\([^)]*\)/g).at(at);
    const fade = getComputedStyle(flight, "::before");
    // What the hero ends on: a computer's shading, or a phone's band behind the figures.
    const above = innerWidth >= 960 ? first(hero, "::before", -2) : first(hero.querySelector(".hero-river"), "::before", -1);
    return { gap: flight.getBoundingClientRect().top - hero.getBoundingClientRect().bottom, above, below: [first(flight, "::before", 0), first(flight, "::before", -1)], tall: parseFloat(fade.height) };
  });
  expect(Math.abs(gap)).toBeLessThan(1);
  expect(below).toEqual([above, "rgba(0, 0, 0, 0)"]);
  expect(tall).toBeGreaterThan(150);
});

test("nothing you press on the front page moves as it scrolls into view, so a press is never lost", async ({ page }) => {
  await page.goto("/");
  const links = page.locator("#preview-more, .upcoming-copy a, .landing-end .cta :is(.button, .cta-more)");
  await expect(links).toHaveCount(5);
  for (const link of await links.all()) {
    const moves = await link.evaluate((el) => {
      const names = [];
      for (let n = el; n && n.tagName !== "SECTION"; n = n.parentElement) if (getComputedStyle(n).animationName !== "none") names.push(`${n.className}: ${getComputedStyle(n).animationName}`);
      return names;
    });
    expect(moves).toEqual([]);
  }
});

test("without WebGL the still City stays behind the words", async ({ page }) => {
  await page.addInitScript(() => (HTMLCanvasElement.prototype.getContext = () => null));
  await page.goto("/");
  await scrollLeg(page, "dawn", 0.5);
  await expect(page.locator(".leg-dawn h2")).toBeInViewport();
  await expect(page.locator(".sky-pin canvas.is-on")).toHaveCount(0);
  expect(await page.locator(".sky-pin").evaluate((el) => getComputedStyle(el).backgroundImage)).toMatch(/\/sky\/(winter\/)?city(-phone)?\.webp/);
});

// Snow lies on the City from 1 December to 6 January (src/season.js), by the
// reader's own clock: set here, so these say the same whatever day they run.
const YEAR = new Date().getUTCFullYear();
for (const [day, date, snowy] of [["the last day of November", `${YEAR}-11-30T23:59:00Z`, false], ["Christmas week", `${YEAR}-12-23T09:00:00Z`, true], ["6 January", `${YEAR}-01-06T23:59:00Z`, true], ["7 January", `${YEAR}-01-07T00:00:00Z`, false]]) {
  test(`the City ${snowy ? "is under snow" : "has no snow"} on ${day}`, async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const pictures = [];
    page.on("request", (r) => /\/sky\//.test(r.url()) && pictures.push(new URL(r.url()).pathname));
    await page.clock.setFixedTime(new Date(date));
    // A page with no app on it, a firm's page and the live City: the same answer on each.
    for (const path of ["/faq", "/firms/goldman-sachs", "/"]) {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.classList.contains("is-winter")), path).toBe(snowy);
    }
    await expect(page.locator(".sky-pin canvas.is-on")).toHaveCount(1); // drawn: its shaders work both ways
    expect(pictures.length).toBeGreaterThan(2);
    expect(pictures.filter((p) => p.startsWith("/sky/winter/") !== snowy)).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("the rest of the front page moves with the scroll, both ways, and stays still with reduced motion", async ({ page }) => {
  await page.goto("/");
  const row = page.locator("#preview-list > li").first();
  await row.waitFor();
  const rowOpacity = () => row.evaluate((el) => Number(getComputedStyle(el).opacity));
  // Just below the screen: not there yet. Scrolled into view: in place. Back up: gone again.
  const scrollRowTo = (fromBottom) => row.evaluate((el, fromBottom) => scrollTo(0, el.getBoundingClientRect().top + scrollY - innerHeight + fromBottom), fromBottom);
  await scrollRowTo(-40);
  await expect.poll(rowOpacity).toBeLessThan(0.05);
  await row.evaluate((el) => scrollTo(0, el.getBoundingClientRect().top + scrollY - innerHeight / 2));
  await expect.poll(rowOpacity).toBeGreaterThan(0.99);
  await scrollRowTo(-40);
  await expect.poll(rowOpacity).toBeLessThan(0.05);
  // The headline lifts away as you leave the top.
  const headY = () => page.locator(".hero-head").evaluate((el) => el.getBoundingClientRect().top + scrollY);
  await page.evaluate(() => new Promise((done) => { scrollTo(0, 0); requestAnimationFrame(() => requestAnimationFrame(done)); }));
  const atTop = await headY();
  await page.evaluate(() => scrollTo(0, innerHeight / 2));
  await expect.poll(headY).toBeLessThan(atTop - 10);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(() => scrollTo(0, 0));
  await scrollRowTo(-40);
  await expect.poll(rowOpacity).toBeGreaterThan(0.99);
  await page.evaluate(() => scrollTo(0, innerHeight / 2));
  await expect.poll(headY).toBe(atTop);
});

test("headlines split into words for their reveal still read as one heading", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Spring weeks, internships and placements, in one place." })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Every application, and what it needs next." })).toBeAttached();
  await expect(page.getByRole("heading", { level: 2, name: "New programmes open most weeks between September and March." })).toBeAttached();
  // Once played, every word is in place.
  await expect.poll(() => page.locator("#hero-title .w > span").evaluateAll((spans) => spans.every((s) => /^(none|0px( 0(px|%))?)$/.test(getComputedStyle(s).translate)))).toBe(true);
});

test("sign-up links carry where the visit came from, for the owner's stats", async ({ page }) => {
  // A share link, on a firm page drawn by the Worker (nav.js).
  await page.goto("/firms/goldman-sachs?l=trackr%3A1");
  await expect(page.locator("[data-start]").first()).toHaveAttribute("href", "/signup?from=%2Ffirms%2Fgoldman-sachs&ref=share");
  // Copies of the sign-up page aren't for Google.
  await expect(page.locator("[data-start]").first()).toHaveAttribute("rel", "nofollow");
  // A labelled link to a static page.
  await page.goto("/faq?ref=society");
  await expect(page.locator("[data-start]").first()).toHaveAttribute("href", "/signup?from=%2Ffaq&ref=society");
  // The app's own pages.
  await page.goto("/opportunities?utm_source=tsr");
  await expect(page.locator("a[data-start]").first()).toHaveAttribute("href", "/signup?from=%2Fopportunities&ref=tsr");
  await expect(page.locator("a[data-start]").first()).toHaveAttribute("rel", "nofollow");
});

test("the bot-catching fields are fully hidden, so browsers' autofill leaves them alone", async ({ page }) => {
  // Moved off-screen isn't enough: autofill filled them, and real people were turned away as bots.
  for (const path of ["/", "/signup"]) {
    await page.goto(path);
    const traps = page.locator('input[name="trap"]');
    await expect(traps.first()).toBeAttached();
    for (const trap of await traps.all()) {
      expect(await trap.evaluate((el) => getComputedStyle(el).display), path).toBe("none");
    }
  }
});

test("the practice page shows firms, and a firm opens below its row, one at a time", async ({ page }) => {
  await page.goto("/practice");
  const barclays = page.locator('#firms button[title="Barclays"]');
  const panel = page.locator("#firm-barclays");
  await expect(barclays).toHaveAttribute("aria-expanded", "false");
  await expect(panel).toBeHidden();

  await barclays.click();
  await expect(panel).toBeVisible();
  await expect(barclays).toHaveAttribute("aria-expanded", "true");
  await expect(panel.getByRole("heading", { name: "Barclays" })).toBeVisible();
  await expect(panel.getByRole("link", { name: /Situational judgement/ })).toBeVisible();
  // In the page, after the last tile on Barclays' row, the width of the grid.
  expect(await panel.evaluate((p) => p.previousElementSibling.offsetTop === document.querySelector('#firms button[title="Barclays"]').closest("li").offsetTop)).toBe(true);

  // Another firm closes it; Close shuts that one and goes back to its tile.
  await page.locator('#firms button[title="HSBC"]').click();
  await expect(panel).toBeHidden();
  await expect(page.locator(".firm-panel:not([hidden])")).toHaveCount(1);
  await page.locator("#firm-hsbc").getByRole("button", { name: "Close" }).click();
  await expect(page.locator(".firm-panel:not([hidden])")).toHaveCount(0);
  await expect(page.locator('#firms button[title="HSBC"]')).toBeFocused();

  // Searching narrows the firms; Enter opens the first.
  await page.getByLabel("Find your firm or test").fill("hsbc");
  await expect(page.locator(".firm-grid > li:not(.firm-panel):not([hidden])")).toHaveCount(1);
  await page.getByLabel("Find your firm or test").press("Enter");
  await expect(page.locator("#firm-hsbc")).toBeVisible();

  // A link to one firm opens it.
  await page.goto("/practice#firm-goldman-sachs");
  await expect(page.locator("#firm-goldman-sachs")).toBeVisible();
});
