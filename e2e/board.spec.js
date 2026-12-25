import { test, expect, savedTracker, settled } from "./helpers.js";
import { LISTINGS, day } from "./seed.js";

// My applications (site/app/src/components/Pipeline.jsx, BoardCard.jsx):
// moving a card by drag, by button and by keyboard, its dates, and two tabs
// open on the same tracker.

const GS = "trackr:1";
const LAZARD = "trackr:6";
const HL = "trackr:5";

/**
 * This test's own person (e2e/seed.js: `board1`, `board2`..., one for each
 * browser), with only these listings marked. Never added here: sending
 * /api/admin/people a list takes off everyone who isn't on it.
 */
async function someone(request, tokens, testInfo, who, marked) {
  const token = tokens[`board${who}-${testInfo.project.name}`];
  const headers = { Authorization: `Bearer ${token}` };
  const clear = { status: "not_started", note: "", nextStep: null };
  for (const { key } of LISTINGS) {
    const data = { ...clear, ...marked[key] };
    expect((await request.put(`/api/progress/${encodeURIComponent(key)}`, { headers, data })).ok()).toBe(true);
  }
  return { token, saved: async (key) => (await savedTracker(request, token)).progress[key] };
}

/** A firm's card on the board (not its row under "This week"). */
const card = (page, firm) => page.locator(".board-card").filter({ has: page.getByText(firm, { exact: true }) });
const stage = (page, name) => page.getByRole("region", { name: new RegExp(`^${name}`) });
const openBoard = async (page, token) => {
  await page.goto(`/#t=${token}&tab=mine`);
  await expect(page.getByRole("tab", { name: /^My applications/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".board-card").first()).toBeVisible();
  await page.evaluate(() => document.getElementById("tab-mine").scrollIntoView({ block: "center", behavior: "instant" }));
  // Settled: a card still rising isn't where it was measured.
  await page.waitForTimeout(700);
};

/** Drags a card by its programme's link to the middle of `target`, without letting go. */
async function pickUp(page, firm, target) {
  const from = await card(page, firm).locator(".title").boundingBox();
  await page.mouse.move(from.x + 12, from.y + 6);
  await page.mouse.down();
  await page.mouse.move(from.x + 30, from.y + 20, { steps: 3 });
  const to = await target.boundingBox();
  await page.mouse.move(to.x + to.width / 2, to.y + Math.min(to.height / 2, 200), { steps: 6 });
}

test.describe("dragging, with a mouse", () => {
  test.beforeEach(({}, testInfo) => test.skip(testInfo.project.name !== "desktop", "a mouse and side-by-side stages"));

  test("a card dropped on another stage is saved there, and Undo puts it back", async ({ page, request, tokens }, testInfo) => {
    const { token, saved } = await someone(request, tokens, testInfo, 1, { [GS]: { status: "applied" }, [LAZARD]: { status: "applied" } });
    await openBoard(page, token);
    await pickUp(page, "Goldman Sachs", page.locator("#stage-interview"));
    await expect(page.locator("#stage-interview")).toHaveAttribute("data-over", "");
    await page.mouse.up();

    await expect(stage(page, "Interview").getByText("Goldman Sachs", { exact: true })).toBeVisible();
    await expect(stage(page, "Applied").getByText("Goldman Sachs", { exact: true })).toHaveCount(0);
    await expect.poll(async () => (await saved(GS)).status).toBe("interview");
    // It was held by a link: letting go isn't a click on it.
    expect(page.context().pages()).toHaveLength(1);
    await expect(page.locator(".board-ghost")).toHaveCount(0);
    // An interview needs its date, so the card is open on it.
    await expect(card(page, "Goldman Sachs").getByLabel("Interview on")).toBeVisible();

    await expect(page.getByText("Goldman Sachs moved to Interview.")).toBeVisible();
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(stage(page, "Applied").getByText("Goldman Sachs", { exact: true })).toBeVisible();
    await expect.poll(async () => (await saved(GS)).status).toBe("applied");
  });

  test("Rejected and Not interested wait at the foot of the screen while a card is held", async ({ page, request, tokens }, testInfo) => {
    const { token, saved } = await someone(request, tokens, testInfo, 2, { [GS]: { status: "applied" }, [LAZARD]: { status: "applied" } });
    await openBoard(page, token);
    const tray = page.locator(".drop-tray");
    await expect(tray).toHaveCount(0);
    const from = await card(page, "Goldman Sachs").locator(".firm").boundingBox();
    await page.mouse.move(from.x + 5, from.y + 5);
    await page.mouse.down();
    await page.mouse.move(from.x + 40, from.y + 40, { steps: 3 });
    const to = await tray.getByText("Rejected").boundingBox();
    await page.mouse.move(to.x + 20, to.y + 20, { steps: 5 });
    await page.mouse.up();
    await expect(tray).toHaveCount(0);
    await expect.poll(async () => (await saved(GS)).status).toBe("rejected");
    await expect(page.getByRole("button", { name: /^Rejected and not interested/ })).toContainText("1");
  });

  test("Escape, or letting go anywhere else, changes nothing, and a plain click still opens the link", async ({ page, request, tokens }, testInfo) => {
    const { token, saved } = await someone(request, tokens, testInfo, 3, { [GS]: { status: "applied" } });
    const puts = [];
    page.on("request", (r) => r.method() === "PUT" && r.url().includes("/api/progress/") && puts.push(r.url()));
    await openBoard(page, token);
    await pickUp(page, "Goldman Sachs", page.locator("#stage-offer"));
    await page.keyboard.press("Escape");
    await expect(page.locator(".board-ghost")).toHaveCount(0);
    await page.mouse.up();
    // Back over its own stage.
    await pickUp(page, "Goldman Sachs", page.locator("#stage-applied"));
    await page.mouse.up();
    await expect(page.locator(".board-ghost")).toHaveCount(0);
    await expect(stage(page, "Applied").getByText("Goldman Sachs", { exact: true })).toBeVisible();
    expect(puts).toEqual([]);
    expect((await saved(GS)).status).toBe("applied");
    await card(page, "Goldman Sachs").locator(".firm").click();
    await expect(page).toHaveURL(/\/firms\/goldman-sachs$/);
  });

  test("a drop that can't be saved says so and is sent again, like any other change", async ({ page, request, tokens }, testInfo) => {
    const { token, saved } = await someone(request, tokens, testInfo, 4, { [GS]: { status: "applied" } });
    let fail = true;
    await page.route("**/api/progress/**", (route) => (fail ? route.fulfill({ status: 503, json: { error: "Down" } }) : route.continue()));
    await openBoard(page, token);
    await pickUp(page, "Goldman Sachs", page.locator("#stage-offer"));
    await page.mouse.up();
    await expect(page.locator("#save")).toHaveText("Offline, will retry…");
    await expect(stage(page, "Offer").getByText("Goldman Sachs", { exact: true })).toBeVisible();
    fail = false;
    await expect.poll(async () => (await saved(GS)).status, { timeout: 10_000 }).toBe("offer");
    await expect(page.locator("#save")).toHaveText("Saved");
  });
});

test("with the keyboard alone: the card's menu moves it to any stage, and the focus goes with it", async ({ page, request, tokens }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "keyboard");
  const { token, saved } = await someone(request, tokens, testInfo, 5, { [GS]: { status: "applied" }, [LAZARD]: { status: "applied" } });
  await openBoard(page, token);
  const gs = card(page, "Goldman Sachs");
  await gs.getByRole("button", { name: /^Details/ }).focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(gs.getByRole("button", { name: /^Move to Online test/ })).toBeFocused();
  await page.keyboard.press("Tab");
  const menu = gs.getByLabel("Status");
  await expect(menu).toBeFocused();
  await expect(menu).toHaveValue("applied");
  // Typing a stage's name picks it, as in any menu.
  await page.keyboard.type("Interview");
  await expect(stage(page, "Interview").getByText("Goldman Sachs", { exact: true })).toBeVisible();
  await expect(card(page, "Goldman Sachs").getByLabel("Status")).toBeFocused();
  await expect.poll(async () => (await saved(GS)).status).toBe("interview");
});

