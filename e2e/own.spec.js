import { test, expect } from "./helpers.js";

// What only someone with a tracker uses (Settings, and setting up) is a file
// of its own (Own.jsx), fetched beside their listings.

const OWN = /\/assets\/Own-[\w-]+\.js/;

test("a visitor never downloads it; someone with a tracker has it before they ask", async ({ page, tokens }, testInfo) => {
  const asked = [];
  page.on("request", (r) => OWN.test(r.url()) && asked.push(r.url()));
  await page.goto("/");
  await expect(page.locator("#hero")).toBeVisible();
  await page.goto("/opportunities");
  await expect(page.locator("#cards")).toContainText("Goldman Sachs");
  expect(asked).toEqual([]);
  await page.goto(`/#t=${tokens[`own-${testInfo.project.name}`]}`);
  await expect(page.locator("#gear")).toBeVisible();
  await expect.poll(() => asked.length).toBe(1);
});

test.describe("with no way to reach it", () => {
  // Offline mode's service worker fetches for the page once it's running, out of reach of page.route.
  test.use({ serviceWorkers: "block" });
  test("the tracker still opens, and Settings says why it can't", async ({ page, tokens }, testInfo) => {
    await page.route(OWN, (route) => route.abort());
    await page.goto(`/#t=${tokens[`own-${testInfo.project.name}`]}`);
    await expect(page.locator("#cards")).toContainText("Goldman Sachs");
    await page.locator("#gear").click();
    await expect(page.getByText("Couldn’t open Settings. Check your connection and try again.")).toBeVisible();
    await expect(page.locator("#settings")).toHaveCount(0);
    await page.unroute(OWN);
    await page.reload();
    await page.locator("#gear").click();
    await expect(page.locator("#settings")).toBeVisible();
  });
});

test("the browser's offer to install the app, made before Settings is there, is still in it", async ({ page, tokens }, testInfo) => {
  await page.goto(`/#t=${tokens[`own-${testInfo.project.name}`]}`);
  await expect(page.locator("#gear")).toBeVisible();
  await page.evaluate(() => {
    const offer = new Event("beforeinstallprompt", { cancelable: true });
    offer.prompt = () => (window.offered = true);
    offer.userChoice = Promise.resolve({ outcome: "accepted" });
    dispatchEvent(offer);
  });
  await page.locator("#gear").click();
  const button = page.getByRole("button", { name: "Install app" });
  await button.click();
  expect(await page.evaluate(() => window.offered)).toBe(true);
  await expect(button).toHaveCount(0);
});
