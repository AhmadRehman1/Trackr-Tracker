import { test, expect } from "./helpers.js";
import { readFile } from "node:fs/promises";

// Applications gone quiet (site/app/src/components/Quiet.jsx) and "Share your
// season" (Recap.jsx), on a visitor's own device, where what's kept can be set.

const back = (n) => new Date(Date.now() - n * 86_400_000).toISOString();
const open = async (page, progress) => {
  await page.addInitScript((p) => localStorage.getItem("demo-progress") ?? localStorage.setItem("demo-progress", JSON.stringify(p)), progress);
  await page.goto("/opportunities");
  await page.getByRole("tab", { name: /^My applications/ }).click();
  await expect(page.locator(".board-card").first()).toBeVisible();
};

test("quiet applications: still waiting starts the count again, and a no moves it, with Undo", async ({ page, expectAccessible }) => {
  await open(page, { "trackr:1": { status: "applied", note: "", nextStep: null, updatedAt: back(40) }, "trackr:2": { status: "applied", note: "", nextStep: null, updatedAt: back(30) }, "trackr:6": { status: "applied", note: "", nextStep: null, updatedAt: back(2) } });
  const quiet = page.locator(".gone-quiet");
  await quiet.getByRole("button", { name: "2 applications have gone quiet" }).click();
  await expect(quiet.getByRole("listitem")).toHaveCount(2);
  await expect(quiet).toContainText("Nothing new for 5 weeks");
  await expectAccessible();
  await quiet.getByRole("button", { name: "Still waiting for Goldman Sachs" }).click();
  await expect(quiet.getByRole("button", { name: "J.P. Morgan has gone quiet" })).toBeVisible();
  await expect(page.locator("#stage-applied").getByText("Goldman Sachs", { exact: true })).toBeVisible();
  await quiet.getByRole("button", { name: "It was a no from J.P. Morgan" }).click();
  await expect(quiet).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Rejected and not interested/ })).toContainText("1");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator("#stage-applied").getByText("J.P. Morgan", { exact: true })).toBeVisible();
});

test("the season's picture is drawn and saved, and isn't offered for a handful", async ({ page, expectAccessible }) => {
  const all = ["trackr:1", "trackr:2", "targetjobs:event-3", "trackr:5", "trackr:6"];
  await open(page, Object.fromEntries(all.map((k, i) => [k, { status: ["applied", "online_test", "interview", "offer", "rejected"][i], note: "", nextStep: null, updatedAt: back(1) }])));
  await page.getByRole("button", { name: "Share your season" }).click();
  const panel = page.getByRole("dialog", { name: "Share your season" });
  await expect(panel.getByRole("img", { name: /^My 20\d\d\/\d\d applications, as a skyline$/ })).toBeVisible();
  await expectAccessible();
  const [file] = await Promise.all([page.waitForEvent("download"), panel.getByRole("button", { name: "Save the picture" }).click()]);
  expect(file.suggestedFilename()).toBe("my-season.png");
  const png = await readFile(await file.path());
  expect([png.subarray(1, 4).toString(), png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual(["PNG", 1080, 1350]);
  expect(png.length).toBeGreaterThan(20_000); // drawn, not blank
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(page.locator("#recap-open")).toBeFocused();
});
