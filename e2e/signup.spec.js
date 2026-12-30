import { test, expect, card, savedTracker, skipSetup } from "./helpers.js";

// The whole way in for someone new, as a post on LinkedIn or a group chat
// brings them: the sign-up form, the email with their link (sent to the
// stand-in for Resend, e2e/fake-mail.js), and their own tracker. And the
// owner's stats say where they came from.

const MAIL = `http://127.0.0.1:${process.env.E2E_MAIL_PORT ?? 8790}`;

/** The latest email the site sent to `to`, once it has. */
async function emailTo(request, to) {
  let res;
  await expect.poll(async () => (res = await request.get(`${MAIL}/sent?to=${encodeURIComponent(to)}`)).status()).toBe(200);
  return res.json();
}

/** The personal link in a sign-in email (the local site's address). */
const linkIn = (email) => email.text.match(/http:\/\/127\.0\.0\.1:\d+\/#t=[\w-]+/)?.[0];

/** A new address each run, so a retry or a second run is someone new too. */
const newAddress = (who, testInfo) => `${who}-${testInfo.project.name}-${Date.now()}-${testInfo.retry}@example.com`;

/** The owner's stats (e2e/seed.js makes status-desktop the owner). */
async function stats(request, tokens) {
  const res = await request.get("/api/stats", { headers: { Authorization: `Bearer ${tokens["status-desktop"]}` } });
  expect(res.ok()).toBe(true);
  return res.json();
}

test("someone from a LinkedIn post signs up on the front page, sets up their emails, and lands in their own tracker", async ({ page, request, tokens, expectAccessible }, testInfo) => {
  const address = newAddress("priya", testInfo);
  await page.goto("/?ref=linkedin");
  const form = page.locator("#join-form");
  // Only an email to sign up: the rest is asked once they're in.
  await expect(form.getByRole("textbox")).toHaveCount(1);
  await form.getByLabel("Email").fill(address);
  await form.getByRole("button", { name: "Get my tracker" }).click();
  await expect(page.locator("#join-note")).toContainText(`we've emailed a link to ${address}`);

  const email = await emailTo(request, address);
  expect(email.subject).toBe("Your Ahmad's Trackr link");
  expect(email.from).toBe("Ahmad's Trackr <noreply@ahmadstrackr.me>");
  const link = linkIn(email);
  expect(link, "the email has their personal link").toBeTruthy();
  expect(email.html).toContain(link);

  // Their link opens setting up: one question at a time, starting with which lists they want.
  await page.goto(link);
  await expect(page.getByRole("heading", { name: "Step 1 of 4: What are you looking for?" })).toBeVisible();
  await expect(page.getByRole("tab", { name: /My applications/ })).toHaveCount(0);
  await expectAccessible();
  await page.getByRole("checkbox", { name: /^UK Finance/ }).check();
  await page.getByRole("button", { name: "Choose your year" }).click();
  await page.getByRole("button", { name: "Choose topics" }).click();
  await expect(page.getByRole("alert")).toHaveText("Pick the year you’re in.");
  await page.getByRole("radio", { name: "Second year" }).check();
  await page.getByLabel("First name (optional)").fill("Priya");
  await page.getByRole("button", { name: "Choose topics" }).click();

  // What to email them about: ticked for a second year, and theirs to change.
  await expect(page.getByRole("heading", { name: /What do you want emails about\?/ })).toBeVisible();
  await expect(page.getByText("We’ve ticked what second years usually apply for.")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /^Summer and off-cycle internships/ })).toBeChecked();
  // Insight days are what second years usually apply for, and they're one choice with spring weeks.
  const spring = page.getByRole("checkbox", { name: /^Spring weeks and insight days/ });
  await expect(spring).toBeChecked();
  await spring.uncheck();
  // Going back keeps the answers.
  await page.getByRole("button", { name: "Go back" }).click();
  await expect(page.getByRole("radio", { name: "Second year" })).toBeChecked();
  await expect(page.getByLabel("First name (optional)")).toHaveValue("Priya");
  await page.getByRole("button", { name: "Choose topics" }).click();
  await expect(spring).not.toBeChecked();
  await spring.check();
  await page.getByRole("button", { name: "Choose how often" }).click();

  // How often, then their tracker, greeting them by name.
  await expect(page.getByRole("heading", { name: /How often should we email you\?/ })).toBeVisible();
  // New sign-ups start on weekly.
  await expect(page.getByRole("radio", { name: /^Once a week/ })).toBeChecked();
  await expectAccessible();
  await page.getByRole("button", { name: "Open my tracker" }).click();
  await expect(page.getByText("You’re all set. Your roundup comes on Mondays.")).toBeVisible();
  await expect(page.getByText(/Good (morning|afternoon|evening), Priya\./)).toBeVisible();
  await expect(page.getByRole("tab", { name: /My applications/ })).toBeVisible();
  const token = link.split("#t=")[1];
  expect((await savedTracker(request, token)).me).toMatchObject({ year: "second", frequency: "weekly", types: ["spring", "insight", "events", "internships", "placements"], chosen: true });
  await card(page, "Goldman Sachs").getByLabel("Status").selectOption("applied");
  await expect.poll(async () => (await savedTracker(request, token)).progress["trackr:1"]?.status).toBe("applied");
  // Opening it confirmed the address, so the morning emails can start.
  const people = await request.get("/api/admin/people", { headers: { Authorization: "Bearer e2e-admin" } });
  expect((await people.json()).people.find((p) => p.email === address)).toMatchObject({ confirmed: true, name: "Priya", year: "second" });
  // Set up once: opening the link again goes straight to the tracker.
  await page.reload();
  await expect(page.getByRole("tab", { name: /My applications/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /What year are you in\?/ })).toHaveCount(0);

  // The owner's stats count where they came from.
  const { sources } = await stats(request, tokens);
  expect(Object.fromEntries(sources)["Link marked “linkedin”"]).toBeGreaterThanOrEqual(1);
});

