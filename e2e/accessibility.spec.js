import { test, FIRM_PAGES, STATIC_PAGES } from "./helpers.js";

for (const colorScheme of ["light", "dark"]) {
  test.describe(`${colorScheme} mode`, () => {
    test.use({ colorScheme });

    for (const path of ["/", "/opportunities", ...STATIC_PAGES, ...FIRM_PAGES, "/no-such-page"]) {
      test(`${path} has no accessibility violations`, async ({ page, expectAccessible }) => {
        await page.goto(path);
        await page.locator("h1").first().waitFor();
        await expectAccessible();
      });
    }

    test("a personal tracker has no accessibility violations", async ({ page, tokens, expectAccessible }) => {
      await page.goto(`/opportunities#t=${tokens.reader}`);
      await page.getByText(/Good (morning|afternoon|evening), Tester reader\./).waitFor();
      await expectAccessible();
    });
  });
}

test("open panels have no accessibility violations", async ({ page, tokens, expectAccessible, viewport }) => {
  if (viewport.width < 1024) {
    await page.goto("/opportunities");
    await page.getByRole("button", { name: /Filters and sort/ }).click();
    await expectAccessible();
    await page.getByRole("button", { name: "Menu" }).click();
    await expectAccessible();
  } else {
    await page.goto("/faq.html");
    await page.getByRole("button", { name: "Product" }).click();
    await expectAccessible();
  }
  await page.goto(`/opportunities#t=${tokens.reader}`);
  await page.getByRole("button", { name: "Settings" }).click();
  await expectAccessible();
});
