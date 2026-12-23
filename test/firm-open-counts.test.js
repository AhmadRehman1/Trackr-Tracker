import { test } from "node:test";
import assert from "node:assert/strict";
import { firmBody } from "../site/src/firms.js";
import { isOpen } from "../site/src/seo.js";

// A listing is taking applications only with a closing date still ahead, or
// rolling: one with no date anywhere is "date not confirmed", on the firm
// pages as in the app's list and the front page's count (isOpenNow).
const inDays = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const NOW = inDays(0);
const L = (key, extra) => ({ key, company: "Goldman Sachs", title: key, kind: "Summer internship", url: "https://example.com/", details: "", ...extra });

test("an undated listing is 'date not confirmed', not taking applications", () => {
  const open = L("open", { deadline: inDays(23) });
  const rolling = L("rolling", { details: "Rolling" });
  const undated = L("undated", {});
  const later = L("later", { details: "Not open yet" });
  assert.deepEqual([open, rolling, undated, later].map((l) => isOpen(l, NOW)), [true, true, false, false]);

  const html = firmBody({ name: "Goldman Sachs", slug: "goldman-sachs", listings: [open, rolling, undated, L("undated2", {}), later] }, { now: NOW, year: 2027 });
  assert.match(html, /5 programmes listed, 2 taking applications now, 2 dates not confirmed\. Next closing date: \d+ [A-Z][a-z]+ \d{4}\./);
  // The undated ones are under that heading, not "Taking applications" or "Opening later", and aren't offered "Tell me when it opens".
  const section = (id) => new RegExp(`<section class="firm-section" id="${id}"[\\s\\S]*?</section>`).exec(html)[0];
  const listed = (id) => [...section(id).matchAll(/<li class="firm-row [^"]*" id="l-(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(listed("taking"), ["open", "rolling"]);
  assert.match(section("undated"), /Closing date not confirmed <span class="count">2</);
  assert.deepEqual(listed("undated"), ["undated", "undated2"]);
  assert.doesNotMatch(section("undated"), /Tell me when it opens|Remind me before it closes/);
  assert.equal(section("undated").match(/closes=date" rel="nofollow" data-follow="undated2?" data-closes="date">Remind me if it gets a closing date</g).length, 2);
  assert.doesNotMatch(section("taking"), /if it gets a closing date/, "nor on a rolling one");
  assert.match(section("later"), /Opening later <span class="count">1</);
  assert.deepEqual(listed("later"), ["later"]);
  assert.match(section("later"), /Tell me when it opens/);
});
