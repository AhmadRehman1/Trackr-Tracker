import { test, expect, card } from "./helpers.js";

// Where a visitor came from, kept on the device for 30 days
// (site/public/carry.js), so a sign-up made later from an address without
// the code still carries it; and the /r/<code> short link for LinkedIn's
// Featured section. Sign-ups are intercepted, so no account is made.

test.use({ viewport: { width: 375, height: 812 } });

/**
 * Stubs POST /api/login in the page itself (its fetch), so no account is
 * made and nothing reaches the server: page.route doesn't see these requests
 * in WebKit. Returns a function giving the bodies the current page sent.
 */
async function stubLogin(page) {
  await page.addInitScript(() => {
    const real = window.fetch;
    window.__logins = [];
    window.fetch = (input, init = {}) => {
      const url = new URL(typeof input === "string" ? input : input.url, location.href);
      if (url.pathname === "/api/login" && (init.method ?? "GET").toUpperCase() === "POST") {
        window.__logins.push(JSON.parse(init.body));
        return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "Content-Type": "application/json" } }));
      }
      return real(input, init);
    };
  });
  return () => page.evaluate(() => window.__logins);
}

const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("trackr-arrival") ?? "null"));

/**
 * Waits for the footer's one question to the server (is there a review to
 * show?), asked on a visit's first page. Leaving while it's on its way is
 * harmless, but WebKit reports it as an error in the page.
 */
const footerAsked = (page) => expect.poll(() => page.evaluate(() => sessionStorage.getItem("reviews-any"))).not.toBeNull();

