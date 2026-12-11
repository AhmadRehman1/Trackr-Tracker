// "Did you mean …?" on the sign-up forms (site/public/email-typo.js).
import test from "node:test";
import assert from "node:assert/strict";
import { suggestEmail } from "../site/public/email-typo.js";

test("a mistyped ending is corrected, whatever the provider", () => {
  assert.equal(suggestEmail("sam@gmail.con"), "sam@gmail.com");
  assert.equal(suggestEmail("sam@icloud.coml"), "sam@icloud.com");
  assert.equal(suggestEmail("sam@example.cmo"), "sam@example.com");
  assert.equal(suggestEmail("sam@yahoo.co.ul"), "sam@yahoo.co.uk");
  assert.equal(suggestEmail("sam@exeter.ac.ul"), "sam@exeter.ac.uk");
  assert.equal(suggestEmail("sam@student.le.ac.ul"), "sam@student.le.ac.uk");
});

test("a misspelt big provider is corrected", () => {
  assert.equal(suggestEmail("sam@gmial.com"), "sam@gmail.com");
  assert.equal(suggestEmail("sam@gmai.com"), "sam@gmail.com");
  assert.equal(suggestEmail("sam@hotmial.co.uk"), "sam@hotmail.co.uk");
  assert.equal(suggestEmail("sam@outlok.com"), "sam@outlook.com");
  assert.equal(suggestEmail("sam@icould.com"), "sam@icloud.com");
  assert.equal(suggestEmail("sam@yaho.com"), "sam@yahoo.com");
  assert.equal(suggestEmail("sam@gmial.con"), "sam@gmail.com", "both at once");
  assert.equal(suggestEmail("sam@gmail.co"), "sam@gmail.com", "a real ending, but not Gmail's");
});

test("keeps the part before the @ exactly as typed", () => {
  assert.equal(suggestEmail("Sam.Jones+jobs@GMAIL.CON"), "Sam.Jones+jobs@gmail.com");
});

test("leaves real addresses alone", () => {
  for (const ok of [
    "sam@gmail.com",
    "sam@googlemail.com",
    "sam@hotmail.fr",
    "sam@hotmail.co.uk",
    "sam@outlook.com",
    "sam@icloud.com",
    "sam@me.com",
    "sam@mail.com",
    "sam@gmx.com",
    "sam@ymail.com",
    "sam@aol.com",
    "sam@live.co.uk",
    "sam@exeter.ac.uk",
    "sam@live.warwick.ac.uk",
    "sam@student.le.ac.uk",
    "sam@cam.ac.uk",
    "sam@bath.ac.uk",
    "sam@ucl.ac.uk",
    "sam@gs.com",
    "sam@pwc.com",
    "sam@yandex.com",
    "sam@example.co",
    "sam@company.cm",
  ]) {
    assert.equal(suggestEmail(ok), null, ok);
  }
});

test("doesn't guess at things that aren't addresses", () => {
  for (const bad of ["", null, undefined, "sam", "@gmail.con", "sam@", "sam@gmail"]) assert.equal(suggestEmail(bad), null, String(bad));
});
