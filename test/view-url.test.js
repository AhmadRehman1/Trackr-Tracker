import { test } from "node:test";
import assert from "node:assert/strict";

// The app's modules read the page address when they load.
globalThis.location ??= new URL("https://ahmadstrackr.me/opportunities");
const { searchWithView, viewFromSearch } = await import("../site/app/src/lib/viewUrl.js");
const { DEFAULT_VIEW } = await import("../site/app/src/lib/constants.js");

test("the list's filters go in the address, only where they differ from the defaults, keeping ?ref=", () => {
  assert.equal(searchWithView("", DEFAULT_VIEW), "");
  assert.equal(searchWithView("?ref=abc", DEFAULT_VIEW), "?ref=abc");
  const view = { ...DEFAULT_VIEW, q: "M&G ", type: "spring", soon: true, fresh: true, group: "Women", city: "London", status: "all", sort: "date" };
  const search = searchWithView("?ref=abc&q=old&soon=1&opening=1", view);
  assert.equal(search, "?ref=abc&q=M%26G&type=spring&status=all&sort=date&city=London&for=Women&soon=1&new=1");
  // And back again, as the page reads it.
  assert.deepEqual(viewFromSearch(search), { q: "M&G", type: "spring", status: "all", sort: "date", city: "London", group: "Women", soon: true, fresh: true });
});

test("an address's filters are read only when they're real ones", () => {
  assert.deepEqual(viewFromSearch("?type=nonsense&for=Nobody&city=Atlantis&status=x&sort=y&soon=yes"), {});
  // Older links: the weekly email's ?opening=1, a shared ?for=women.
  assert.deepEqual(viewFromSearch("?opening=1&for=women"), { opening: true, group: "Women" });
  assert.equal(viewFromSearch(`?q=${"x".repeat(200)}`).q.length, 80);
});
