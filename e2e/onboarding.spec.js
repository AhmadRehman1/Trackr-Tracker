import { test, expect, savedTracker } from "./helpers.js";

// Setting up (site/app/src/components/Onboarding.jsx): what someone new
// sees the first time they open their link. The whole way through, with
// the mouse, is in signup.spec.js; these are the other ways through it.

const MAIL = `http://127.0.0.1:${process.env.E2E_MAIL_PORT ?? 8790}`;

/** Someone new each run: signs up and gets their personal link (from e2e/fake-mail.js). */
async function newPerson(request, who, testInfo) {
  const address = `${who}-${testInfo.project.name}-${Date.now()}-${testInfo.retry}@example.com`;
  expect((await request.post("/api/login", { data: { email: address } })).ok()).toBe(true);
  let res;
  await expect.poll(async () => (res = await request.get(`${MAIL}/sent?to=${encodeURIComponent(address)}`)).status()).toBe(200);
  const link = (await res.json()).text.match(/http:\/\/127\.0\.0\.1:\d+\/#t=[\w-]+/)[0];
  return { address, link, token: link.split("#t=")[1] };
}

const stepOne = (page) => page.getByRole("heading", { name: "Step 1 of 3: What year are you in?" });

test("setting up with the keyboard alone", async ({ page, request }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "keyboard");
  const { link, token } = await newPerson(request, "keys", testInfo);
  await page.goto(link);
  // The question's heading has the focus, so a screen reader starts there.
  await expect(stepOne(page)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("radio", { name: "First year" })).toBeFocused();
  // Arrow keys move through the years, as in any radio group.
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("radio", { name: "Second year" })).toBeChecked();
  await page.keyboard.press("Tab");
  await page.keyboard.type("Kai");
  await page.keyboard.press("Enter");
  // Enter goes on to the next question, whose heading takes the focus.
  await expect(page.getByRole("heading", { name: /Step 2 of 3/ })).toBeFocused();
  await page.keyboard.press("Tab");
  // Spring weeks and insight days is ticked for a second year (insight days are
  // what they usually apply for): Space unticks it, and again ticks it.
  const spring = page.getByRole("checkbox", { name: /^Spring weeks and insight days/ });
  await expect(spring).toBeChecked();
  await page.keyboard.press("Space");
  await expect(spring).not.toBeChecked();
  await page.keyboard.press("Space");
  await expect(spring).toBeChecked();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: /Step 3 of 3/ })).toBeFocused();
  await page.keyboard.press("Tab");
  // New sign-ups start on weekly; up is every morning.
  await page.keyboard.press("ArrowUp");
  await expect(page.getByRole("radio", { name: /^Every morning/ })).toBeChecked();
  await page.keyboard.press("Enter");
  // The tracker's own greeting, there once it's saved: the sample email in the last question says "Good morning, Kai." too.
  await expect(page.locator("#hello")).toHaveText(/^Good (morning|afternoon|evening), Kai\.$/);
  expect((await savedTracker(request, token)).me).toMatchObject({ year: "second", frequency: "daily", chosen: true });
  expect((await savedTracker(request, token)).me.types).toContain("spring");
});

test("skipping halfway keeps what was picked; leaving before that asks again next time", async ({ page, request }, testInfo) => {
  const { link, token } = await newPerson(request, "skip", testInfo);
  await page.goto(link);
  await page.getByRole("radio", { name: "Second year" }).check();
  await page.getByRole("button", { name: "Choose topics" }).click();
  // Gone before finishing: nothing saved, so it asks again from the start.
  await page.reload();
  await expect(stepOne(page)).toBeVisible();
  expect((await savedTracker(request, token)).me.chosen).toBe(false);

  await page.getByRole("radio", { name: "Second year" }).check();
  await page.getByRole("button", { name: "Choose topics" }).click();
  await page.getByRole("checkbox", { name: /^Placement years/ }).uncheck();
  await page.getByRole("button", { name: "Skip for now" }).click();
  await expect(page.getByText("Set up your emails any time in Settings.")).toBeVisible();
  // What they'd picked so far is kept; how often stays as it was.
  expect((await savedTracker(request, token)).me).toMatchObject({ year: "second", types: ["insight", "events", "internships"], frequency: "weekly", emailsOn: true, chosen: true });
  // The list opens on the first of them: insight days are under Spring weeks.
  await expect(page.locator(".type-tab[aria-pressed='true']")).toHaveAttribute("data-type", "spring");
});

test("a save that fails says so, keeps the answers, and works when tried again", async ({ page, request }, testInfo) => {
  const { link, token } = await newPerson(request, "offline", testInfo);
  await page.goto(link);
  await page.getByRole("radio", { name: "First year" }).check();
  await page.getByRole("button", { name: "Choose topics" }).click();
  await page.getByRole("button", { name: "Choose how often" }).click();
  // The next save fails, as it does with no signal.
  await page.evaluate(() => {
    const real = window.fetch;
    window.fetch = (url, init) => {
      if (String(url).includes("/api/me/settings")) {
        window.fetch = real;
        return Promise.reject(new TypeError("Load failed"));
      }
      return real(url, init);
    };
  });
  await page.getByRole("radio", { name: /^No emails/ }).check();
  await page.getByRole("button", { name: "Open my tracker" }).click();
  await expect(page.getByRole("alert")).toHaveText("Couldn’t save that: check your connection and try again.");
  await expect(page.getByRole("radio", { name: /^No emails/ })).toBeChecked();
  await page.getByRole("button", { name: "Open my tracker" }).click();
  await expect(page.getByText("You’re all set. Turn emails on any time in Settings.")).toBeVisible();
  // No emails: off, and the footer says so.
  expect((await savedTracker(request, token)).me).toMatchObject({ emailsOn: false, year: "first", chosen: true });
  await expect(page.locator("#emails-state")).toHaveText("Emails are off.");
});

test("someone who came from \"Fewer emails?\" gets that question, not setting up", async ({ page, request }, testInfo) => {
  const { token } = await newPerson(request, "fewer", testInfo);
  await page.goto(`/#t=${token}&stop=1`);
  // New sign-ups are weekly, so it offers to stop them.
  await expect(page.getByRole("heading", { name: "Stop the emails?" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /What year are you in/ })).toHaveCount(0);
});
