import { test, expect, card, freshTracker, savedTracker } from "./helpers.js";

test("a status change is saved to the server and still there after a reload", async ({ page, request, tokens }, testInfo) => {
  const token = await freshTracker(request, tokens[`status-${testInfo.project.name}`]);
  await page.goto(`/opportunities#t=${token}`);
  await card(page, "Goldman Sachs").getByLabel("Status").selectOption("applied");

  await expect.poll(async () => (await savedTracker(request, token)).progress["trackr:1"]?.status).toBe("applied");
  await page.reload();
  await page.getByRole("tab", { name: /^My applications/ }).click();
  await expect(card(page, "Goldman Sachs").getByLabel("Status")).toHaveValue("applied");
});

test("a note is saved to the server", async ({ page, request, tokens }, testInfo) => {
  const token = await freshTracker(request, tokens[`note-${testInfo.project.name}`]);
  await page.goto(`/opportunities#t=${token}`);
  await page.locator("#type-chips").getByRole("button", { name: /^Events/ }).click();
  const kpmg = card(page, "KPMG");
  await kpmg.getByRole("button", { name: /^Details/ }).click();
  await kpmg.getByRole("button", { name: "Add note" }).click();
  await expect(kpmg.getByLabel("Notes")).toBeFocused();
  await kpmg.getByLabel("Notes").fill("Bring a printed CV");

  await expect.poll(async () => (await savedTracker(request, token)).progress["targetjobs:event-3"]?.note).toBe("Bring a printed CV");
});

test("without a tracker, marking something applied is kept on this device", async ({ page }) => {
  await page.goto("/opportunities");
  await card(page, "J.P. Morgan").getByLabel("Status").selectOption("applied");
  await expect(card(page, "J.P. Morgan").getByLabel("Status")).toHaveValue("applied");

  await page.reload();
  await page.getByRole("tab", { name: /^My applications/ }).click();
  await expect(card(page, "J.P. Morgan").getByLabel("Status")).toHaveValue("applied");
});

// Typing "2027" into a date box passes through the years 0002, 0020 and 0202.
test("in the list, a half-typed date isn't saved, and a whole one is", async ({ page }) => {
  await page.goto("/opportunities?q=goldman&status=all");
  await page.getByLabel(/^Status/).first().selectOption("online_test");
  const row = page.locator("li.card", { hasText: "Spring Week 2027" }).first();
  const date = row.locator('input[type="date"]');
  const type = (value) =>
    date.evaluate((el, value) => {
      el.value = value;
      for (const name of ["input", "change"]) el.dispatchEvent(new Event(name, { bubbles: true }));
    }, value);
  await type("0202-03-01");
  await page.waitForTimeout(700);
  await expect(row.locator(".next-badge")).toHaveCount(0);
  const soon = new Date(Date.now() + 9 * 86_400_000).toISOString().slice(0, 10);
  await type(soon);
  await expect(row.locator(".next-badge")).toBeVisible();
  await expect(date).toHaveValue(soon);
});

test("search narrows the list", async ({ page }) => {
  await page.goto("/opportunities");
  await expect(page.getByRole("listitem").filter({ hasText: "Goldman Sachs" })).toHaveCount(1);
  await page.getByLabel("Search", { exact: true }).fill("kpmg");
  await expect(card(page, "KPMG")).toHaveCount(1);
  await expect(page.getByRole("listitem").filter({ hasText: "Goldman Sachs" })).toHaveCount(0);
  await expect(page.locator(".search-count")).toHaveText("1 match");
  // Clear puts the whole list back and leaves you in the box.
  await page.getByRole("button", { name: "Clear search" }).click();
  const box = page.getByLabel("Search", { exact: true });
  await expect(box).toHaveValue("");
  await expect(box).toBeFocused();
  await expect(page.getByRole("listitem").filter({ hasText: "Goldman Sachs" })).toHaveCount(1);
  // Esc clears it too.
  await box.fill("nothing like this");
  await expect(page.locator(".search-count")).toHaveText("No matches");
  await box.press("Escape");
  await expect(box).toHaveValue("");
});

