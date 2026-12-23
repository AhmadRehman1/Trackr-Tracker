import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { breadcrumbs, firmBody, firmMeta, firmsOf, inTemplate } from "../site/src/firms.js";
import { test, expect } from "./helpers.js";
import { day } from "./seed.js";

// The firm pages' tower and the A to Z's tools (site/public/firms.js). The
// seed has one or two programmes a firm, so these tests draw a bigger firm
// with the Worker's own code and answer the page's request with it.

const L = (n, kind, title, rest = {}) => ({ key: `tower:${n}`, company: "Goldman Sachs", title, kind, url: `https://example.com/${n}`, ...rest });
const PROGRAMMES = [
  L(1, "Spring week", "Spring Insight Week", { deadline: day(3) }),
  ...["Audit", "Bonds", "Credit", "Deals"].map((t, i) => L(i + 2, "Summer internship", `${t} Summer Analyst`, { deadline: day(20 + i) })),
  ...["Equity", "Funds", "Gilts"].map((t, i) => L(i + 6, "Summer internship", `${t} Summer Analyst`)),
  L(9, "Placement", "Industrial Placement", { details: "Not open yet" }),
];

async function bigFirm(page, listings = PROGRAMMES, sharedKey = null) {
  const firm = firmsOf(listings).firms.get("goldman-sachs");
  const faq = readFileSync(new URL("../site/public/faq.html", import.meta.url), "utf8");
  const html = inTemplate(faq, { ...firmMeta(firm), url: "https://example.com/", body: firmBody(firm, { sharedKey }), ld: breadcrumbs("https://example.com", firm), script: "/firms.js" });
  // The page's own headers, so the Content Security Policy still applies.
  await page.route("**/firms/goldman-sachs*", async (route) => route.fulfill({ response: await route.fetch(), body: html }));
  await page.goto("/firms/goldman-sachs");
}

test("a firm's tower has a floor for each programme, lit as it is on the list, and none of it is in the way of a keyboard or screen reader", async ({ page }) => {
  await bigFirm(page);
  const floors = page.locator("a.floor");
  await expect(floors).toHaveCount(9);
  await expect(page.locator("a.floor.is-hot")).toHaveCount(1);
  await expect(page.locator("a.floor.is-lit")).toHaveCount(4);
  await expect(page.locator("a.floor.is-dim")).toHaveCount(4);
  // Every floor leads to a row, and each row to one floor.
  expect(await floors.evaluateAll((all) => all.every((f) => document.querySelectorAll(`[id="${f.getAttribute("href").slice(1)}"]`).length === 1))).toBe(true);
  // From the top down, it's the list's own order.
  const down = await page.evaluate(() => [...document.querySelectorAll(".firm-row[id]")].map((r) => document.querySelector(`a.floor[href="#${r.id}"]`).getBoundingClientRect().top));
  expect(down).toEqual([...down].sort((a, b) => a - b));
  // Its row's link, and no second one from the tower (its "Remind me before it closes" names it too).
  await expect(page.getByRole("link", { name: "Bonds Summer Analyst" }).and(page.locator(":not(.follow-toggle)"))).toHaveCount(1);
  expect(await page.locator(".firm-tower a").evaluateAll((all) => all.every((a) => a.getAttribute("tabindex") === "-1" && a.closest("[aria-hidden=true]")))).toBe(true);
});

test("a programme with no closing date can be followed in case it gets one", async ({ page }) => {
  await bigFirm(page);
  const row = page.locator(".firm-row").filter({ hasText: "Equity Summer Analyst" });
  await expect(row.getByRole("link", { name: /^Remind me if it gets a closing date/ })).toHaveAttribute("href", "/signup?from=%2Ffirms%2Fgoldman-sachs&follow=tower%3A6&closes=date");

  // With a tracker on this device it's a button, and follows straight away.
  await page.evaluate(() => localStorage.setItem("tracker-token", "someone"));
  await page.route("**/api/me/follows", (route) => route.fulfill({ json: { follows: [] } }));
  const saved = [];
  await page.route("**/api/progress/**", (route) => (saved.push([decodeURIComponent(route.request().url().split("/").pop()), route.request().postDataJSON()]), route.fulfill({ json: {} })));
  await page.reload();
  const button = row.locator(".follow-toggle");
  await expect(button).toHaveText(/^Remind me if it gets a closing date/);
  await button.click();
  await expect(button).toHaveText(/^We’ll remind you if it gets a closing date/);
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await button.click();
  await expect(button).toHaveText(/^Remind me if it gets a closing date/);
  expect(saved).toEqual([["tower:6", { follow: true }], ["tower:6", { follow: false }]]);
});

