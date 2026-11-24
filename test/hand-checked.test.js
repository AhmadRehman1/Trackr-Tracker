import { test } from "node:test";
import assert from "node:assert/strict";
import { applyHandChecks, HAND_CHECKED, HAND_CHECKED_UNTIL } from "../src/hand-checked.js";

const NOW = new Date("2026-11-25T06:00:00Z");

test("applyHandChecks drops what was found closed, swaps moved links and corrects names, by title and page", () => {
  const checks = [
    { firm: "Barclays", title: "UK Corporate Banking Summer Internship Programme 2027", url: "https://barclays.example/job/JR-1", closed: true },
    { firm: "McKinsey", title: "McKinsey Discover", url: "https://www.mckinsey.example/careers/students", closed: true },
    { firm: "Expedia", title: "SDE Intern 2027", url: "https://expedia.example/details/Other_R-1?x=1", newUrl: "https://expedia.example/job/SDE_R-2" },
    { firm: "Cambridge Associates", title: "Software Engineering Internship (2027 start)", url: "https://cc.example/jobs/swe", company: "Cambridge Consultants" },
  ];
  const e = (company, title, url) => ({ company, title, url });
  const closed = e("Talentbrew", "UK Corporate  Banking Summer Internship Programme 2027", "https://barclays.example/job/JR-1?source=targetjobs");
  const sameTitleOtherPage = e("Barclays", "UK Corporate Banking Summer Internship Programme 2027", "https://barclays.example/job/JR-2");
  const discover = e("McKinsey & Company", "McKinsey Discover", "https://www.mckinsey.example/careers/students/");
  const stillOpen = e("McKinsey & Company", "Business Analyst Intern", "https://www.mckinsey.example/careers/students");
  const moved = e("Expedia", "SDE Intern 2027", "https://expedia.example/details/Other_R-1");
  const renamed = e("Cambridge Associates", "Software Engineering Internship (2027 start)", "https://cc.example/jobs/swe");
  const results = [{ entries: [closed, sameTitleOtherPage, discover, moved] }, { entries: [stillOpen, renamed] }, { error: new Error("down"), entries: [] }];

  const dropped = applyHandChecks(results, { checks, now: NOW });
  assert.deepEqual(dropped, [closed, discover]);
  assert.deepEqual(results[0].entries, [sameTitleOtherPage, moved]);
  assert.equal(moved.url, "https://expedia.example/job/SDE_R-2");
  assert.equal(renamed.company, "Cambridge Consultants");
  assert.equal(stillOpen.url, "https://www.mckinsey.example/careers/students");
  // Run again (after the links are tidied): nothing more to do.
  assert.deepEqual(applyHandChecks(results, { checks, now: NOW }), []);
});

test("applyHandChecks: checks go stale, so nothing applies after HAND_CHECKED_UNTIL", () => {
  const results = [{ entries: [{ company: "Meta", title: "Software Engineer Intern", url: "https://meta.example/students" }] }];
  const checks = [{ title: "Software Engineer Intern", url: "https://meta.example/students", closed: true }];
  assert.deepEqual(applyHandChecks(results, { checks, until: "2027-03-31", now: new Date("2027-04-01T06:00:00Z") }), []);
  assert.equal(results[0].entries.length, 1);
});

test("HAND_CHECKED: every entry says what was found, once", () => {
  assert.ok(NOW.toISOString().slice(0, 10) <= HAND_CHECKED_UNTIL);
  const seen = new Set();
  for (const c of HAND_CHECKED) {
    assert.ok(c.title && /^https?:\/\//.test(c.url), JSON.stringify(c));
    assert.equal([c.closed === true, !!c.newUrl, !!c.company].filter(Boolean).length, 1, JSON.stringify(c));
    const key = `${c.title} ${c.url}`;
    assert.ok(!seen.has(key), `twice: ${key}`);
    seen.add(key);
  }
});
