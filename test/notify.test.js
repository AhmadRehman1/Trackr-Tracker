import { test } from "node:test";
import assert from "node:assert/strict";
import { friendAddresses, maskAddress, parseRecipients } from "../src/notify.js";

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

test("parseRecipients reads names and keeps bare addresses working", () => {
  assert.deepEqual(parseRecipients('Sam Smith <Sam@Gmail.com>, alex@uni.ac.uk\n"Jo" <jo@x.io>; sam@gmail.com'), [
    { email: "sam@gmail.com", name: "Sam Smith" },
    { email: "alex@uni.ac.uk", name: null },
    { email: "jo@x.io", name: "Jo" },
  ]);
  assert.deepEqual(parseRecipients("<a@x.com>"), [{ email: "a@x.com", name: null }]);
  assert.deepEqual(parseRecipients(undefined), []);
});