test("a test's date doesn't turn into the interview's; Undo brings it back", async ({ page, request, tokens }, testInfo) => {
  const { token, saved } = await someone(request, tokens, testInfo, 6, { [GS]: { status: "online_test", nextStep: day(-2) } });
  await openBoard(page, token);
  await expect(card(page, "Goldman Sachs").getByText("Overdue")).toBeVisible();
  await card(page, "Goldman Sachs").getByRole("button", { name: /^Move to Interview/ }).click();
  await expect.poll(() => saved(GS)).toMatchObject({ status: "interview", nextStep: null });
  await expect(page.locator(".welcome")).not.toContainText("has passed");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => saved(GS)).toMatchObject({ status: "online_test", nextStep: day(-2) });
});

test("typing a date saves the date, not the years on the way to it", async ({ page, request, tokens }, testInfo) => {
  const { token, saved } = await someone(request, tokens, testInfo, 7, { [GS]: { status: "applied" }, [LAZARD]: { status: "applied" } });
  const dates = [];
  page.on("request", (r) => r.method() === "PUT" && dates.push(r.postDataJSON().nextStep));
  await openBoard(page, token);
  const lazard = card(page, "Lazard");
  await lazard.getByRole("button", { name: /^Add next step/ }).click();
  const field = lazard.getByLabel("Next step on");
  await expect(field).toBeFocused();
  const [y, m, d] = day(3).split("-");
  if (testInfo.project.name === "iphone") {
    // An iPhone has a picker, not a field you type in. Its value is set as typing would on
    // the way, so a half-typed year is still refused there.
    for (const value of [`000${y[0]}-${m}-${d}`, `00${y.slice(0, 2)}-${m}-${d}`, `0${y.slice(0, 3)}-${m}-${d}`, day(3)]) {
      await field.evaluate((el, value) => {
        el.value = value;
        for (const name of ["input", "change"]) el.dispatchEvent(new Event(name, { bubbles: true }));
      }, value);
    }
  } else {
    // The order the browser's field asks for (day first in the UK, month first in the US).
    const order = await page.evaluate(() => new Intl.DateTimeFormat().formatToParts(new Date()).filter((p) => p.type !== "literal").map((p) => p.type));
    await page.keyboard.type(order.map((part) => ({ day: d, month: m, year: y })[part]).join(""), { delay: 30 });
  }
  await expect(lazard.getByText("In 3 days")).toBeVisible();
  // The dated one goes first, but only once you've left the field.
  await expect(page.locator("#stage-applied .firm").first()).toHaveText("Goldman Sachs");
  await field.blur();
  await expect(page.locator("#stage-applied .firm").first()).toHaveText("Lazard");
  await expect.poll(async () => (await saved(LAZARD)).nextStep).toBe(day(3));
  expect(dates).toEqual([day(3)]);
});

