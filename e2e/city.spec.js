import { test, expect, freshTracker } from "./helpers.js";

// /city: the front page's City for anyone. Someone with a tracker sees
// their own applications lit in it, and a way back instead of the sign-up form.

const toLights = (page) =>
  page.locator(".leg-mine").evaluate((el) => {
    const words = el.firstElementChild;
    scrollTo({ top: el.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(words).top) + 0.5 * (el.offsetHeight - words.offsetHeight), behavior: "instant" });
  });

test("with a tracker, /city lights your own applications and leaves the tracker as it was", async ({ page, request, tokens, expectAccessible }, testInfo) => {
  const token = await freshTracker(request, tokens[`city-${testInfo.project.name}`]);
  const mark = (key, status) => request.put(`/api/progress/${encodeURIComponent(key)}`, { headers: { Authorization: `Bearer ${token}` }, data: { status, note: "" } });
  await mark("trackr:1", "applied");
  await mark("trackr:5", "interview");
  await mark("trackr:6", "rejected");
  await page.addInitScript((t) => localStorage.setItem("tracker-token", t), token);
  await page.goto("/city");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/in one place/);
  await expect(page.locator("#join-form")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Open your tracker" })).toHaveAttribute("href", "/");
  await expect(page.locator(".leg-mine")).toContainText("The 2 programmes you’ve applied to that are still listed");
  await expect(page.locator(".leg-mine")).not.toContainText("An example");
  await expect(page.locator(".sky-label")).toHaveText([/Houlihan Lokey.*Interview/, /Goldman Sachs.*Applied/]);
  await toLights(page);
  await expect(page.locator(".leg-mine h2")).toHaveText("These lights are yours.");
  await expect(page.locator(".leg-mine h2")).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await expectAccessible();
  // Still signed in: the way back is the tracker itself.
  await page.locator(".leg-mine .leg-more").click();
  await expect(page.getByRole("tab", { name: /My applications/ })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("tracker-token"))).toBe(token);
});

test("without a tracker, or when it can't be read, /city shows the example and the sign-up form is where it was", async ({ page }) => {
  await page.goto("/city");
  await expect(page.locator("#join-form")).toBeVisible();
  await expect(page.locator(".leg-mine")).toContainText("An example, using programmes open today.");
  // An old or broken link on the device: the City still shows.
  await page.evaluate(() => localStorage.setItem("tracker-token", "not-a-real-one"));
  await page.reload();
  await expect(page.locator(".leg-mine")).toContainText("An example, using programmes open today.");
  await expect(page.getByRole("link", { name: "Open your tracker" })).toBeVisible();
});