test("the search and filters are kept in the address, so a link or Back brings the list back as it was", async ({ page }) => {
  await page.goto("/opportunities");
  const box = page.getByLabel("Search", { exact: true });
  // The placeholder fits the box, beside the "/" key.
  await expect(page.getByRole("listitem").filter({ hasText: "Goldman Sachs" })).toHaveCount(1);
  const { text, room } = await box.evaluate(async (input) => {
    await document.fonts.ready;
    const style = getComputedStyle(input);
    const ctx = document.createElement("canvas").getContext("2d");
    ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    // offsetWidth: Chromium's clientWidth for an input isn't its padding box.
    const edges = ["paddingLeft", "paddingRight", "borderLeftWidth", "borderRightWidth"].reduce((n, k) => n + parseFloat(style[k]), 0);
    return { text: ctx.measureText(input.placeholder).width, room: input.offsetWidth - edges };
  });
  expect(text, `placeholder ${text}px in ${room}px`).toBeLessThanOrEqual(room);
  await box.fill("kpmg");
  await expect(card(page, "KPMG")).toHaveCount(1);
  await expect(page).toHaveURL(/\/opportunities\?q=kpmg$/);
  await page.goto("/faq");
  await page.goBack();
  await expect(page.getByLabel("Search", { exact: true })).toHaveValue("kpmg");
  await expect(page.locator(".search-count")).toHaveText("1 match");
  // Clearing it takes it out of the address.
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(page).toHaveURL(/\/opportunities$/);
  // A shared link opens with its filters on.
  await page.goto("/opportunities?q=kpgm");
  await expect(card(page, "KPMG")).toHaveCount(1);
  await expect(page.locator(".search-count")).toHaveText("1 match for “kpmg”");
});

test("\"/\" jumps to the search, but not while typing somewhere else", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "a keyboard shortcut");
  await page.goto("/opportunities");
  await expect(page.locator(".search-key")).toBeVisible();
  await page.locator("body").press("/");
  const box = page.getByLabel("Search", { exact: true });
  await expect(box).toBeFocused();
  await expect(box).toHaveValue("");
  // Typing "/" in the search itself is just a character.
  await box.press("/");
  await expect(box).toHaveValue("/");
});