test("on a phone every stage is one tap away, and the bar shows which one you're in", async ({ page, request, expectAccessible, tokens }, testInfo) => {
  test.skip(testInfo.project.name === "desktop", "wide screens show every stage at once");
  const { token } = await someone(request, tokens, testInfo, 8, { [GS]: { status: "interview", nextStep: day(2) }, [LAZARD]: { status: "online_test" }, [HL]: { status: "applied" }, "trackr:2": { status: "applied" } });
  await openBoard(page, token);
  const bar = page.getByRole("navigation", { name: "Stages" });
  await expect(bar.getByRole("button", { name: /Offer/ })).toBeDisabled();
  await bar.getByRole("button", { name: /Applied/ }).click();
  await expect(bar.getByRole("button", { name: /Applied/ })).toHaveAttribute("aria-current", "true");
  await expect(page.getByRole("heading", { name: /^Applied/ })).toBeInViewport();
  // The heading isn't hidden under the bar, and the bar isn't under the header.
  const [head, nav, title] = await Promise.all([page.locator("header.top, .top").first().boundingBox(), bar.boundingBox(), page.getByRole("heading", { name: /^Applied/ }).boundingBox()]);
  expect(nav.y).toBeGreaterThanOrEqual(head.y + head.height - 2);
  expect(nav.y).toBeLessThanOrEqual(head.y + head.height + 2);
  expect(title.y).toBeGreaterThanOrEqual(nav.y + nav.height);
  // Scrolling back up, it follows.
  await page.evaluate(() => document.getElementById("stage-interview").scrollIntoView({ block: "start", behavior: "instant" }));
  await expect(bar.getByRole("button", { name: /Interview/ })).toHaveAttribute("aria-current", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  await expectAccessible();
});

test("the board has no accessibility violations, folded or open", async ({ page, request, expectAccessible, tokens }, testInfo) => {
  const { token } = await someone(request, tokens, testInfo, 9, { [GS]: { status: "online_test", nextStep: day(1), note: "Used CV v3" }, [LAZARD]: { status: "offer" }, [HL]: { status: "applied" } });
  await openBoard(page, token);
  await expectAccessible();
  await card(page, "Goldman Sachs").getByRole("button", { name: /^Details/ }).click();
  await expect(card(page, "Goldman Sachs").getByLabel("Notes")).toHaveValue("Used CV v3");
  // From a set place: a card half under the stage bar counts as a small target
  // (as under any fixed header), and a click can leave one there.
  await page.evaluate(() => document.getElementById("tab-mine").scrollIntoView({ block: "center", behavior: "instant" }));
  await expectAccessible();
});

test("two tabs open: a change in one shows in the other, and neither undoes it", async ({ page, context, request, tokens }, testInfo) => {
  const { token, saved } = await someone(request, tokens, testInfo, 10, { [GS]: { status: "applied" }, [LAZARD]: { status: "applied" } });
  await openBoard(page, token);
  const other = await context.newPage();
  await openBoard(other, token);
  await card(other, "Goldman Sachs").getByRole("button", { name: /^Move to Online test/ }).click();
  await expect.poll(async () => (await saved(GS)).status).toBe("online_test");
  await page.bringToFront();
  await expect(stage(page, "Online test").getByText("Goldman Sachs", { exact: true })).toBeVisible();
  await other.close();
});

test("offline, a change waits on this device, survives another tab, and is saved the moment the signal's back", async ({ page, context, request, browserName, tokens }, testInfo) => {
  test.skip(browserName !== "chromium", "going offline with a service worker: Chromium only");
  const { token, saved } = await someone(request, tokens, testInfo, 11, { [GS]: { status: "applied" } });
  await openBoard(page, token);
  await context.setOffline(true);
  await card(page, "Goldman Sachs").getByRole("button", { name: /^Move to Online test/ }).click();
  await expect(page.locator("#save")).toHaveText("Offline, will retry…");
  // Long enough that its next try would be seconds away.
  await page.waitForTimeout(3500);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("tracker-outbox")).outbox)).toEqual({ [GS]: { status: "online_test" } });
  await context.setOffline(false);
  await expect.poll(async () => (await saved(GS)).status, { timeout: 2500 }).toBe("online_test");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("tracker-outbox"))).toBeNull();
});

