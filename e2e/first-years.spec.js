import { test, expect } from "./helpers.js";
import { day } from "./seed.js";

// Spring weeks and insight days are for first years unless they say otherwise
// (src/years.js), and then their card says so. The firm's page: e2e/firms.spec.js.

const listing = (key, company, over) => ({ key, company, title: `${company} week`, url: "https://example.com/", kind: "Spring week", deadline: day(20), eventDate: null, details: null, active: true, tags: [], ...over });
const LISTINGS = [
  listing("open", "Aardvark Capital"),
  listing("not", "Badger Trading", { firstYears: "no", firstYearsWhy: "The listing says: “Graduating in 2028.”" }),
];

// The routes below stand in for the server, so nothing may answer for them.
test.use({ serviceWorkers: "block" });

test("a spring week that isn't for first years says so on its card, and the filter leaves it out", async ({ page, viewport }) => {
  await page.route(/\/opportunities(\?|$)/, async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, body: (await res.text()).replace(/<script[^>]*id="boot-data"[\s\S]*?<\/script>/, "") });
  });
  await page.route("**/api/demo", (route) => route.fulfill({ json: { listings: LISTINGS, statuses: [], firstUpload: null, lastChecked: null } }));
  await page.goto("/opportunities?type=all");

  const card = (title) => page.locator("li.card").filter({ hasText: title });
  await card("Badger Trading week").getByRole("button", { name: /^Details/ }).click();
  await expect(card("Badger Trading week").locator(".first-years")).toHaveText("First years can’t apply. The listing says: “Graduating in 2028.”");
  await card("Aardvark Capital week").getByRole("button", { name: /^Details/ }).click();
  await expect(card("Aardvark Capital week").getByText(/checked|Report a problem/).first()).toBeVisible();
  await expect(card("Aardvark Capital week").locator(".first-years")).toHaveCount(0);

  if (viewport.width < 1024) await page.getByRole("button", { name: /Filters and sort/ }).click();
  await page.getByRole("button", { name: "Open to first years" }).click();
  await expect(card("Aardvark Capital week")).toBeVisible();
  await expect(card("Badger Trading week")).toHaveCount(0);
});
