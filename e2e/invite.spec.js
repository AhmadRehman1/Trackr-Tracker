import { test, expect, savedTracker } from "./helpers.js";
import { LISTINGS, day } from "./seed.js";

// "Paste an invite email" on My applications (site/app/src/components/Invite.jsx).
// What it makes of different emails is in test/invite.test.js.

const GS = "trackr:1";
const LAZARD = "trackr:6";
const SECRET = "Your private reference is QX-7731-SAM";
const long = (n) => new Date(`${day(n)}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const TEST_EMAIL = `Subject: Your Goldman Sachs application\n\nDear Sam,\nThank you for applying to the Spring Week 2027. We are pleased to invite you to complete an online assessment. Please complete it by 11:59pm on ${long(9)}.\n${SECRET}\nhttps://tests.example.com/start?token=abc123`;

/** This test's own person (e2e/seed.js), with only these listings marked. */
async function someone(request, tokens, testInfo, who, marked) {
  const token = tokens[`invite${who}-${testInfo.project.name}`];
  const headers = { Authorization: `Bearer ${token}` };
  for (const { key } of LISTINGS) {
    expect((await request.put(`/api/progress/${encodeURIComponent(key)}`, { headers, data: { status: "not_started", note: "", nextStep: null, ...marked[key] } })).ok()).toBe(true);
  }
  return { token, saved: async (key) => (await savedTracker(request, token)).progress[key] };
}
const panel = (page) => page.getByRole("dialog", { name: "Paste an invite email" });
const open = async (page, token) => {
  await page.goto(token ? `/#t=${token}&tab=mine` : "/opportunities");
  if (!token) await page.getByRole("tab", { name: /^My applications/ }).click();
  await page.getByRole("button", { name: /^Paste an invite email/ }).click();
  await expect(panel(page)).toBeVisible();
};

test("an invite moves its application on, with its date and a note, and Undo puts all of it back", async ({ page, request, tokens }, testInfo) => {
  const { token, saved } = await someone(request, tokens, testInfo, 1, { [GS]: { status: "applied", note: "Used CV v3" }, [LAZARD]: { status: "applied" } });
  const sent = [];
  page.on("request", (r) => sent.push(`${r.url()} ${r.postData() ?? ""}`));
  await open(page, token);
  await panel(page).getByLabel("The email").fill(TEST_EMAIL);

  await expect(panel(page).getByLabel("Application")).toHaveValue(GS);
  await expect(panel(page).getByRole("radio", { name: "Online test" })).toBeChecked();
  await expect(panel(page).getByLabel("Test due")).toHaveValue(day(9));
  await expect(panel(page).getByText(/, in 9 days$/)).toBeVisible();
  await expect(panel(page).getByLabel(/^Add to its notes/)).toHaveValue("Test by 11:59pm");
  // Nothing has changed yet.
  expect((await saved(GS)).status).toBe("applied");

  await panel(page).getByRole("button", { name: "Move to Online test" }).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(page.getByRole("region", { name: /^Online test/ }).getByText("Goldman Sachs", { exact: true })).toBeVisible();
  await expect.poll(() => saved(GS)).toMatchObject({ status: "online_test", nextStep: day(9), note: "Used CV v3\nTest by 11:59pm" });
  // On screen, and clear of the header and (on phones) the stages under it.
  const firm = page.locator(".board-card").getByText("Goldman Sachs", { exact: true });
  await expect.poll(async () => {
    const top = (await firm.boundingBox()).y;
    const under = await page.evaluate(() => Math.max(...[".top", ".stage-bar"].map((s) => document.querySelector(s)?.getBoundingClientRect().bottom ?? 0)));
    return top >= under && top < page.viewportSize().height;
  }).toBe(true);
  // The email itself never left the device: not its words, its reference or its link.
  expect(sent.filter((s) => /QX-7731|abc123|pleased to invite/.test(decodeURIComponent(s)))).toEqual([]);

  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => saved(GS)).toMatchObject({ status: "applied", nextStep: null, note: "Used CV v3" });
  await expect(page.getByRole("region", { name: /^Applied/ }).getByText("Goldman Sachs", { exact: true })).toBeVisible();
});

test("what it found can be put right before saving", async ({ page, request, tokens }, testInfo) => {
  const { token, saved } = await someone(request, tokens, testInfo, 2, { [LAZARD]: { status: "online_test", nextStep: day(1) } });
  await open(page, token);
  await panel(page).getByLabel("The email").fill(`Wibble Capital would like to invite you to a phone interview on ${long(12)} at 10am.`);
  // A firm that isn't on the list: it asks, and says why.
  await expect(panel(page).getByText(/doesn’t name a firm on the list, so pick/)).toBeVisible();
  await panel(page).getByRole("button", { name: "Move to Interview" }).click();
  await expect(panel(page).getByRole("alert")).toHaveText("Choose which application it’s about.");
  await panel(page).getByLabel("Application").selectOption(LAZARD);
  await panel(page).getByLabel(/^Add to its notes/).fill("With Priya");
  await panel(page).getByLabel("Interview on").fill(day(13));
  // The note was written in: a new date leaves it alone.
  await expect(panel(page).getByLabel(/^Add to its notes/)).toHaveValue("With Priya");
  await panel(page).getByRole("button", { name: "Move to Interview" }).click();
  await expect.poll(() => saved(LAZARD)).toMatchObject({ status: "interview", nextStep: day(13), note: "With Priya" });
});

test("an email with nothing in it says so, and clears", async ({ page, request, tokens, expectAccessible }, testInfo) => {
  const { token } = await someone(request, tokens, testInfo, 3, { [GS]: { status: "applied" } });
  await open(page, token);
  await expectAccessible();
  const box = panel(page).getByLabel("The email");
  await box.fill("Your parcel is on its way and will arrive some time soon. Thanks for shopping with us.");
  await expect(panel(page).getByRole("heading", { name: "Nothing to go on in that" })).toBeVisible();
  await panel(page).getByRole("button", { name: "Clear and paste again" }).click();
  await expect(box).toHaveValue("");
  await expect(box).toBeFocused();
  await box.fill(TEST_EMAIL);
  await expect(panel(page).getByRole("heading", { name: "Check what it says" })).toBeVisible();
  await expectAccessible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  // Esc closes it, back on its button, with nothing saved.
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
  await expect(page.locator("#invite-open")).toBeFocused();
});

test("an email pasted anywhere on the board opens it, read", async ({ page, request, tokens }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "a keyboard's paste");
  const { token } = await someone(request, tokens, testInfo, 4, { [GS]: { status: "applied" } });
  await page.goto(`/#t=${token}&tab=mine`);
  await expect(page.locator(".board-card").first()).toBeVisible();
  await page.evaluate((text) => {
    const data = new DataTransfer();
    data.setData("text/plain", text);
    document.body.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true }));
  }, TEST_EMAIL);
  await expect(panel(page).getByRole("heading", { name: "Check what it says" })).toBeFocused();
  await expect(panel(page).getByLabel("Test due")).toHaveValue(day(9));
});

test("it works without an account, on this device", async ({ page }) => {
  await open(page, null);
  await panel(page).getByLabel("The email").fill(TEST_EMAIL);
  await panel(page).getByRole("button", { name: "Move to Online test" }).click();
  await expect(page.locator(".board-card").getByText("Goldman Sachs", { exact: true })).toBeVisible();
  // Kept for next time (a visitor's page opens on the list).
  await page.reload();
  await page.getByRole("tab", { name: /^My applications/ }).click();
  await expect(page.locator(".board-card").getByText("Goldman Sachs", { exact: true })).toBeVisible();
});