test("the headline and the figures stay clear of the tower", async ({ page }) => {
  await bigFirm(page);
  const overlaps = await page.evaluate(() => {
    const floors = [...document.querySelectorAll("a.floor")].map((f) => f.getBoundingClientRect());
    const range = document.createRange();
    return ["h1", ".firm-intro .lede", ".firm-intro .button-row", ".head-figures", ".tower-key"].filter((s) => {
      range.selectNodeContents(document.querySelector(s));
      return [...range.getClientRects()].some((t) => floors.some((f) => t.left < f.right && t.right > f.left && t.top < f.bottom && t.bottom > f.top));
    });
  });
  expect(overlaps).toEqual([]);
});

test("pointing at a floor names its programme and marks its row", async ({ page, isMobile }) => {
  await bigFirm(page);
  const label = page.locator(".tower-tag a");
  await expect(label).toContainText("Spring Insight Week"); // the next to close
  await expect(label).toContainText(/Closes \d+ \w+ \d{4}/);
  const floor = page.locator('a.floor[href="#l-tower-4"]');
  if (isMobile) {
    // A finger can't point: the first tap names the floor, and doesn't leave.
    await floor.tap();
    await expect(page).toHaveURL(/goldman-sachs$/);
  } else await floor.hover();
  await expect(label).toContainText("Credit Summer Analyst");
  await expect(page.locator("#l-tower-4")).toHaveClass(/is-at/);
  if (isMobile) await label.tap();
  else await floor.click();
  await expect(page).toHaveURL(/#l-tower-4$/);
  await expect(page.locator("#l-tower-4")).toBeInViewport();
});

test("the small tower beside the list keeps your place as you read down", async ({ page }) => {
  await bigFirm(page);
  const rail = page.locator(".firm-rail");
  await expect(rail).not.toHaveClass(/is-on/);
  for (const [row, i] of [["#l-tower-3", 2], ["#l-tower-8", 7]]) {
    await page.locator(row).evaluate((r) => scrollBy({ top: r.getBoundingClientRect().top - innerHeight * 0.4, behavior: "instant" }));
    await expect(rail).toHaveClass(/is-on/);
    await expect(rail.locator("i").nth(i)).toHaveClass(/is-at/);
    await expect(rail.locator("i.is-at")).toHaveCount(1);
    await expect(page.locator(row)).toHaveClass(/is-at/);
  }
});

test("a shared programme is the floor the tower names, and its row is on the page once by its id", async ({ page }) => {
  await bigFirm(page, PROGRAMMES, "tower:5");
  await expect(page.getByRole("heading", { name: "Shared with you" })).toBeVisible();
  await expect(page.locator(".tower-tag")).toContainText("Deals Summer Analyst");
  await expect(page.locator('[id="l-tower-5"]')).toHaveCount(1);
});

test("Share says when it closes as the page does, months and all", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "share", { configurable: true, value: async (data) => void (window.__shared = data) }));
  await bigFirm(page);
  await page.getByRole("button", { name: "Share Bonds Summer Analyst" }).click();
  await expect.poll(() => page.evaluate(() => window.__shared?.text)).toMatch(/\(closes \d+ [A-Z][a-z]+ \d{4}\)/);
});

test("one programme, and none, are each drawn as what they are", async ({ page }) => {
  await bigFirm(page, PROGRAMMES.slice(0, 1));
  await expect(page.locator("a.floor")).toHaveCount(1);
  await page.unroute("**/firms/goldman-sachs*");
  await bigFirm(page, []);
  await expect(page.locator(".tower-tag")).toContainText("Nothing listed yet");
  await expect(page.getByRole("link", { name: "Email me when they open" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Browse what’s open" })).toHaveAttribute("href", "/opportunities");
});

// The same firm with ten more that have no date: six of them show, and a button for the rest.
const LONG = [...PROGRAMMES, ...Array.from({ length: 10 }, (_, i) => L(20 + i, i === 9 ? "Placement" : "Summer internship", i === 9 ? "Zinc Placement" : `Role ${i}`))];
const lines = (page) => page.locator(".firm-main .firm-row:visible");

test("a firm's long list narrows to one kind of programme, and back", async ({ page }) => {
  await bigFirm(page, LONG);
  await expect(lines(page)).toHaveCount(12);
  const kinds = page.getByRole("group", { name: "Kind of programme" });
  await kinds.getByRole("button", { name: "Spring weeks 1" }).click();
  await expect(kinds.getByRole("button", { name: "Spring weeks 1" })).toHaveAttribute("aria-pressed", "true");
  await expect(lines(page)).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "Taking applications 1" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Opening later/ })).toBeHidden();
  // A match that was folded away shows.
  await kinds.getByRole("button", { name: "Placements 2" }).click();
  await expect(lines(page)).toHaveText([/Zinc Placement/, /Industrial Placement/]);
  await kinds.getByRole("button", { name: "All 19" }).click();
  await expect(lines(page)).toHaveCount(12);
  await expect(page.getByRole("heading", { name: "Closing date not confirmed 13" })).toBeVisible();
  await page.getByText("Show the other 7").click();
  await expect(lines(page)).toHaveCount(19);
});

