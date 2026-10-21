import { test, expect, card } from "./helpers.js";

test.describe("keyboard", () => {
  test.skip(({ viewport }) => viewport.width < 1024, "the header dropdowns are desktop only; phones use the menu");

  test("the header dropdowns open with Enter and close with Escape, returning focus", async ({ page }) => {
    await page.goto("/faq.html");
    for (const name of ["Product", "Resources"]) {
      const toggle = page.getByRole("button", { name });
      await toggle.focus();
      await page.keyboard.press("Enter");
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
      await page.keyboard.press("Escape");
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await expect(toggle).toBeFocused();
    }
  });

  test("Tab reaches a listing's status, with the focus visible", async ({ page }) => {
    await page.goto("/opportunities");
    const status = card(page, "Goldman Sachs").getByLabel("Status");
    await status.waitFor();
    for (let i = 0; i < 40 && !(await status.evaluate((el) => el === document.activeElement)); i++) {
      await page.keyboard.press("Tab");
    }
    await expect(status).toBeFocused();
    const focus = await status.evaluate((el) => {
      const s = getComputedStyle(el);
      return { outline: s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0, ring: s.boxShadow !== "none" };
    });
    expect(focus.outline || focus.ring, "visible focus outline or ring").toBe(true);
  });
});
