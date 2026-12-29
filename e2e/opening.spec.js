import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { firmsOf, inTemplate } from "../site/src/firms.js";
import { listAt, listBody, listMeta } from "../site/src/lists.js";
import { openingBody, openingMeta } from "../site/src/opening.js";
import { test, expect } from "./helpers.js";
import { day } from "./seed.js";

// /opening (site/src/opening.js), and what's next on the search pages
// (site/src/lists.js). The seed has little that isn't open yet, so these draw
// a fuller list with the Worker's own code and answer the page's request with it.

/** Likely to open in `inDays`, going by last time. */
const lastTime = (inDays) => {
  const [y, m, d] = day(inDays).split("-");
  return `${y - 1}-${m}-${d}`;
};
const L = (n, company, kind, title, rest = {}) => ({ key: `opening:${n}`, company, kind, title, url: `https://example.com/${n}`, details: "Not open yet (last year it opened)", ...rest });
const LISTINGS = [
  L(1, "BCG", "Insight programme", "London Insight Programme", { opening: { lastYear: lastTime(8) } }),
  L(2, "Glencore", "Spring week", "Commodities Spring Week", { opening: { lastYear: lastTime(29) } }),
  L(3, "Barclays", "Spring week", "Spring Programme", { opening: { lastYear: lastTime(-28) } }),
  ...["Audit", "Bonds", "Credit", "Deals", "Equity", "Funds"].map((t, i) => L(4 + i, "UBS", "Summer internship", `${t} Summer Analyst`, { firstYears: "no", opening: { lastYear: lastTime(29) } })),
  ...["Discovery Week", "Spring Insight"].map((t, i) => L(20 + i, "Citi", "Spring week", t, { details: null, deadline: day(20) })),
  ...["Women in Trading", "Insight Day"].map((t, i) => L(30 + i, "IMC", "Insight day", t, { details: null, deadline: day(21) })),
];

async function open(page, path, draw) {
  const { firms } = firmsOf(LISTINGS);
  const faq = readFileSync(new URL("../site/public/faq.html", import.meta.url), "utf8");
  const html = inTemplate(faq, { ...draw(firms), url: `https://example.com${path}`, script: "/firms.js" });
  // The page's own headers, so the Content Security Policy still applies.
  await page.route(`**${path}`, async (route) => route.fulfill({ response: await route.fetch(), body: html }));
  await page.goto(path);
}
const opening = (page) => open(page, "/opening", (firms) => ({ ...openingMeta(firms), body: openingBody(firms) }));
const springWeeks = (page) => open(page, "/spring-weeks", (firms) => ({ ...listMeta(listAt("/spring-weeks"), firms), body: listBody(listAt("/spring-weeks"), firms) }));

test("pressing a week's tower goes to what's likely to open in it", async ({ page }) => {
  await opening(page);
  await expect(page.locator(".week-towers a")).toHaveCount(2);
  await expect(page.locator(".week-towers a b")).toHaveText(["1", "7"]);
  await page.locator(".week-towers a").nth(1).click();
  const group = page.locator(".date-group").nth(1);
  await expect(group).toBeInViewport();
  await expect(group.getByRole("heading", { name: "Glencore" })).toHaveCount(1);
  const [date, header] = await Promise.all([group.locator(".date-big").boundingBox(), page.locator("header.top").boundingBox()]);
  expect(date.y).toBeGreaterThan(Math.max(0, header.y + header.height) - 1);
});

test("it narrows to one kind, and each programme offers to say when it opens", async ({ page }) => {
  await opening(page);
  await page.getByRole("button", { name: /^Internships/ }).click();
  await expect(page.locator(".firm-row:visible")).toHaveCount(6);
  await expect(page.locator(".date-group:visible")).toHaveCount(1);
  await page.getByRole("button", { name: /^All/ }).click();
  await expect(page.locator(".firm-row:visible")).toHaveCount(8);
  const row = page.locator(".firm-row").filter({ hasText: "London Insight Programme" });
  await expect(row).toContainText("last time");
  await expect(row.getByRole("link", { name: "Tell me when it opens" })).toHaveAttribute("href", "/signup?from=%2Fopening&follow=opening%3A1");
  // One that's late is named, with its firm's page.
  await expect(page.getByRole("link", { name: "Barclays" })).toHaveAttribute("href", "/firms/barclays");
});

test("on a search page, the buttons narrow what's open and what's next", async ({ page }) => {
  await springWeeks(page);
  await expect(page.locator("#open .firm-row:visible")).toHaveCount(4);
  await expect(page.locator("#next .firm-row:visible")).toHaveCount(2);
  await expect(page.locator("#next")).toContainText("BCG");
  // Too few to be worth narrowing: the buttons only come with eight or more.
  await expect(page.locator("#firm-kinds")).toHaveCount(0);
  LISTINGS.push(...[40, 41].map((n) => L(n, "Sky", "Insight programme", `Insight ${n}`, { opening: { lastYear: lastTime(8) } })));
  await springWeeks(page);
  await page.getByRole("button", { name: /^Insight/ }).click();
  await expect(page.locator("#open .firm-row:visible .title")).toHaveText([/Insight Day/, /Women in Trading/]);
  await expect(page.locator("#next .firm-row:visible")).toHaveCount(3);
  await expect(page.locator("#open-title .count")).toHaveText("2");
  LISTINGS.length -= 2;
});

for (const colorScheme of ["light", "dark"]) {
  test(`they're readable in ${colorScheme} mode, and fit the narrowest phone`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.setViewportSize({ width: 320, height: 700 });
    for (const visit of [opening, springWeeks]) {
      await visit(page);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((x) => x.target).join(", ")}`)).toEqual([]);
    }
  });
}

test("the site serves it and its picture, and the closing page leads to it", async ({ page, request }) => {
  await page.goto("/closing");
  await page.getByRole("link", { name: "What opens next", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "What opens next, week by week." })).toBeVisible();
  const image = await page.locator('meta[property="og:image"]').getAttribute("content");
  expect(new URL(image).pathname).toBe("/card/opening.png");
  const res = await request.get("/card/opening.png");
  expect(res.status()).toBe(200);
  expect((await res.body()).subarray(1, 4).toString()).toBe("PNG");
});
