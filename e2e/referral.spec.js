import { test, expect, card } from "./helpers.js";

// Where a visitor came from (?ref=, from a society's post, an ad or a
// friend's referral link) carried in the address while they look around,
// with nothing stored on their device, so it's recorded whichever sign-up
// form they use (site/app/src/lib/carry.js, site/public/carry.js). On a
// phone, as most of them arrive.

test.use({ viewport: { width: 375, height: 812 } });

const MAIL = `http://127.0.0.1:${process.env.E2E_MAIL_PORT ?? 8790}`;
// The local site's own way into its database (part of the tool that runs it, not of the site).
const DATABASES = "/cdn-cgi/local/explorer/api/d1/database";

/** A new address each run, so a retry or a second run is someone new too. */
const newAddress = (who, testInfo) => `${who}-${testInfo.project.name}-${Date.now()}-${testInfo.retry}@example.com`;

/**
 * What the database recorded about where a sign-up came from
 * (people.signup_from), asked through the running site. Never open the
 * database file from a second program (such as `d1 execute`) while the site
 * is running: each locks the other out for a moment, so either the read
 * fails or the site answers 500 to whichever test is asking it something.
 */
async function signupFrom(request, email) {
  const databases = await request.get(DATABASES);
  expect(databases.ok(), `${DATABASES} answered ${databases.status()}`).toBe(true);
  const { uuid } = (await databases.json()).result.find((d) => d.name === "DB");
  const res = await request.post(`${DATABASES}/${uuid}/raw`, { data: { sql: "SELECT signup_from FROM people WHERE email = ?1", params: [email] } });
  expect(res.ok(), await res.text()).toBe(true);
  const [row] = (await res.json()).result[0].results.rows;
  return row ? JSON.parse(row[0]) : null;
}

/**
 * Taps "See all" under "What's coming up". It rises into place with the
 * scroll (styles.css, sd-rise), so a tap aimed while it's still moving can
 * miss: tried again until the list opens.
 */
async function seeAll(page) {
  await expect(async () => {
    await page.locator("#preview-more").click();
    await expect(page).toHaveURL(/\/opportunities\?/, { timeout: 2_000 });
  }).toPass();
}

/** The owner's stats (e2e/seed.js makes status-desktop the owner). */
async function stats(request, tokens) {
  const res = await request.get("/api/stats", { headers: { Authorization: `Bearer ${tokens["status-desktop"]}` } });
  expect(res.ok()).toBe(true);
  return res.json();
}

/** The latest email the site sent to `to`, once it has. */
async function emailTo(request, to) {
  let res;
  await expect.poll(async () => (res = await request.get(`${MAIL}/sent?to=${encodeURIComponent(to)}`)).status()).toBe(200);
  return res.json();
}

/**
 * Signs up on /signup, once the page and its script are there: arriving by
 * a link, the form can be on the screen before the script that sends it.
 */
