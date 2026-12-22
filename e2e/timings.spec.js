import { test, expect } from "./helpers.js";

// Sharing how long firms take to reply (Pipeline.jsx, Settings.jsx): only
// ever on because someone said yes. What's noted and shown is test/timings.test.js.

test("asked once on the board; yes turns it on, and Settings turns it off again", async ({ page, request, tokens, expectAccessible }, testInfo) => {
  const headers = { Authorization: `Bearer ${tokens[`share1-${testInfo.project.name}`]}` };
  const shared = async () => (await (await request.get("/api/me", { headers })).json()).me.shareTimings;
  for (const key of ["trackr:1", "trackr:2", "trackr:6"]) await request.put(`/api/progress/${encodeURIComponent(key)}`, { headers, data: { status: "applied" } });
  await request.put("/api/me/settings", { headers, data: { shareTimings: false } });
  await page.goto(`/#t=${tokens[`share1-${testInfo.project.name}`]}&tab=mine`);
  const ask = page.getByRole("region", { name: "How long do firms take to reply?" });
  await expect(ask).toBeVisible();
  expect(await shared()).toBe(false);
  await expectAccessible();
  await ask.getByRole("button", { name: "Share my dates" }).click();
  await expect(ask).toHaveCount(0);
  await expect.poll(shared).toBe(true);

  await page.getByRole("button", { name: "Settings" }).first().click();
  const box = page.getByRole("checkbox", { name: /^Share when my applications move on/ });
  await expect(box).toBeChecked();
  await box.uncheck();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator("#settings-note")).toHaveText("Saved");
  expect(await shared()).toBe(false);
  // Answered already: not asked again.
  await page.reload();
  await expect(page.locator(".board-card").first()).toBeVisible();
  await expect(ask).toHaveCount(0);
});