async function signUpOn(page, bodies) {
  await page.getByLabel("Email address").fill("someone@example.com");
  await page.getByRole("button", { name: "Get my tracker" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
  const sent = await bodies();
  expect(sent).toHaveLength(1);
  return sent[0];
}

test("/?ref=testabc, into a listing and back, then /signup with no ref: the sign-up carries testabc", async ({ page }) => {
  const bodies = await stubLogin(page);
  await page.goto("/?ref=testabc");
  await expect.poll(() => saved(page)).toMatchObject({ ref: { v: "testabc" } });

  // Into a listing (its firm's page), and back.
  await page.locator("#preview-more").click();
  const gs = card(page, "Goldman Sachs").first();
  await gs.getByRole("link", { name: /^Goldman Sachs: tests, dates/ }).click();
  await expect(page).toHaveURL(/\/firms\/goldman-sachs/);
  await page.goBack();
  await expect(page).toHaveURL(/\/opportunities/);

  // The sign-up page typed in: no ref in its address.
  await page.goto("/signup");
  expect(new URL(page.url()).search).toBe("");
  const body = await signUpOn(page, bodies);
  expect(body.from.ref).toBe("testabc");
  expect(body.from.page).toBe("/signup");
});

test("the outside site is kept too: a LinkedIn visitor who clicks around is still from linkedin.com", async ({ page }) => {
  const bodies = await stubLogin(page);
  await page.goto("/?ref=li-ad", { referer: "https://www.linkedin.com/feed/" });
  await expect.poll(() => saved(page)).toMatchObject({ ref: { v: "li-ad" }, site: { v: "linkedin.com" } });
  await footerAsked(page);
  await page.goto("/faq");
  await page.goto("/signup");
  const body = await signUpOn(page, bodies);
  expect(body.from).toMatchObject({ ref: "li-ad", site: "linkedin.com" });
});

test("the first code wins: a later link's ref in the address doesn't replace the saved one", async ({ page }) => {
  const bodies = await stubLogin(page);
  await page.goto("/?ref=older");
  await footerAsked(page);
  await page.goto("/signup?ref=inurl");
  expect((await signUpOn(page, bodies)).from.ref).toBe("older");
});

test("a code is lowercased, and its first landing is counted once as a visit", async ({ page }) => {
  await stubLogin(page);
  const visits = [];
  page.on("request", (req) => {
    if (new URL(req.url()).pathname === "/api/ref-visit") visits.push(req.postDataJSON());
  });
  await page.goto("/?ref=%20TestABC%20");
  await expect.poll(() => saved(page)).toMatchObject({ ref: { v: "testabc" } });
  await expect.poll(() => visits.length).toBe(1);
  // Browsing on with the code in every link doesn't count it again.
  await page.goto("/faq?ref=testabc");
  await page.goto("/signup?ref=testabc");
  await page.waitForLoadState("networkidle");
  expect(visits).toEqual([{ code: "testabc", page: "/" }]);
});

test("the front page's own sign-up form uses the saved code too", async ({ page }) => {
  const bodies = await stubLogin(page);
  await page.goto("/?ref=testabc");
  await expect.poll(() => saved(page)).toMatchObject({ ref: { v: "testabc" } });
  await footerAsked(page);
  await page.goto("/");
  await page.locator("#join-email").fill("someone@example.com");
  await page.locator("#join-button").click();
  await expect.poll(async () => (await bodies()).length).toBe(1);
  expect((await bodies())[0].from.ref).toBe("testabc");
});

test("/?ref=<script> is ignored", async ({ page }) => {
  const bodies = await stubLogin(page);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`/?ref=${encodeURIComponent("<script>")}`);
  await page.waitForLoadState("networkidle");
  expect(await saved(page)).toBeNull();
  await page.goto("/signup");
  expect((await signUpOn(page, bodies)).from.ref).toBe("");
  expect(errors).toEqual([]);
});

test("an expired code (31 days old) isn't sent", async ({ page }) => {
  const bodies = await stubLogin(page);
  await page.goto("/faq");
  await page.evaluate(() => localStorage.setItem("trackr-arrival", JSON.stringify({ ref: { v: "stale", at: Date.now() - 31 * 864e5 } })));
  await footerAsked(page);
  await page.goto("/signup");
  expect((await signUpOn(page, bodies)).from.ref).toBe("");
});

test("/r/testabc: raw HTML has its own og:url and canonical, then it saves the code and lands on /", async ({ page, request }) => {
  const res = await request.get("/r/testabc", { maxRedirects: 0 });
  expect(res.status()).toBe(200);
  const raw = await res.text();
  const origin = new URL(res.url()).origin;
  expect(raw).toContain(`<meta property="og:url" content="${origin}/r/testabc">`);
  expect(raw).toContain(`<link rel="canonical" href="${origin}/r/testabc">`);
  expect(raw).toContain('<meta name="robots" content="noindex">');
  expect(raw).toMatch(/<meta property="og:title" content="Ahmad's Trackr: spring weeks[^"]*">/);
  expect(raw).toContain('<meta property="og:image" content="https://ahmadstrackr.me/og.png">');
  expect(raw).toContain('<noscript><p><a href="/?ref=testabc">');

  const bodies = await stubLogin(page);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("/r/testabc");
  await expect(page).toHaveURL(`${origin}/`);
  expect(await saved(page)).toMatchObject({ ref: { v: "testabc" } });
  await footerAsked(page);
  // Back doesn't return to /r/ (location.replace).
  await page.goto("/signup");
  expect((await signUpOn(page, bodies)).from.ref).toBe("testabc");
  expect(errors).toEqual([]);
});

test("/r/<code> for a post about the closing page lands there, with that page's preview", async ({ page, request }) => {
  const raw = await (await request.get("/r/snmnmht")).text();
  expect(raw).toContain("/card/closing.png");
  await page.goto("/r/snmnmht");
  await expect(page).toHaveURL(/\/closing$/);
  await expect(page.locator("h1")).toBeVisible();
});

test("/r/ with an invalid code is the 404 page", async ({ request }) => {
  for (const path of ["/r/HPUYABM", "/r/%3Cscript%3E", `/r/${"a".repeat(33)}`]) expect((await request.get(path)).status(), path).toBe(404);
});
