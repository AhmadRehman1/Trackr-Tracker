import { test, expect } from "./helpers.js";
import { LISTINGS, day } from "./seed.js";

// The plan for the next online test (site/app/src/components/TestPlan.jsx) and
// "Your weak spots" (site/public/practice/weak-spots.js). What goes in a plan
// is in test/test-plan.test.js.

const LAZARD = "trackr:6"; // usually a Criteria test, which has drills here
const HL = "trackr:5"; // no test we know of
async function someone(request, tokens, testInfo, who, marked) {
  const token = tokens[`plan${who}-${testInfo.project.name}`];
  for (const { key } of LISTINGS) {
    const data = { status: "not_started", note: "", nextStep: null, ...marked[key] };
    expect((await request.put(`/api/progress/${encodeURIComponent(key)}`, { headers: { Authorization: `Bearer ${token}` }, data })).ok()).toBe(true);
  }
  return token;
}
const plan = (page) => page.locator(".plan");
const runs = (page, all) => page.addInitScript((all) => localStorage.getItem("trackr-practice") ?? localStorage.setItem("trackr-practice", JSON.stringify(all)), all);

test("a dated test gets a plan, today's drill ticks off, and the other test is a tap away", async ({ page, request, tokens, expectAccessible }, testInfo) => {
  const token = await someone(request, tokens, testInfo, 1, { [LAZARD]: { status: "online_test", nextStep: day(4) }, [HL]: { status: "online_test", nextStep: day(9), note: "Cappfinity test, by 11:59pm" } });
  await page.goto(`/#t=${token}&tab=mine`);
  await expect(plan(page).getByRole("heading", { name: "Lazard test in 4 days" })).toBeVisible();
  await expect(plan(page).locator(".plan-days li")).toHaveCount(5); // four days, and the test
  await expect(plan(page).getByRole("heading", { name: /^Today, about \d+ minutes$/ })).toBeVisible();
  await expectAccessible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);

  // Done on this device while the tracker was open.
  const first = plan(page).locator(".plan-today li").first();
  const slug = (await first.getByRole("link").getAttribute("href")).split("/").pop();
  await page.evaluate((slug) => {
    localStorage.setItem("trackr-practice", JSON.stringify({ [slug]: [{ f: "standard", s: 9, m: 12, p: 75, l: "9 / 12", t: Date.now() }] }));
    dispatchEvent(new PageTransitionEvent("pageshow"));
  }, slug);
  await expect(first).toContainText("Done today, 9 / 12");

  // The test its notes name, not the firm's usual one.
  await plan(page).getByRole("button", { name: "Houlihan Lokey, in 9 days" }).click();
  await expect(plan(page).getByRole("heading", { name: "Houlihan Lokey test in 9 days" })).toBeVisible();
  await expect(plan(page)).toContainText("Built for the Cappfinity test your notes name.");

  // The calendar feed, which is a way down Settings.
  await plan(page).getByRole("button", { name: "Add your dates to your calendar" }).click();
  await expect(page.locator("#cal-apple")).toBeFocused();
  await expect(page.locator("#cal-apple")).toBeInViewport();
});

test("no plan without a date, or once the test has passed", async ({ page, request, tokens }, testInfo) => {
  const token = await someone(request, tokens, testInfo, 2, { [LAZARD]: { status: "online_test" }, [HL]: { status: "online_test", nextStep: day(-1) } });
  await page.goto(`/#t=${token}&tab=mine`);
  await expect(page.locator(".board-card")).toHaveCount(2);
  await expect(plan(page)).toHaveCount(0);
});

test("weak spots: nothing to work on says so; a weak kind makes a paper of its own, and counts", async ({ page, expectAccessible }) => {
  await page.goto("/practice/weak-spots");
  await expect(page.getByRole("heading", { name: "No weak spots yet" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Start with numerical reasoning" })).toBeVisible();

  await page.evaluate(() => localStorage.setItem("trackr-practice", JSON.stringify({ "numerical-reasoning": [{ f: "standard", s: 3, m: 12, p: 25, l: "3 / 12", t: Date.now() - 1000, topics: { "Percentage change": [0, 4], "Reading and comparing": [3, 3] } }] })));
  await page.goto("/practice");
  await expect(page.locator(".weak-list")).toContainText("Percentage change (Numerical reasoning)");
  await expect(page.locator(".weak-list")).not.toContainText("Reading and comparing");
  await page.getByRole("link", { name: "Practise your weak spots" }).click();
  await expect(page.getByText("percentage change (0 of your last 4 right)")).toBeVisible();
  await expectAccessible();
  await page.getByRole("button", { name: "Start the test" }).click();
  await expect(page.locator(".q-body table")).toBeVisible();
  // Answer one, hand it in, and it's kept under the drill it came from.
  await page.locator(".q-body").getByRole("radio").or(page.locator(".q-body .opt")).first().click();
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await page.getByRole("button", { name: "Finish and mark it" }).click();
  await expect(page.locator(".score-main")).toBeVisible();
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem("trackr-practice"))["weak-spots"][0].topics);
  expect(Object.keys(kept)).toEqual(["numerical-reasoning/Percentage change"]);
});