async function signUp(page, address) {
  await expect(page).toHaveURL(/\/signup(\?|$)/);
  await page.waitForLoadState("domcontentloaded");
  await page.getByLabel("Email address").fill(address);
  await page.getByRole("button", { name: "Get my tracker" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
}

/** The page's links: ours (internal pages) and other sites', once all of it has arrived (the address changes before that). */
async function linksOn(page) {
  await page.waitForLoadState("domcontentloaded");
  const hrefs = await page.locator("a[href]").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  const ours = hrefs.filter((h) => h.startsWith("/") && !h.startsWith("//") && !/^\/(api|cal)\//.test(h));
  expect(ours.length).toBeGreaterThan(3);
  return { ours, others: hrefs.filter((h) => /^https?:/.test(h)) };
}

test("from /?ref=test: See all, a firm, the menu and sign-up all keep the label, and the sign-up is recorded with it", async ({ page, request, tokens }, testInfo) => {
  // The HTML itself, before any script: the label on our links and the real numbers.
  const raw = await (await request.get("/?ref=test")).text();
  const ssr = raw.slice(raw.indexOf("<!--ssr-->"), raw.indexOf("<!--/ssr-->"));
  const rawLinks = [...ssr.matchAll(/<a\s[^>]*?href="([^"]*)"/g)].map((m) => m[1]);
  for (const href of rawLinks.filter((h) => h.startsWith("/"))) expect(href, href).toMatch(/[?&](amp;)?ref=test/);
  for (const href of rawLinks.filter((h) => /^https?:/.test(h))) expect(href, href).not.toContain("ref=");
  expect(ssr).toMatch(/<dt>listed<\/dt><dd>[1-9]\d*<\/dd>/);
  expect(ssr).toMatch(/<p class="join-proof" id="join-proof">[\d,]+ listed programmes, checked at \d{1,2}(:\d\d)?[ap]m today<\/p>/);

  await page.goto("/?ref=test");
  // The real numbers from the first paint, never 0.
  await expect(page.locator("#hero-stats dd").first()).not.toHaveText("0");
  await expect(page.locator("#join-proof")).toHaveText(/listed programmes, checked at .* today/);

  // See all
  await seeAll(page);
  await expect(page).toHaveURL(/\/opportunities\?ref=test$/);

  // A listing: its employer link doesn't carry the label; its firm's page does.
  const gs = card(page, "Goldman Sachs").first();
  await expect(gs).toBeVisible();
  await expect(gs.locator("a[href^='http']").first()).toBeAttached();
  for (const href of await gs.locator("a[href^='http']").evaluateAll((as) => as.map((a) => a.href))) expect(href).not.toContain("ref=");
  await gs.getByRole("link", { name: /^Goldman Sachs: tests, dates/ }).click();
  await expect(page).toHaveURL(/\/firms\/goldman-sachs\?ref=test$/);
  const { ours, others } = await linksOn(page);
  for (const href of ours) expect(href, href).toMatch(/[?&]ref=test(&|#|$)/);
  expect(others.length, "the firm page links to the employer").toBeGreaterThan(0);
  for (const href of others) expect(href, href).not.toContain("ref=");

  // The Opportunities link in the phone menu.
  await page.locator("#menu-button").click();
  await page.locator("#mobile-menu").getByRole("link", { name: /^Opportunities/ }).click();
  await expect(page).toHaveURL(/\/opportunities\?ref=test$/);

  // Get started, then sign up.
  await page.locator(".guest-nav").getByRole("link", { name: "Get started" }).click();
  await expect(page).toHaveURL(/\/signup\?.*ref=test/);
  await expect(page.locator("#signup-proof")).toHaveText(/listed programmes, checked at .* today/);
  const address = newAddress("ref-test", testInfo);
  await signUp(page, address);
  await expect(page.locator("#signup-sent")).toContainText("noreply@ahmadstrackr.me");
  await expect(page.locator("#signup-sent")).toContainText("Check your spam folder if it’s not there in a minute");

  expect(await signupFrom(request, address)).toMatchObject({ ref: "test", page: "/opportunities" });
  const { sources } = await stats(request, tokens);
  expect(sources.map(([label]) => label)).toContain("Link marked “test”");
});

test("/signup?ref=li-dec opened directly records li-dec", async ({ page, request, tokens }, testInfo) => {
  await page.goto("/signup?ref=li-dec");
  const address = newAddress("li-dec", testInfo);
  await signUp(page, address);
  expect(await signupFrom(request, address)).toMatchObject({ ref: "li-dec" });
  const { sources } = await stats(request, tokens);
  expect(sources.map(([label]) => label)).toContain("Link marked “li-dec”");
});

test("a friend's referral link counts a sign-up made after looking around a few pages", async ({ page, request, tokens }, testInfo) => {
  const owner = { Authorization: `Bearer ${tokens["status-desktop"]}` };
  const made = await request.post("/api/referrals", { headers: owner, data: { name: `Friend ${testInfo.project.name} ${Date.now()}` } });
  expect(made.ok()).toBe(true);
  const { code, link } = await made.json();
  expect(code).toMatch(/^[a-z2-9]{8}$/);

  await page.goto(new URL(link).pathname + new URL(link).search);
  await seeAll(page);
  await card(page, "Goldman Sachs").first().getByRole("link", { name: /^Goldman Sachs: tests, dates/ }).click();
  await expect(page).toHaveURL(new RegExp(`/firms/goldman-sachs\\?ref=${code}$`));
  await page.getByRole("link", { name: "Email me before they close" }).click();
  await expect(page).toHaveURL(new RegExp(`/signup\\?.*ref=${code}`));
  const address = newAddress("friend", testInfo);
  await signUp(page, address);

  // Joined counts once they open the link we emailed them.
  const token = /#t=([\w-]+)/.exec((await emailTo(request, address)).text)[1];
  expect((await request.get("/api/me", { headers: { Authorization: `Bearer ${token}` } })).ok()).toBe(true);
  const { links } = await (await request.get("/api/referrals", { headers: owner })).json();
  expect(links.find((l) => l.code === code)).toMatchObject({ joined: 1, waiting: 0 });
});

test("the first label wins: a later link with another ?ref= (or a share link) doesn't replace it", async ({ page, request }, testInfo) => {
  await page.goto("/?ref=first");
  // A link on our site that carries a label of its own.
  await page.evaluate(() => {
    const a = Object.assign(document.createElement("a"), { href: "/firms/goldman-sachs?ref=second&l=trackr%3A1", textContent: "Another label" });
    document.querySelector("#hero").append(a);
  });
  await page.getByRole("link", { name: "Another label" }).click();
  await expect(page).toHaveURL(/\/firms\/goldman-sachs\?l=trackr%3A1&ref=first$/);
  await page.getByRole("link", { name: "Email me before they close" }).click();
  const address = newAddress("first", testInfo);
  await signUp(page, address);
  expect(await signupFrom(request, address)).toMatchObject({ ref: "first" });
});

test("pages with a label have no errors or blocked files", async ({ page }) => {
  // The page fixture fails the test on an uncaught error or a CSP violation.
  for (const path of ["/?ref=test", "/opportunities?ref=test", "/signup?ref=test", "/firms/goldman-sachs?ref=test", "/faq?ref=test", "/how-it-works?utm_source=linkedin"]) {
    await page.goto(path);
    await expect(page.locator("h1").first()).toBeVisible();
  }
});

test("the owner's Stats tab counts a campaign link's visit and sign-up, and lists a code the file doesn't know", async ({ page, browser, tokens }, testInfo) => {
  // A visitor in their own browser: lands on the company page post's link, looks around, signs up.
  const visitor = await browser.newContext();
  const theirs = await visitor.newPage();
  const arrived = theirs.waitForResponse((r) => new URL(r.url()).pathname === "/api/ref-visit");
  await theirs.goto("/?ref=RCYPDAG");
  expect((await arrived).ok(), "the visit is counted").toBe(true);
  await theirs.goto("/faq");
  await theirs.goto("/signup");
  await signUp(theirs, newAddress("campaign", testInfo));
  // And a code nobody has put in trackr_ref_codes.json yet.
  const mystery = `zz-${testInfo.project.name}-${testInfo.retry}`;
  const other = await browser.newContext();
  const second = await other.newPage();
  const counted = second.waitForResponse((r) => new URL(r.url()).pathname === "/api/ref-visit");
  await second.goto(`/?ref=${mystery}`);
  expect((await counted).ok(), "the visit is counted").toBe(true);
  await visitor.close();
  await other.close();

  await page.goto(`/#t=${tokens["status-desktop"]}`);
  await page.getByRole("tab", { name: "Stats" }).click();
  await expect(page.getByRole("heading", { name: "Where people come from" })).toBeVisible();
  // The browsers share the owner, so other projects' runs may have added to the counts.
  const row = page.locator(".owner-table tr", { hasText: "rcypdag" });
  await expect(row).toContainText("Company page intro post");
  const [visits, signups] = await row.locator("td.num").allTextContents();
  expect(Number(visits)).toBeGreaterThanOrEqual(1);
  expect(Number(signups)).toBeGreaterThanOrEqual(1);
  await expect(page.locator(".owner-table tr", { hasText: `Unknown (${mystery})` })).toBeVisible();
  await expect(page.locator(".owner-table tr", { hasText: "Ref-tracking test" })).toHaveCount(0);
});