test("someone opening a shared link to a firm signs up on the sign-up page, and it's counted as a share", async ({ page, request, tokens }, testInfo) => {
  const address = newAddress("sam", testInfo);
  await page.goto("/firms/goldman-sachs?l=trackr%3A1");
  // The sign-up links on the page carry where the visit came from.
  const href = await page.locator("[data-start]").first().getAttribute("href");
  expect(href).toBe("/signup?from=%2Ffirms%2Fgoldman-sachs&ref=share");
  await page.goto(href);
  await page.getByLabel("Email address").fill(address);
  await page.getByRole("button", { name: "Get my tracker" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
  await expect(page.getByText(`We’ve emailed a link to ${address}`)).toBeVisible();

  const link = linkIn(await emailTo(request, address));
  await page.goto(link);
  await skipSetup(page);
  await expect(page.getByText("Set up your emails any time in Settings.")).toBeVisible();

  const { sources, landings } = await stats(request, tokens);
  expect(Object.fromEntries(sources)["A shared link"]).toBeGreaterThanOrEqual(1);
  expect(Object.fromEntries(landings)["/firms/goldman-sachs"]).toBeGreaterThanOrEqual(1);
});

test("asking again for a link sends the same tracker's link, not a second tracker", async ({ page, request }, testInfo) => {
  const address = newAddress("again", testInfo);
  const ask = () => request.post("/api/login", { data: { email: address } });
  expect((await ask()).ok()).toBe(true);
  const first = linkIn(await emailTo(request, address));
  // Too soon: not sent again, and they're told where to look.
  const repeat = await (await ask()).json();
  expect(repeat.repeat).toBe(true);
  expect(repeat.message).toMatch(/Junk/);
  await page.goto(first);
  await skipSetup(page);
});

test("a visitor taps \"Tell me when it opens\", signs up, and is following it once they open their link", async ({ page, request }, testInfo) => {
  const address = newAddress("follower", testInfo);
  await page.goto("/opportunities");
  // Deloitte's open day is an insight programme, not open yet.
  await page.getByRole("button", { name: /^All\b/ }).click();
  const row = card(page, "Deloitte");
  const follow = row.getByRole("link", { name: /^Tell me when it opens/ });
  await expect(follow).toHaveAttribute("href", /^\/signup\?from=%2Fopportunities&follow=higherin%3A4$/);
  await follow.click();
  await expect(page.locator("#signup-lede")).toContainText("the day this programme opens, or the next morning");
  await page.getByLabel("Email address").fill(address);
  await page.getByRole("button", { name: "Get my tracker" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();

  const link = (await emailTo(request, address)).text.match(/http:\/\/127\.0\.0\.1:\d+\/#t=[\w-]+&follow=higherin%3A4/)?.[0];
  expect(link, "the emailed link carries the programme").toBeTruthy();
  await page.goto(link);
  await expect(page.getByText("We’ll email you the day Deloitte opens, or the next morning.")).toBeVisible();
  const token = link.match(/#t=([\w-]+)/)[1];
  await expect.poll(async () => (await savedTracker(request, token)).progress["higherin:4"]?.follow).toBe(true);
  await skipSetup(page);
  await page.getByRole("button", { name: /^All\b/ }).click();
  await expect(card(page, "Deloitte").getByRole("button", { name: /^We’ll email you when it opens/ })).toHaveAttribute("aria-pressed", "true");
});

test("on a firm page: a visitor's \"Tell me when it opens\" goes to sign-up; someone with a tracker follows straight away", async ({ page, request, tokens }, testInfo) => {
  await page.goto("/firms/deloitte?ref=society");
  const link = page.getByRole("link", { name: /^Tell me when it opens/ });
  await expect(link).toHaveAttribute("href", "/signup?from=%2Ffirms%2Fdeloitte&ref=society&follow=higherin%3A4");

  // With a tracker on this device (opening your link keeps it there).
  const token = tokens[`firm-follow-${testInfo.project.name}`];
  await request.put("/api/progress/higherin%3A4", { headers: { Authorization: `Bearer ${token}` }, data: { follow: false } });
  await page.goto(`/#t=${token}`);
  await expect(page.getByRole("tab", { name: /My applications/ })).toBeVisible();
  await page.goto("/firms/deloitte");
  const button = page.getByRole("button", { name: /^Tell me when it opens/ });
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await button.click();
  await expect(page.getByRole("button", { name: /^We’ll email you when it opens/ })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => (await savedTracker(request, token)).progress["higherin:4"]?.follow).toBe(true);
  // Coming back later, the page shows it's already followed.
  await page.reload();
  await expect(page.getByRole("button", { name: /^We’ll email you when it opens/ })).toHaveAttribute("aria-pressed", "true");
});

test("a visitor taps \"Remind me before it closes\", signs up, and is told only what's true, with emails on and off", async ({ page, request }, testInfo) => {
  const address = newAddress("reminded", testInfo);
  // On the list, and on the firm's page (nav.js keeps where they came from).
  await page.goto("/opportunities");
  await page.getByRole("button", { name: /^All\b/ }).click();
  await expect(card(page, "J.P. Morgan").getByRole("link", { name: /^Remind me before it closes/ })).toHaveAttribute("href", "/signup?from=%2Fopportunities&follow=trackr%3A2&closes=1");
  await page.goto("/firms/jp-morgan?ref=society");
  const link = page.getByRole("link", { name: /^Remind me before it closes/ });
  await expect(link).toHaveAttribute("href", "/signup?from=%2Ffirms%2Fjp-morgan&ref=society&follow=trackr%3A2&closes=1");
  await link.click();
  await expect(page.locator("#signup-lede")).toHaveText("Enter your email and we’ll send your private link. Open it, and we’ll remind you before this programme closes.");
  await page.getByLabel("Email address").fill(address);
  await page.getByRole("button", { name: "Get my tracker" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();

  const emailed = (await emailTo(request, address)).text.match(/http:\/\/127\.0\.0\.1:\d+\/#t=[\w-]+&follow=trackr%3A2/)?.[0];
  expect(emailed, "the emailed link carries the programme").toBeTruthy();
  await page.goto(emailed);
  await expect(page.getByText("We’ll remind you before J.P. Morgan closes. Mark it as applied and we’ll stop.")).toBeVisible();
  const token = emailed.match(/#t=([\w-]+)/)[1];
  await expect.poll(async () => (await savedTracker(request, token)).progress["trackr:2"]?.follow).toBe(true);
  await skipSetup(page);

  // The firm's page shows it's on, on both of its buttons when it's the one they were sent.
  await page.goto("/firms/jp-morgan?l=trackr%3A2");
  const on = page.getByRole("button", { name: /^We’ll remind you before it closes/ });
  await expect(on).toHaveCount(2);
  await on.first().click();
  await expect(page.getByRole("button", { name: /^Remind me before it closes/ })).toHaveCount(2);
  await expect.poll(async () => (await savedTracker(request, token)).progress["trackr:2"]?.follow ?? false).toBe(false);

  // Emails off: it can still be followed, but nothing says a reminder will come.
  await request.put("/api/me/emails", { headers: { Authorization: `Bearer ${token}` }, data: { on: false } });
  await page.reload();
  await page.getByRole("button", { name: /^Remind me before it closes/ }).first().click();
  await expect(page.getByRole("button", { name: /^Following, but your emails are off/ })).toHaveCount(2);
  await page.goto("/opportunities");
  await page.getByRole("button", { name: /^All\b/ }).click();
  const row = card(page, "J.P. Morgan").getByRole("button", { name: /^Following, but your emails are off/ });
  await expect(row).toHaveAttribute("aria-pressed", "true");
  await row.click();
  await card(page, "J.P. Morgan").getByRole("button", { name: /^Remind me before it closes/ }).click();
  await expect(page.getByText("You’re following J.P. Morgan, but your emails are off. Turn them on in Settings to hear from us.")).toBeVisible();
  await expect(page.getByText(/We’ll remind you/)).toHaveCount(0);
});

test("an error under the sign-up form is in the alert colour, not the grey of the notes", async ({ page, expectAccessible }) => {
  for (const [path, button] of [["/signup", "Get my tracker"], ["/signin", "Email me my link"]]) {
    await page.goto(path);
    const note = page.locator(".signup-card .join-note");
    const colour = () => note.evaluate((el) => getComputedStyle(el).color);
    const alert = await note.evaluate((el) => {
      const probe = el.parentElement.appendChild(Object.assign(document.createElement("i"), { style: "color: var(--alert)" }));
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    });
    expect(await colour(), `${path}: the note to start with`).not.toBe(alert);
    await page.getByRole("button", { name: button }).click();
    await expect(note).toHaveText("Enter your email address.");
    await expect.poll(colour, `${path}: the error`).toBe(alert);
    await expectAccessible();
  }
});

test("the sign-up page's words change only for the values it knows", async ({ page }) => {
  await page.goto("/signup?follow=trackr%3A2&closes=date");
  await expect(page.locator("#signup-lede")).toHaveText("Enter your email and we’ll send your private link. Open it, and we’ll remind you if this programme gets a closing date.");
  for (const closes of ["", "0", "true", "constructor", "%3Cb%3Ehi%3C%2Fb%3E"]) {
    await page.goto(`/signup?follow=trackr%3A2&closes=${closes}`);
    await expect(page.locator("#signup-lede")).toHaveText("Enter your email and we’ll send your private link. Open it, and we’ll email you the day this programme opens, or the next morning.");
  }
});

test("the owner makes a friend's referral link, and someone who joins through it counts for that friend", async ({ page, browser, request, tokens }, testInfo) => {
  // The owner's Stats tab: a link for this friend (named per run, as the browsers share the owner).
  const friend = `Friend ${testInfo.project.name} ${Date.now()}`;
  await page.goto(`/#t=${tokens["status-desktop"]}`);
  await page.getByRole("tab", { name: "Stats" }).click();
  await page.getByLabel("Friend’s name").fill(friend);
  await page.getByRole("button", { name: "Make a link" }).click();
  await expect(page.locator(".ref-note")).toContainText(`${friend}’s link is ready`);
  const link = await page.locator(".ref-note .ref-link").textContent();
  // A random code: nothing in it says whose link it is.
  expect(link).toMatch(/\/\?ref=[a-z2-9]{8}$/);
  expect(link.toLowerCase()).not.toContain("friend");

  // Someone opens it and signs up from the front page, in their own browser.
  const visitor = await browser.newContext();
  const theirs = await visitor.newPage();
  const address = newAddress("referred", testInfo);
  await theirs.goto(new URL(link).pathname + new URL(link).search);
  await theirs.locator("#join-form").getByLabel("Email").fill(address);
  await theirs.locator("#join-form").getByRole("button", { name: "Get my tracker" }).click();
  await expect(theirs.locator("#join-note")).toContainText(`we've emailed a link to ${address}`);

  // Signed up but not opened yet: waiting, not counted.
  const row = page.locator(".ref-list li", { hasText: friend });
  await page.reload();
  await page.getByRole("tab", { name: "Stats" }).click();
  await expect(row.locator(".ref-count")).toHaveText("0 of 50");
  await expect(row).toContainText("1 more signed up but hasn’t opened their email yet");

  // Opening the emailed link counts them.
  await theirs.goto(linkIn(await emailTo(request, address)));
  await skipSetup(theirs);
  await visitor.close();
  await page.reload();
  await page.getByRole("tab", { name: "Stats" }).click();
  await expect(row.locator(".ref-count")).toHaveText("1 of 50");
  await expect(row).not.toContainText("opened their email yet");
});

test("a mistyped address gets \"Did you mean …?\" on the front page, and its button sends to the right one", async ({ page, request, expectAccessible }, testInfo) => {
  const address = newAddress("sam", testInfo);
  const typo = address.replace(/\.com$/, ".con");
  await page.goto("/");
  const form = page.locator("#join-form");
  await form.getByLabel("Email").fill(typo);
  await form.getByRole("button", { name: "Get my tracker" }).click();
  const note = page.locator("#join-note");
  await expect(note).toContainText(`Did you mean ${address}?`);
  const fix = note.getByRole("button", { name: `Send to ${address}` });
  await expect(fix).toBeFocused();
  await expectAccessible();
  await fix.click();
  await expect(note).toContainText(`we've emailed a link to ${address}`);
  await expect(form.getByLabel("Email")).toHaveValue(address);
  expect((await emailTo(request, address)).subject).toBe("Your Ahmad's Trackr link");
});

test("on /signup, sending a flagged address again sends it as typed", async ({ page }, testInfo) => {
  // A real address the check would query (…@gmial.com): the person knows best.
  const address = newAddress("kim", testInfo).replace("@example.com", "@gmial.com");
  await page.goto("/signup");
  const email = page.getByLabel("Email address");
  await email.fill(address);
  await page.getByRole("button", { name: "Get my tracker" }).click();
  const note = page.locator("#signup-note");
  await expect(note).toContainText(`Did you mean ${address.replace("@gmial.com", "@gmail.com")}?`);
  await expect(note.getByRole("button", { name: /^Send to / })).toBeFocused();
  await page.getByRole("button", { name: "Get my tracker" }).click();
  await expect(page.locator("#signup-sent-text")).toContainText(`We’ve emailed a link to ${address.toLowerCase()}`);
});

test("on /signin, the \"Send to\" button signs in with the corrected address", async ({ page }, testInfo) => {
  const address = newAddress("lee", testInfo);
  await page.goto("/signin");
  await page.getByLabel("Email address").fill(address.replace(/\.com$/, ".cmo"));
  await page.getByRole("button", { name: "Email me my link" }).click();
  await page.locator("#signup-note").getByRole("button", { name: `Send to ${address}` }).click();
  await expect(page.locator("#signup-sent")).toBeVisible();
  await expect(page.locator("#signup-sent")).toContainText(address.toLowerCase());
});

/** Keeps the page's script from arriving until the returned function is called, as on a slow connection. */
async function holdScript(page, script = "**/signup.js") {
  let release;
  const held = new Promise((r) => (release = r));
  await page.route(script, async (route) => {
    await held;
    await route.continue().catch(() => {}); // the browser gave up on it
  });
  return release;
}

/** The addresses the page asks us to email, as it asks. */
function asked(page) {
  const addresses = [];
  page.on("request", (r) => new URL(r.url()).pathname === "/api/login" && addresses.push(r.postDataJSON().email));
  return addresses;
}

const LOADING = "Still loading. We’ll send it as soon as the page is ready. If nothing happens, reload the page.";
const FAILED = "This page didn’t load fully, so the form can’t send. Check your connection, then reload the page.";

for (const [path, name] of [["/signup", "Get my tracker"], ["/signin", "Email me my link"]]) {
  for (const how of ["a click", "Enter"]) {
    test(`${path}: ${how} before the page's script has arrived is kept, and sent once when it does`, async ({ page, request, expectAccessible }, testInfo) => {
      const address = newAddress(`early-${path.slice(1)}-${how.split(" ").at(-1).toLowerCase()}`, testInfo);
      const sent = asked(page);
      const release = await holdScript(page);
      await page.goto(path, { waitUntil: "commit" });
      const email = page.getByLabel("Email address");
      const button = page.getByRole("button", { name });
      const press = () => (how === "Enter" ? email.press("Enter") : button.click());
      const note = page.locator("#signup-note");
      const before = await note.textContent();
      const under = page.locator("#signup-switch");
      await email.fill(address);
      const top = (await under.boundingBox()).y;
      await press();
      await expect(note).toHaveText(LOADING);
      expect(Math.abs((await under.boundingBox()).y - top), "nothing under the note moves").toBeLessThan(1);
      await expect(note).toHaveAttribute("role", "status"); // read out by a screen reader
      await expect(email).toHaveValue(address);
      await expectAccessible();
      // Pressing again while it waits doesn't send two.
      await press();
      expect(sent).toEqual([]);

      release();
      await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
      await expect(page.locator("#signup-sent-text")).toContainText(address);
      expect((await emailTo(request, address)).subject).toBe("Your Ahmad's Trackr link");
      expect(sent).toEqual([address]);

      // "Use a different email" brings back the note the page came with, not the waiting one.
      await page.getByRole("button", { name: "Use a different email" }).click();
      await expect(note).toHaveText(before);
    });
  }

  test(`${path}: an address changed after an early press isn't sent until it's pressed again`, async ({ page }, testInfo) => {
    const address = newAddress(`changed-${path.slice(1)}`, testInfo);
    const sent = asked(page);
    const release = await holdScript(page);
    await page.goto(path, { waitUntil: "commit" });
    const email = page.getByLabel("Email address");
    const note = page.locator("#signup-note");
    const before = await note.textContent();
    await email.fill("half@typed.co");
    await page.getByRole("button", { name }).click();
    await expect(note).toHaveText(LOADING);
    await email.fill(address);
    await expect(note).toHaveText(before);
    release();
    await page.waitForLoadState();
    await expect(email).toHaveValue(address);
    await page.getByRole("button", { name }).click();
    await expect(page.locator("#signup-sent-text")).toContainText(address);
    expect(sent).toEqual([address]);
  });

  test(`${path}: an early press gets the same checks as any other, and a normal press sends one request`, async ({ page }, testInfo) => {
    const sent = asked(page);
    const release = await holdScript(page);
    await page.goto(path, { waitUntil: "commit" });
    const email = page.getByLabel("Email address");
    await email.fill("not an address");
    await page.getByRole("button", { name }).click();
    await expect(page.locator("#signup-note")).toHaveText(LOADING);
    release();
    await expect(page.locator("#signup-note")).toHaveText("That email address doesn't look right. Check it and try again.");
    await expect(email).toBeFocused();
    expect(sent).toEqual([]);

    const address = newAddress(`normal-${path.slice(1)}`, testInfo);
    await email.fill(address);
    await page.getByRole("button", { name }).click();
    await expect(page.locator("#signup-sent-text")).toContainText(address);
    expect(sent).toEqual([address]);
  });

  test(`${path}: if the page's script never arrives, or scripts are off, the page says so`, async ({ page, browser }) => {
    await page.route("**/signup.js", (route) => route.abort());
    await page.goto(path);
    const note = page.locator("#signup-note");
    await expect(note).toHaveText(FAILED);
    await page.getByLabel("Email address").fill("kept@example.com");
    await page.getByRole("button", { name }).click();
    await expect(note).toHaveText(FAILED);
    await expect(page.getByLabel("Email address")).toHaveValue("kept@example.com");

    const off = await browser.newContext({ javaScriptEnabled: false });
    const plain = await off.newPage();
    await plain.goto(path);
    // (Playwright's text search leaves out what's in a <noscript>.)
    await expect(plain.locator("noscript p")).toBeVisible();
    await expect(plain.locator("noscript p")).toHaveText("This form needs JavaScript, which is off in this browser. Turn it on, then reload the page.");
    await off.close();
  });
}

// The front page: the form is in the HTML the Worker sends, and the app draws its own over it when it arrives.
const APP = /\/assets\/index-[\w-]+\.js$/;

for (const how of ["a click", "Enter"]) {
  test(`front page: ${how} before the app has arrived is kept, and sent once when it does`, async ({ page, request, expectAccessible }, testInfo) => {
    const address = newAddress(`front-${how.split(" ").at(-1).toLowerCase()}`, testInfo);
    const sent = asked(page);
    const release = await holdScript(page, APP);
    await page.goto("/?ref=early", { waitUntil: "commit" });
    const form = page.locator("#join-form");
    const email = form.getByLabel("Email");
    const press = () => (how === "Enter" ? email.press("Enter") : form.getByRole("button", { name: "Get my tracker" }).click());
    const note = page.locator("#join-note");
    await email.fill(address);
    await press();
    await expect(note).toHaveText(LOADING);
    await expect(note).toHaveAttribute("role", "status");
    await expectAccessible();
    await press();
    expect(sent).toEqual([]);

    release();
    await expect(note).toContainText(`we've emailed a link to ${address}`);
    await expect(email).toHaveValue(address);
    expect((await emailTo(request, address)).subject).toBe("Your Ahmad's Trackr link");
    expect(sent).toEqual([address]);
  });
}

test("front page: an address half typed when the app arrives stays, with the cursor, and nothing is sent until it's pressed", async ({ page }, testInfo) => {
  const address = newAddress("front-typing", testInfo);
  const sent = asked(page);
  const release = await holdScript(page, APP);
  await page.goto("/", { waitUntil: "commit" });
  const form = page.locator("#join-form");
  const email = form.getByLabel("Email");
  await email.pressSequentially(address.slice(0, 8));
  await expect(form).toHaveAttribute("data-waits");
  release();
  await expect(form).not.toHaveAttribute("data-waits"); // the app's own form now
  await expect(email).toHaveValue(address.slice(0, 8));
  await expect(email).toBeFocused();
  await page.keyboard.type(address.slice(8));
  await expect(email).toHaveValue(address);
  expect(sent).toEqual([]);
  await form.getByRole("button", { name: "Get my tracker" }).click();
  await expect(page.locator("#join-note")).toContainText(`we've emailed a link to ${address}`);
  expect(sent).toEqual([address]);
});

test("front page: an address changed after an early press isn't sent until it's pressed again", async ({ page }, testInfo) => {
  const address = newAddress("front-changed", testInfo);
  const sent = asked(page);
  const release = await holdScript(page, APP);
  await page.goto("/", { waitUntil: "commit" });
  const form = page.locator("#join-form");
  const email = form.getByLabel("Email");
  const note = page.locator("#join-note");
  await email.fill("half@typed.co");
  await form.getByRole("button", { name: "Get my tracker" }).click();
  await expect(note).toHaveText(LOADING);
  await email.fill(address);
  await expect(note).toHaveText("We’ll email you a link to sign in. No password needed.");
  release();
  await expect(form).not.toHaveAttribute("data-waits");
  await expect(email).toHaveValue(address);
  expect(sent).toEqual([]);
  await form.getByRole("button", { name: "Get my tracker" }).click();
  await expect(note).toContainText(`we've emailed a link to ${address}`);
  expect(sent).toEqual([address]);
});

test("front page: an early press gets the same checks as any other", async ({ page }) => {
  const sent = asked(page);
  const release = await holdScript(page, APP);
  await page.goto("/", { waitUntil: "commit" });
  const form = page.locator("#join-form");
  await form.getByLabel("Email").fill("not an address");
  await form.getByRole("button", { name: "Get my tracker" }).click();
  await expect(page.locator("#join-note")).toHaveText(LOADING);
  release();
  await expect(page.locator("#join-note")).toHaveText("That email address doesn't look right. Check it and try again.");
  await expect(form.getByLabel("Email")).toBeFocused();
  expect(sent).toEqual([]);
});

test("front page: if the app never arrives, or scripts are off, the form says so", async ({ page, browser }) => {
  await page.route(APP, (route) => route.abort());
  await page.goto("/");
  const form = page.locator("#join-form");
  await expect(page.locator("#join-note")).toHaveText(FAILED);
  await form.getByLabel("Email").fill("kept@example.com");
  await form.getByRole("button", { name: "Get my tracker" }).click();
  await expect(page.locator("#join-note")).toHaveText(FAILED);
  await expect(form.getByLabel("Email")).toHaveValue("kept@example.com");

  const off = await browser.newContext({ javaScriptEnabled: false });
  const plain = await off.newPage();
  await plain.goto("/");
  await expect(plain.locator(".hero-copy noscript p")).toHaveText("This form needs JavaScript, which is off in this browser. Turn it on, then reload the page.");
  await expect(plain.locator(".hero-copy noscript p")).toBeVisible();
  await off.close();
});

test("front page: opening a personal link while the app is slow shows the tracker, never the sign-up form", async ({ page, tokens }, testInfo) => {
  const sent = asked(page);
  const release = await holdScript(page, APP);
  await page.goto(`/#t=${tokens[`firm-follow-${testInfo.project.name}`]}`, { waitUntil: "commit" });
  await expect(page.locator("#join-form")).toBeAttached();
  await expect(page.locator("#join-form")).toBeHidden();
  release();
  await expect(page.getByRole("tab", { name: /My applications/ })).toBeVisible();
  await expect(page.locator("#join-form")).toHaveCount(0);
  expect(sent).toEqual([]);
});