test("a wrong personal link shows nobody's tracker", async ({ page }) => {
  await page.goto("/opportunities#t=not-a-real-token");
  // It falls back to the front page, where anyone can look.
  await expect(page.getByRole("link", { name: "Get started" }).first()).toBeVisible();
  await expect(page.getByText(/^Good (morning|afternoon|evening), Tester/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Settings" })).toHaveCount(0);
});

test("a row's details stay open when the list is drawn again", async ({ page }) => {
  await page.goto("/opportunities");
  await page.locator("#type-chips").getByRole("button", { name: /^Events/ }).click();
  const kpmg = card(page, "KPMG");
  await kpmg.getByRole("button", { name: /^Details/ }).click();
  await expect(kpmg.getByRole("button", { name: "Add note" })).toBeVisible();
  // Another tab and back draws the whole list again from scratch.
  await page.getByRole("tab", { name: /^My applications/ }).click();
  await page.getByRole("tab", { name: /^Opportunities/ }).click();
  await expect(kpmg.getByRole("button", { name: /^Less/ })).toBeVisible();
  await expect(kpmg.getByRole("button", { name: "Add note" })).toBeVisible();
});

test("the link at the bottom of an email asks first: weekly instead, stop, or keep them", async ({ page, request, tokens, expectAccessible }, testInfo) => {
  const token = tokens[`emails-${testInfo.project.name}`];
  const auth = { Authorization: `Bearer ${token}` };
  expect((await request.put("/api/me/settings", { headers: auth, data: { emailsOn: true, frequency: "daily" } })).ok()).toBe(true);
  await page.goto(`/#t=${token}&stop=1`);
  const panel = page.getByRole("region", { name: "Fewer emails?" });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("heading", { name: "Fewer emails?" })).toBeFocused();
  // Opening the link changes nothing: mail systems' link checkers open links by themselves.
  expect((await savedTracker(request, token)).me).toMatchObject({ emailsOn: true, frequency: "daily" });
  await expectAccessible();

  await panel.getByRole("button", { name: "Weekly instead" }).click();
  await expect(page.getByText("Weekly emails from now on")).toBeVisible();
  await expect(panel).toBeHidden();
  await expect.poll(async () => (await savedTracker(request, token)).me.frequency).toBe("weekly");
  expect((await savedTracker(request, token)).me.emailsOn).toBe(true);

  // From a weekly email: stop, or keep them.
  await page.goto(`/#t=${token}&stop=1`);
  const again = page.getByRole("region", { name: "Stop the emails?" });
  await again.getByRole("button", { name: "Keep weekly" }).click();
  await expect(again).toBeHidden();
  expect((await savedTracker(request, token)).me.emailsOn).toBe(true);
});

test("\"Tell me when it opens\" on something not open yet: on, saved, still on after a reload, and off again", async ({ page, request, tokens }, testInfo) => {
  const token = await freshTracker(request, tokens[`follow-${testInfo.project.name}`]);
  await request.put("/api/progress/higherin%3A4", { headers: { Authorization: `Bearer ${token}` }, data: { follow: false } });
  await page.goto(`/opportunities#t=${token}`);
  await page.getByRole("button", { name: /^All\b/ }).click();
  // Only on what isn't taking applications yet.
  await expect(card(page, "Goldman Sachs").getByRole("button", { name: /Tell me when it opens/ })).toHaveCount(0);
  const button = card(page, "Deloitte").getByRole("button", { name: /^Tell me when it opens/ });
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await button.click();
  await expect(page.getByText("We’ll email you the day Deloitte opens, or the next morning.")).toBeVisible();
  await expect.poll(async () => (await savedTracker(request, token)).progress["higherin:4"]?.follow).toBe(true);

  await page.reload();
  const on = card(page, "Deloitte").getByRole("button", { name: /^We’ll email you when it opens/ });
  await expect(on).toHaveAttribute("aria-pressed", "true");
  await on.click();
  await expect.poll(async () => (await savedTracker(request, token)).progress["higherin:4"]?.follow ?? false).toBe(false);
});

test("\"Remind me before it closes\" on something open: by keyboard, saved, gone once applied, and it can be turned off when it's too late to promise", async ({ page, request, tokens, isMobile }, testInfo) => {
  // The Settings test's person: it leaves their applications alone, so the two can run side by side.
  const token = tokens[`settings-${testInfo.project.name}`];
  const auth = { Authorization: `Bearer ${token}` };
  await request.put("/api/progress/trackr%3A2", { headers: auth, data: { follow: false, status: "not_started" } });
  const following = async () => (await savedTracker(request, token)).progress["trackr:2"]?.follow ?? false;
  const all = () => page.getByRole("button", { name: /^All\b/ }).click();
  await page.goto(`/opportunities#t=${token}`);
  await all();
  const row = card(page, "J.P. Morgan");
  // An event with no closing date has nothing to remind them of; one closing in 2 days still does.
  await expect(card(page, "KPMG").locator(".follow-toggle")).toHaveCount(0);
  await expect(card(page, "Goldman Sachs").getByRole("button", { name: /^Remind me before it closes/ })).toBeVisible();

  const button = row.getByRole("button", { name: /^Remind me before it closes ?: Markets Spring Insight$/ });
  await expect(button).toHaveAttribute("aria-pressed", "false");
  if (isMobile) expect(await button.evaluate((el) => parseFloat(getComputedStyle(el, "::after").height))).toBeGreaterThanOrEqual(44);
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("We’ll remind you before J.P. Morgan closes. Mark it as applied and we’ll stop.")).toBeVisible();
  const on = row.getByRole("button", { name: /^We’ll remind you before it closes/ });
  await expect(on).toHaveAttribute("aria-pressed", "true");
  await expect(on).toBeFocused();
  await expect.poll(following).toBe(true);

  // The day before, the last reminder may have gone: it says only that they follow it, and can be turned off.
  await page.clock.setFixedTime(new Date(Date.now() + 24 * 86_400_000));
  await page.reload();
  await all();
  const late = row.getByRole("button", { name: /^Following ?: Markets/ });
  await expect(late).toHaveAttribute("aria-pressed", "true");
  await late.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("You’ve stopped following J.P. Morgan.")).toBeVisible();
  await expect(row.locator(".follow-toggle")).toHaveCount(0);
  await expect(row.getByRole("combobox")).toBeFocused();
  await expect.poll(following).toBe(false);

  // Marked as applied: the reminders stop, so it isn't offered.
  await page.clock.setFixedTime(new Date());
  await request.put("/api/progress/trackr%3A2", { headers: auth, data: { follow: true, status: "applied" } });
  await page.goto("/?type=all&status=applied");
  await expect(row).toBeVisible();
  await expect(page.locator(".firm-group")).toHaveCount(1);
  await expect(page.locator(".follow-toggle")).toHaveCount(0);
});

test.describe("with no closing date", () => {
  // The routes below change what the server says, so nothing may answer for it.
  test.use({ serviceWorkers: "block" });

  test("\"Remind me if it gets a closing date\": on, saved, and off again; once there's a date it's the usual reminder", async ({ page, request, tokens, expectAccessible }, testInfo) => {
    // Houlihan Lokey's, as if the firm gave no date yet.
    const token = tokens[`settings-${testInfo.project.name}`];
    const auth = { Authorization: `Bearer ${token}` };
    await request.put("/api/progress/trackr%3A5", { headers: auth, data: { follow: false } });
    let dated = false;
    await page.route("**/api/me", async (route) => {
      const response = await route.fetch();
      const me = await response.json();
      if (!dated) for (const l of me.listings) if (l.key === "trackr:5") l.deadline = null;
      await route.fulfill({ response, json: me });
    });
    const following = async () => (await savedTracker(request, token)).progress["trackr:5"]?.follow ?? false;
    const all = () => page.getByRole("button", { name: /^All\b/ }).click();
    const row = card(page, "Houlihan Lokey");
    await page.goto(`/opportunities#t=${token}`);
    await all();
    const button = row.getByRole("button", { name: /^Remind me if it gets a closing date/ });
    await expect(button).toHaveAttribute("aria-pressed", "false");
    await expectAccessible();
    await button.click();
    await expect(page.getByText("If Houlihan Lokey gives a closing date in time, we’ll remind you before it. Some close without one, so don’t wait.")).toBeVisible();
    await expect(row.getByRole("button", { name: /^We’ll remind you if it gets a closing date/ })).toHaveAttribute("aria-pressed", "true");
    await expect.poll(following).toBe(true);

    // The morning a date turns up, it's followed already.
    dated = true;
    await page.reload();
    await all();
    const on = row.getByRole("button", { name: /^We’ll remind you before it closes/ });
    await expect(on).toHaveAttribute("aria-pressed", "true");
    await on.click();
    await expect(row.getByRole("button", { name: /^Remind me before it closes/ })).toBeVisible();
    await expect.poll(following).toBe(false);
  });
});