test("a floor leads to its programme even when that's folded away or left out by its kind", async ({ page }) => {
  await bigFirm(page, LONG);
  const row = page.locator("#l-tower-29");
  await expect(row).toBeHidden();
  await page.evaluate(() => (location.hash = "#l-tower-29"));
  await expect(row).toBeInViewport();
  await page.getByRole("group", { name: "Kind of programme" }).getByRole("button", { name: "Spring weeks 1" }).click();
  await expect(row).toBeHidden();
  await page.evaluate(() => (location.hash = "#l-tower-3"));
  await expect(page.locator("#l-tower-3")).toBeInViewport();
});

test("a firm's long page is accessible, light and dark, and never scrolls sideways", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await bigFirm(page, LONG);
  await page.getByText("Show the other 7").click();
  for (const colorScheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme });
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`), colorScheme).toEqual([]);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test.describe("the A to Z", () => {
  const shown = (page) => page.locator(".az-list li:visible a");

  test("typing finds a firm by any word of its name, or another name for it, and Enter opens it", async ({ page }) => {
    await page.goto("/firms");
    const find = page.getByRole("searchbox", { name: "Find a firm" });
    await find.fill("gold");
    await expect(shown(page)).toHaveText(["Goldman Sachs"]);
    await expect(page.locator("#az-status")).toHaveText("1 firm for “gold”");
    for (const name of ["sachs", "GOLDMAN S"]) {
      await find.fill(name);
      await expect(shown(page)).toHaveText(["Goldman Sachs"]);
    }
    for (const name of ["jp morgan", "J.P. Morgan", "jpmorgan", "jpmc"]) {
      await find.fill(name);
      await expect(shown(page), name).toHaveText(["J.P. Morgan"]);
    }
    for (const [typed, firm] of [["ey", "EY"], ["ernst & young", "EY"], ["bofa", "Bank of America"], ["gs", "Goldman Sachs"]]) {
      await find.fill(typed);
      await expect(shown(page), typed).toHaveText([firm]);
    }
    await find.press("Escape");
    await expect(find).toHaveValue("");
    expect(await shown(page).count()).toBeGreaterThan(20);
    await find.fill("houlihan");
    await find.press("Enter");
    await expect(page).toHaveURL(/\/firms\/houlihan-lokey$/);
    // Back: the box and the list agree, whichever of them the browser kept.
    await page.goBack();
    const kept = await find.inputValue();
    if (kept) await expect(shown(page)).toHaveText(["Houlihan Lokey"]);
    else expect(await shown(page).count()).toBeGreaterThan(20);
  });

  test("a name that isn't there says so, with a way back", async ({ page }) => {
    await page.goto("/firms");
    const find = page.getByRole("searchbox", { name: "Find a firm" });
    await find.fill("zzzz");
    await expect(page.getByRole("heading", { name: "No firm called “zzzz”" })).toBeVisible();
    await page.getByRole("button", { name: "Show every firm" }).click();
    await expect(find).toHaveValue("");
    await expect(find).toBeFocused();
    expect(await shown(page).count()).toBeGreaterThan(20);
  });

  test("Open now leaves the firms taking applications, and says when the one you typed isn't", async ({ page }) => {
    await page.goto("/firms");
    const now = page.getByRole("button", { name: /^Open now/ });
    const count = Number(await now.locator(".count").textContent());
    await now.click();
    await expect(now).toHaveAttribute("aria-pressed", "true");
    await expect(shown(page)).toHaveCount(count);
    await expect(page.locator(".az-list li:visible .az-note:not(.is-open)")).toHaveCount(0);
    await page.getByRole("searchbox", { name: "Find a firm" }).fill("deloitte"); // "Not open yet" in the seed
    await expect(page.getByRole("heading", { name: "Not open yet" })).toBeVisible();
    await now.click();
    await expect(shown(page)).toHaveText(["Deloitte"]);
  });

  test("the letters stay on the screen and mark where you are, and leave before the footer", async ({ page }) => {
    await page.goto("/firms");
    const strip = page.getByRole("navigation", { name: "Jump to a letter" });
    await strip.getByRole("link", { name: "M", exact: true }).click();
    await expect(page.locator("#az-M")).toBeInViewport();
    const marked = strip.locator("[aria-current]");
    await expect(marked).toHaveText("M");
    await expect(marked).toBeInViewport({ ratio: 1 });
    // Not under the header or the strip itself.
    const [letter, bar] = await Promise.all([page.locator("#az-M").boundingBox(), strip.boundingBox()]);
    expect(letter.y).toBeGreaterThanOrEqual(bar.y + bar.height - 1);
    await page.locator("#letter-S").evaluate((g) => scrollBy({ top: g.getBoundingClientRect().top - 130, behavior: "instant" }));
    await expect(marked).toHaveText("S");
    // In the strip's own window, not only the page's.
    await expect.poll(() => marked.evaluate((a) => { const [l, s] = [a.getBoundingClientRect(), a.parentNode.getBoundingClientRect()]; return l.left >= s.left && l.right <= s.right; })).toBe(true);
    await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
    await expect(strip).not.toBeInViewport();
  });

  test("on a phone, a button beside the letters goes back to the box", async ({ page, isMobile }) => {
    test.skip(!isMobile, "on computers the box stays with the letters");
    await page.goto("/firms");
    const back = page.getByRole("link", { name: "Find a firm" });
    await expect(back).toBeHidden();
    await page.locator("#letter-M").evaluate((g) => scrollBy({ top: g.getBoundingClientRect().top - 130, behavior: "instant" }));
    await back.click();
    await expect(page.getByRole("searchbox", { name: "Find a firm" })).toBeFocused();
    await expect(page.getByRole("searchbox", { name: "Find a firm" })).toBeInViewport();
  });

  test("is whole without JavaScript, with no box that does nothing", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await context.newPage();
    await page.goto("/firms");
    await expect(page.locator(".az-find")).toBeHidden();
    await expect(page.getByRole("link", { name: "Goldman Sachs", exact: true })).toBeVisible();
    await page.goto("/firms/goldman-sachs");
    await page.locator("a.floor").first().click();
    await expect(page).toHaveURL(/#l-trackr-1$/);
    await context.close();
  });
});

test("sharing a firm's page shows its own tower: a picture that's really there", async ({ page, request }) => {
  await page.goto("/firms/goldman-sachs");
  const image = await page.locator('meta[property="og:image"]').getAttribute("content");
  expect(new URL(image).pathname).toBe("/card/goldman-sachs.png");
  const res = await request.get(new URL(image).pathname);
  expect([res.status(), res.headers()["content-type"]]).toEqual([200, "image/png"]);
  const body = await res.body();
  expect([body.readUInt32BE(16), body.readUInt32BE(20)]).toEqual([800, 420]);
  expect((await request.get("/card/no-such-firm-here.png")).status()).toBe(404);
  // Pages without one of their own keep the site's.
  await page.goto("/firms");
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /\/og\.png$/);
});

test("a spring week that isn't for first years says so on the firm's page, and one that is doesn't need to", async ({ page }) => {
  await bigFirm(page, [
    L(1, "Spring week", "Spring Insight Week", { deadline: day(3) }),
    L(2, "Spring week", "Spring into Quant Finance", { deadline: day(20), firstYears: "no", firstYearsWhy: "The listing says: “Graduating in 2028.”" }),
    L(3, "Summer internship", "Credit Summer Analyst", { deadline: day(21), firstYears: "yes", firstYearsWhy: "The listing says: “Open to all years.”" }),
  ]);
  const meta = (title) => page.locator("li.firm-row").filter({ hasText: title }).locator(".meta").first();
  await expect(meta("Spring into Quant Finance")).toContainText("Not for first years");
  await expect(meta("Spring Insight Week")).toBeVisible();
  await expect(meta("Spring Insight Week")).not.toContainText("first years");
  await expect(meta("Credit Summer Analyst")).toContainText("Open to first years");
});
