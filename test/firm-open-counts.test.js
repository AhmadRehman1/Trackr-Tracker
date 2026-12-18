import { test } from "node:test";
import assert from "node:assert/strict";
import { firmBody } from "../site/src/firms.js";
import { isOpen } from "../site/src/seo.js";

// A listing is taking applications only with a closing date still ahead, or
// rolling: one with no date anywhere is "date not confirmed", on the firm
// pages as in the app's list and the front page's count (isOpenNow).
const NOW = "2026-12-18";
const L = (key, extra) => ({ key, company: "Goldman Sachs", title: key, kind: "Summer internship", url: "https://example.com/", details: "", ...extra });

test("an undated listing is 'date not confirmed', not taking applications", () => {
  const open = L("open", { deadline: "2027-01-10" });
  const rolling = L("rolling", { details: "Rolling" });
  const undated = L("undated", {});
  const later = L("later", { details: "Not open yet" });
  assert.deepEqual([open, rolling, undated, later].map((l) => isOpen(l, NOW)), [true, true, false, false]);

  const html = firmBody({ name: "Goldman Sachs", slug: "goldman-sachs", listings: [open, rolling, undated, L("undated2", {}), later] }, { now: NOW, year: 2027 });
  assert.match(html, /5 programmes listed, 2 taking applications now, 2 dates not confirmed\. Next closing date: 10 Jan 2027\./);
  // The undated rows say so, and aren't "Opening later" or offered "Tell me when it opens".
  const row = (key) => new RegExp(`id="[^"]*${key}"[\\s\\S]*?</li>`).exec(html)[0];
  assert.match(row("undated"), /Closing date not confirmed/);
  assert.doesNotMatch(row("undated"), /Opening later|Tell me when it opens/);
  assert.match(row("later"), /Opening later/);
  assert.match(row("later"), /Tell me when it opens/);
});