test("the morning email's \"See everything closing within 7 days\" opens the tracker on just that, whatever the type", async ({ page, tokens }) => {
  await page.goto(`/?soon=1#t=${tokens.reader}`);
  // The seed's one listing closing this week, and none of the later ones, internships or events.
  await expect(page.locator(".firm-group")).toHaveCount(1);
  await expect(page.locator(".firm-group")).toContainText("Goldman Sachs");
  await expect(page.getByRole("button", { name: /^All\b/ })).toHaveAttribute("aria-pressed", "true");
});

test("Settings says when there are changes to save, then saves them", async ({ page, request, tokens }, testInfo) => {
  const token = tokens[`settings-${testInfo.project.name}`];
  await page.goto(`/opportunities#t=${token}`);
  await page.locator("#gear").click();
  const settings = page.locator("#settings");
  await expect(settings.getByText("Unsaved changes")).toHaveCount(0);

  await settings.getByLabel("Your first name").fill(`Tester ${testInfo.project.name}`);
  await expect(settings.getByText("Unsaved changes")).toBeVisible();
  await settings.getByRole("button", { name: "Save changes" }).click();
  await expect(settings.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await expect(settings.getByText("Unsaved changes")).toHaveCount(0);
  await expect.poll(async () => (await savedTracker(request, token)).me.name).toBe(`Tester ${testInfo.project.name}`);
});

test("moving an application to Online test shows this site's drills for the firm's test", async ({ page, request, tokens }, testInfo) => {
  const token = await freshTracker(request, tokens[`practice-${testInfo.project.name}`]);
  // A Wonderlic-style run done before on this device: its best shows beside it.
  await page.addInitScript(() => localStorage.setItem("trackr-practice", JSON.stringify({ wonderlic: [{ f: "full", s: 31, m: 50, p: 62, l: "31 / 50", t: 1 }, { f: "full", s: 24, m: 50, p: 48, l: "24 / 50", t: 2 }] })));
  // Applied to Lazard (its test is usually Criteria's): on the board, then moved on.
  expect((await request.put(`/api/progress/${encodeURIComponent("trackr:6")}`, { headers: { Authorization: `Bearer ${token}` }, data: { status: "applied" } })).ok()).toBe(true);
  await page.goto(`/opportunities#t=${token}`);
  await page.getByRole("tab", { name: /^My applications/ }).click();
  await card(page, "Lazard").getByRole("button", { name: "Move to Online test" }).click();

  const lazard = card(page, "Lazard");
  await expect(lazard.getByText("Practise here")).toBeVisible();
  await expect(lazard.locator('a[href="/practice/wonderlic"]')).toContainText("best 31 / 50");
  await expect(lazard.getByRole("link", { name: "All 4 for Lazard" })).toHaveAttribute("href", "/practice#firm-lazard");
});

test("signed in, the site's links are in the header on a computer and behind Menu on a phone", async ({ page, tokens }, testInfo) => {
  // Only reads: the shared reader, so no other test's person is touched.
  const token = tokens.reader;
  await page.goto(`/opportunities#t=${token}`);
  await expect(page.getByRole("tab", { name: /^My applications/ })).toBeVisible();
  const menu = page.locator("#app-menu-button");
  if (testInfo.project.name === "desktop") {
    await expect(menu).toBeHidden();
    await expect(page.locator(".app-nav").getByRole("link", { name: "Practice" })).toBeVisible();
    return;
  }
  await expect(menu).toBeVisible();
  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#app-menu").getByRole("link", { name: /^Practice/ })).toHaveAttribute("href", "/practice");
  await page.keyboard.press("Escape");
  await expect(page.locator("#app-menu")).toBeHidden();
  await expect(menu).toBeFocused();
});
