// The owner's Stats tab, drawn from numbers made up here (site/src/worker.js
// stats() has its own tests). e2e/seed.js makes status-desktop the owner.
import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "./helpers.js";

// The service worker asks for the stats itself on iPhone, past the numbers below.
test.use({ serviceWorkers: "block" });

const day = (i) => `2026-12-${String(18 + i).padStart(2, "0")}`;
const DAYS = [4, 2, 0, 1, 3, 9, 2, 12, 41, 23, 8, 5, 3, 2].map((count, i) => ({ day: day(i), count }));
const WEEKS = [3, 5, 12, 31, 18, 27, 91, 13].map((count, i) => ({ weekStart: new Date(Date.UTC(2026, 10, 9 + i * 7)).toISOString().slice(0, 10), count }));
const STATS = {
  people: { total: 201, active: 196, signups: 190, signupsThisWeek: 13, signupsLastWeekByNow: 9, emailsOff: 30, weekly: 42, followsOnly: 1, tracking: 58, activeThisWeek: 24 },
  newByDay: DAYS,
  newByWeek: WEEKS,
  years: [["First year", 104], ["Second year", 41], ["Third year", 17], ["Final year", 9], ["Not said yet", 25]],
  statuses: { applied: 212, online_test: 38, interview: 11, offer: 2, rejected: 47 },
  topTracked: [{ key: "a", company: "Morgan Stanley", title: "2027 Technology Spring Insight", count: 21 }, { key: "b", company: "BlackRock", title: "BlackRock Future Leaders", count: 14 }, { key: "c", company: "Jane Street", title: "First-year Trading and Technology Programme", count: 9 }],
  following: { people: 37, total: 122, top: [{ key: "d", company: "BCG", title: "London Insight Programme 2027", count: 12 }, { key: "e", company: "Schroders", title: "2027 Spring Insight Programme", count: 8 }] },
  sources: [], landings: [["Front page", 88], ["Spring weeks", 31]],
  emailsOff: { total: 30, university: 19, how: [["mail app button", 14], ["settings", 9], ["setup", 7]], when: [["within a day of joining", 12], ["after a week or more", 18]] },
  feedback: [{ email: null, message: "Could you add law firms?", at: "2026-12-20T10:00:00Z" }],
  health: { day: "2026-12-31", at: "2026-12-31T05:52:00Z", sources: [{ name: "The Trackr", status: "ok", listed: 1222 }] },
};

const open = async (page, tokens, stats = STATS) => {
  await page.route("**/api/stats", (route) => route.fulfill({ json: stats }));
  await page.goto(`/#t=${tokens["status-desktop"]}`);
  await page.getByRole("tab", { name: "Stats" }).click();
  await expect(page.locator(".owner-grid .tile")).toHaveCount(4);
};

test("each headline number says what it's worth, against last week by now", async ({ page, tokens }) => {
  await open(page, tokens);
  const notes = page.locator(".tile-note");
  await expect(notes).toHaveText(["13 joined this week", "4 more than by now last week (9)", "12% of everyone", "30 turned them off (15%)"]);
  await expect(notes.nth(1)).toHaveClass(/is-up/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  await expect(page.locator(".owner-share p")).toHaveText(["30% 58 of 196", "19% 37 of 196", "21% 42 of 196", "1% 1 of 196"]);
  await expect(page.locator(".owner-share").last().locator(".is-lit"), "one person still lights a window").toHaveCount(1);
});

test("new people are towers with the busiest lit, by day or by week", async ({ page, tokens }) => {
  await open(page, tokens);
  const panel = page.locator(".owner-new");
  await expect(panel.locator(".muted")).toHaveText("115 in 14 days. Busiest was Saturday 26 December, with 41. Each floor is 3 people.");
  await expect(panel.locator("li strong")).toHaveText(DAYS.map((d) => String(d.count)));
  await expect(panel.locator(".is-best")).toHaveText(/^41/);
  const heights = await panel.locator("li i").evaluateAll((all) => all.map((i) => i.offsetHeight));
  expect(heights[8]).toBe(Math.max(...heights));
  expect(heights[2], "nobody that day").toBe(0);
  // No day's label runs into the next, on a phone too.
  const labels = await panel.locator("li > span").evaluateAll((all) => all.map((s) => { const r = document.createRange(); r.selectNodeContents(s); const b = r.getBoundingClientRect(); return [b.left, b.right]; }));
  for (let i = 1; i < labels.length; i++) expect(labels[i][0]).toBeGreaterThan(labels[i - 1][1]);
  await panel.getByRole("button", { name: "Weeks" }).click();
  await expect(panel.getByRole("button", { name: "Weeks" })).toHaveAttribute("aria-pressed", "true");
  await expect(panel.locator("li")).toHaveCount(8);
  await expect(panel.locator(".muted")).toHaveText(/^200 in 8 weeks\. Busiest was the week of 21 Dec, with 91\./);
});

test("nobody yet: it says so, and nothing is lit", async ({ page, tokens }) => {
  const none = (list) => list.map((x) => ({ ...x, count: 0 }));
  await open(page, tokens, { ...STATS, newByDay: none(DAYS), newByWeek: none(WEEKS), years: [], people: Object.fromEntries(Object.keys(STATS.people).map((k) => [k, 0])) });
  await expect(page.locator(".owner-new .muted")).toHaveText("No one new in 14 days.");
  await expect(page.locator(".owner-new .is-best")).toHaveCount(0);
  await expect(page.locator(".owner-years")).toContainText("No one yet.");
  await expect(page.locator(".tile-note").nth(1)).toHaveText("Same as by now last week");
  await expect(page.locator("#owner-stats")).not.toContainText("NaN");
});

for (const colorScheme of ["light", "dark"])
  test(`the Stats tab has no accessibility problems (${colorScheme})`, async ({ page, tokens }, testInfo) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await open(page, tokens);
    await expect(page.locator(".owner-table, #owner-stats .table-scroll").first()).toBeVisible();
    if (process.env.SHOTS) await page.locator("#stats-panel").screenshot({ path: `${process.env.SHOTS}/${testInfo.project.name}-${colorScheme}.png` });
    const { violations } = await new AxeBuilder({ page }).include("#stats-panel").analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
  });
