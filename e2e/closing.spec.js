import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { closingBody, closingMeta } from "../site/src/closing.js";
import { firmsOf, inTemplate } from "../site/src/firms.js";
import { test, expect } from "./helpers.js";
import { day } from "./seed.js";

// /closing (site/src/closing.js). The seed has few closing dates, so these
// draw a fuller list with the Worker's own code and answer the page's request with it.

const L = (n, company, kind, title, inDays, rest = {}) => ({ key: `closing:${n}`, company, kind, title, url: `https://example.com/${n}`, deadline: day(inDays), ...rest });
const LISTINGS = [
  L(1, "Barclays", "Spring week", "Discovery Week", 0),
  L(2, "JLL", "Summer internship", "Building Surveying Intern", 9, { firstYears: "no" }),
  L(3, "JLL", "Placement", "Quantity Surveying Placement", 9, { firstYears: "yes" }),
  ...["Audit", "Bonds", "Credit", "Deals", "Equity", "Funds"].map((t, i) => L(4 + i, "UBS", "Summer internship", `${t} Summer Analyst`, 20)),
];

async function open(page) {
  const { firms } = firmsOf(LISTINGS);
  const faq = readFileSync(new URL("../site/public/faq.html", import.meta.url), "utf8");
  const html = inTemplate(faq, { ...closingMeta(firms), url: "https://example.com/closing", body: closingBody(firms), script: "/firms.js" });
  // The page's own headers, so the Content Security Policy still applies.
  await page.route("**/closing", async (route) => route.fulfill({ response: await route.fetch(), body: html }));
  await page.goto("/closing");
}

test("pressing a day's tower goes to what closes on it", async ({ page }) => {
  await open(page);
  await expect(page.locator(".day-towers a")).toHaveCount(3);
  await page.locator(".day-towers a").nth(1).click();
  const group = page.locator(".date-group").nth(1);
  await expect(group).toBeInViewport();
  await expect(group.getByRole("heading", { name: "JLL" })).toHaveCount(1);
  await expect(group.getByRole("listitem")).toHaveCount(2);
  // Its date is in sight, not under the site's header.
  const [date, header] = await Promise.all([group.locator(".date-big").boundingBox(), page.locator("header.top").boundingBox()]);
  expect(date.y).toBeGreaterThan(Math.max(0, header.y + header.height) - 1);
});

test("it narrows to what first years can apply for, or one kind, leaving no empty firm, day or week", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: /^First years can apply/ }).click();
  await expect(page.locator(".firm-row:visible .title")).toHaveText([/Discovery Week/, /Quantity Surveying Placement/]);
  await expect(page.locator(".day-firm:visible")).toHaveCount(2);
  await expect(page.locator(".date-group:visible")).toHaveCount(2);
  await page.getByRole("button", { name: /^Internships/ }).click();
  await expect(page.locator(".firm-row:visible")).toHaveCount(7);
  await expect(page.locator(".firm-row:visible").first()).toContainText("Building Surveying Intern");
  await page.getByRole("button", { name: /^All/ }).click();
  await expect(page.locator(".firm-row:visible")).toHaveCount(9);
});

test("a programme links to the firm's own site, its firm to its page here, and a reminder can be set", async ({ page }) => {
  await open(page);
  await expect(page.getByRole("link", { name: "JLL", exact: true })).toHaveAttribute("href", "/firms/jll");
  await expect(page.getByRole("link", { name: /^Audit Summer Analyst/ })).toHaveAttribute("href", "https://example.com/4");
  const row = page.locator(".firm-row").filter({ hasText: "Audit Summer Analyst" });
  await expect(row.locator(".follow-toggle")).toHaveAttribute("href", "/signup?from=%2Fclosing&follow=closing%3A4&closes=1");
  // Closing today: too late to promise a reminder.
  await expect(page.locator(".firm-row").filter({ hasText: "Discovery Week" }).locator(".follow-toggle")).toHaveCount(0);
});

for (const colorScheme of ["light", "dark"]) {
  test(`it's readable in ${colorScheme} mode, and fits the narrowest phone`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.setViewportSize({ width: 320, height: 700 });
    await open(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((x) => x.target).join(", ")}`)).toEqual([]);
  });
}

test("the front page links to it", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "See what’s closing, day by day" })).toHaveAttribute("href", "/closing");
});

test("its link shows today's towers when it's shared", async ({ page, request }) => {
  await page.goto("/closing");
  const image = await page.locator('meta[property="og:image"]').getAttribute("content");
  expect(new URL(image).pathname).toBe("/card/closing.png");
  const res = await request.get("/card/closing.png");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("image/png");
  expect((await res.body()).subarray(1, 4).toString()).toBe("PNG");
});