test("the email's link opens My applications, and Back from a firm's page returns there", async ({ page, request, tokens }, testInfo) => {
  const { token } = await someone(request, tokens, testInfo, 12, { [GS]: { status: "applied" } });
  await openBoard(page, token);
  await card(page, "Goldman Sachs").locator(".firm").click();
  await expect(page).toHaveURL(/\/firms\/goldman-sachs$/);
  await page.goBack();
  await expect(page.getByRole("tab", { name: /^My applications/ })).toHaveAttribute("aria-selected", "true");
  await page.reload();
  await expect(page.getByRole("tab", { name: /^My applications/ })).toHaveAttribute("aria-selected", "true");
});

test("This week puts today first, and a closing row finds the firm in the list", async ({ page, request, tokens }, testInfo) => {
  const { token } = await someone(request, tokens, testInfo, 13, { [LAZARD]: { status: "online_test", nextStep: day(0) }, [HL]: { status: "online_test", nextStep: day(-3) } });
  await openBoard(page, token);
  const week = page.getByRole("region", { name: "This week" });
  await expect(week.getByRole("listitem").first()).toContainText("Lazard");
  await expect(page.locator(".welcome-lede")).toContainText("Your Lazard test is today");
  await expect(week.getByRole("listitem").filter({ hasText: "Lazard" }).getByRole("link", { name: /^Practise/ })).toHaveAttribute("href", "/practice#firm-lazard");
  await week.getByRole("button", { name: /Goldman Sachs/ }).click();
  await expect(page.getByRole("tab", { name: /^Opportunities/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByLabel("Search", { exact: true })).toHaveValue("Goldman Sachs");
  // The programme's own row in the list, not the row just pressed, which names it too and is still on screen until the page moves.
  await expect(page.locator("#cards li.card").filter({ hasText: "Spring Week 2027" })).toBeInViewport({ ratio: 0.9 });
  // The week is still your week, whatever the list is searching for.
  await expect(week.getByRole("listitem").first()).toContainText("Lazard");
});

test.describe("the board's code still on its way", () => {
  // Or it would answer for the route below.
  test.use({ serviceWorkers: "block" });

  test("a date pressed under This week, from the list, still finds its card once the board is drawn", async ({ page, request, tokens }, testInfo) => {
    // The same person as above, with the same dates, so it doesn't matter which runs first.
    const { token } = await someone(request, tokens, testInfo, 13, { [LAZARD]: { status: "online_test", nextStep: day(0) }, [HL]: { status: "online_test", nextStep: day(-3) } });
    await page.route(/\/assets\/Pipeline[^/]*\.js/, async (route) => {
      await new Promise((r) => setTimeout(r, 2500));
      await route.continue();
    });
    await page.goto(`/#t=${token}`);
    await page.getByRole("region", { name: "This week" }).getByRole("button", { name: /Lazard/ }).click();
    await expect(page.getByRole("tab", { name: /^My applications/ })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(".board-card")).toHaveCount(0);
    await expect(card(page, "Lazard")).toBeInViewport({ ratio: 0.5 });
  });
});

test("deleting a tracker leaves nothing of it on the device", async ({ page, request }, testInfo) => {
  // Someone who signed up themselves (people the owner added ask the owner).
  const email = `leaver-${testInfo.testId}-${testInfo.repeatEachIndex}-${testInfo.retry}@example.com`;
  expect((await request.post("/api/login", { data: { email } })).ok()).toBe(true);
  let mail;
  await expect.poll(async () => (mail = await request.get(`http://127.0.0.1:${process.env.E2E_MAIL_PORT ?? 8790}/sent?to=${encodeURIComponent(email)}`)).status()).toBe(200);
  const token = (await mail.json()).text.match(/#t=([\w-]+)/)[1];
  await page.goto(`/#t=${token}`);
  await page.getByRole("button", { name: "Skip for now" }).click();
  await page.evaluate((t) => {
    localStorage.setItem("tracker-outbox", JSON.stringify({ token: t, outbox: { "trackr:1": { note: "Private" } } }));
    localStorage.setItem("tracker-token-before", "an-older-link");
  }, token);
  await page.getByRole("button", { name: "Settings" }).click();
  page.on("dialog", (d) => d.accept());
  // Settings unfolds as the page scrolls to it: a click before that's done can miss.
  const remove = page.getByRole("button", { name: "Delete my tracker" });
  await settled(remove);
  await remove.click();
  await expect(page.getByText("Your tracker has been deleted.")).toBeVisible();
  const kept = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("tracker-") && k !== "tracker-view"));
  expect(kept).toEqual([]);
});

test("tabbing backwards up the board, what has the focus is never under the header, the stage bar or a stage's heading", async ({ page, request, tokens }, testInfo) => {
  const { token } = await someone(request, tokens, testInfo, 14, Object.fromEntries(LISTINGS.map(({ key }, i) => [key, { status: "applied", nextStep: day(10 + i) }])));
  await openBoard(page, token);
  await page.locator(".board-card select").last().focus();
  let stops = 0;
  for (let i = 0; i < 40; i++) {
    const seen = await page.evaluate(() => {
      const at = document.activeElement;
      if (!at.closest(".board-card")) return null;
      const box = at.getBoundingClientRect();
      const top = document.elementFromPoint(box.left + box.width / 2, box.top + 3);
      return { what: `${at.className || at.tagName} of ${at.closest(".board-card").id}`, clear: at.contains(top) || at.parentElement.contains(top) };
    });
    if (!seen) break;
    stops++;
    expect(seen).toEqual({ what: seen.what, clear: true });
    await page.keyboard.press("Shift+Tab");
    await page.waitForTimeout(50);
  }
  expect(stops).toBeGreaterThan(15);
});

test("the figures at the top are your own totals, whatever the list is searching for", async ({ page, request, tokens }, testInfo) => {
  const { token } = await someone(request, tokens, testInfo, 15, { [GS]: { status: "applied" } });
  await page.goto(`/#t=${token}`);
  const figures = page.locator(".welcome-figures");
  await expect(figures).toContainText("applied");
  const before = await figures.innerText();
  await page.getByRole("searchbox").first().fill("Lazard");
  await expect(page.getByText("Houlihan Lokey", { exact: true })).toHaveCount(0);
  expect(await figures.innerText()).toBe(before);
});

test("a message with Undo waits while the mouse is on it", async ({ page, request, tokens }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "a mouse");
  const { token } = await someone(request, tokens, testInfo, 16, { [GS]: { status: "applied" } });
  await openBoard(page, token);
  await card(page, "Goldman Sachs").getByRole("button", { name: /^Move to Online test/ }).click();
  const undo = page.getByRole("button", { name: "Undo" });
  await undo.hover();
  await page.waitForTimeout(9000);
  await expect(undo).toBeVisible();
  await page.mouse.move(5, 5);
  await expect(undo).toBeHidden({ timeout: 10_000 });
});
