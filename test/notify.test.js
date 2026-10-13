import { test } from "node:test";
import assert from "node:assert/strict";
import { friendAddresses, maskAddress } from "../src/notify.js";

test("friendAddresses accepts commas, semicolons, spaces and new lines", () => {
  assert.deepEqual(friendAddresses("a@x.com, b@y.co.uk;c@z.org\nd@w.io  e@v.net"), [
    "a@x.com",
    "b@y.co.uk",
    "c@z.org",
    "d@w.io",
    "e@v.net",
  ]);
});

test("friendAddresses skips blanks, junk and duplicates", () => {
  assert.deepEqual(friendAddresses(""), []);
  assert.deepEqual(friendAddresses(undefined), []);
  assert.deepEqual(friendAddresses(" a@x.com ,, not-an-email, a@x.com\n"), ["a@x.com"]);
});

test("maskAddress hides most of the address for logs", () => {
  assert.equal(maskAddress("sam.smith@gmail.com"), "s***@gmail.com");
});
