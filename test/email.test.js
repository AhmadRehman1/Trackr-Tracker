import { test } from "node:test";
import assert from "node:assert/strict";
import { byDate, describeWhen, renderEmail } from "../src/email.js";
import { daysUntil, formatDate, parseDayMonthYear, toIsoDate } from "../src/dates.js";

const NOW = new Date("2026-10-12T08:00:00Z");

test("parseDayMonthYear reads the free-text dates the sites use", () => {
  assert.equal(parseDayMonthYear("31st January 2027"), "2027-01-31");
  assert.equal(parseDayMonthYear("30 Nov 26"), "2026-11-30");
  assert.equal(parseDayMonthYear("27 Aug 2026"), "2026-08-27");
  assert.equal(parseDayMonthYear("Sep - Nov"), null);
  assert.equal(parseDayMonthYear("Ongoing"), null);
  assert.equal(parseDayMonthYear(null), null);
});

test("toIsoDate accepts ISO strings and unix seconds", () => {
  assert.equal(toIsoDate("2026-11-01T00:00:00.000Z"), "2026-11-01");
  assert.equal(toIsoDate(1795996800), "2026-11-30");
  assert.equal(toIsoDate(null), null);
});

test("formatDate drops the year only for this year", () => {
  assert.equal(formatDate("2026-11-01", NOW), "1 Nov");
  assert.equal(formatDate("2027-01-31", NOW), "31 Jan 2027");
  assert.equal(daysUntil("2026-10-15", NOW), 3);
});

test("describeWhen prefers the deadline and flags anything within a week", () => {
  assert.deepEqual(describeWhen({ deadline: "2026-10-12" }, NOW), { label: "Closes today", urgent: true });
  assert.deepEqual(describeWhen({ deadline: "2026-10-13" }, NOW), { label: "Closes tomorrow", urgent: true });
  assert.deepEqual(describeWhen({ deadline: "2026-10-16" }, NOW), { label: "Closes in 4 days", urgent: true });
  assert.deepEqual(describeWhen({ deadline: "2026-11-01", eventDate: "2026-11-05" }, NOW), {
    label: "Closes 1 Nov",
    urgent: false,
  });
  assert.deepEqual(describeWhen({ eventDate: "2026-10-13" }, NOW), { label: "Tomorrow", soon: true });
  assert.deepEqual(describeWhen({ eventDate: "2026-11-06" }, NOW), { label: "On 6 Nov" });
  assert.equal(describeWhen({}, NOW), null);
});

test("byDate puts the soonest first and undated last", () => {
  const entries = [
    { company: "C", title: "", eventDate: null, deadline: null },
    { company: "B", title: "", deadline: "2026-11-01" },
    { company: "A", title: "", eventDate: "2026-10-20" },
  ];
  assert.deepEqual(entries.sort(byDate).map((e) => e.company), ["A", "B", "C"]);
});

const SECTIONS = [
  {
    name: "The Trackr",
    firstScan: false,
    entries: [
      { company: "Blackstone", title: "2027 Spring Insight Programme", url: "https://x.test/1", kind: "Spring week", deadline: "2026-10-16" },
      { company: "Dare", title: "Spring Insight Week 2027", url: "https://x.test/2", kind: "Spring week" },
    ],
  },
  {
    name: "TargetJobs",
    firstScan: true,
    entries: [
      {
        company: "Acturis",
        title: "Women in <STEM> Insight Day",
        url: 'https://x.test/3?a=1&b="2"',
        kind: "Insight day",
        deadline: "2026-11-26",
        details: "London",
        notOnTrackr: true,
      },
    ],
  },
];

test("renderEmail summarises counts in the subject", () => {
  const { subject } = renderEmail({ sections: SECTIONS, now: NOW });
  assert.equal(subject, "3 new first-year opportunities · 1 not on The Trackr · 1 closing within 7 days");
});

test("renderEmail lists firms not on The Trackr first, once", () => {
  const { text } = renderEmail({ sections: SECTIONS, now: NOW, reportUrl: "https://github.test/report" });
  const flaggedAt = text.indexOf("★ FIRMS NOT ON THE TRACKR (1)");
  assert.ok(flaggedAt > 0 && flaggedAt < text.indexOf("THE TRACKR (2)"));
  assert.equal(text.match(/Acturis/g).length, 1);
  assert.ok(!text.includes("TARGETJOBS"), "a source left empty by the ★ group gets no heading");
  assert.ok(text.includes("Insight day · Closes 26 Nov · London · via TargetJobs"));
  assert.ok(text.includes("Every open opportunity: https://github.test/report"));
});

test("renderEmail escapes content and keeps style attributes intact", () => {
  const { html } = renderEmail({ sections: SECTIONS, now: NOW });
  assert.ok(html.includes("Women in &lt;STEM&gt; Insight Day"));
  assert.ok(html.includes('href="https://x.test/3?a=1&amp;b=&quot;2&quot;"'));
  // A double quote inside an inline style (e.g. a quoted font name) would end
  // the attribute early and silently drop the rest of the styling.
  assert.doesNotMatch(html, /style="[^"]*"[A-Za-z]/);
  assert.ok(html.includes("Closes in 4 days"));
});

const OUTSTANDING = [
  { company: "Rede Partners", title: "Spring into Rede", url: "https://x.test/r", kind: "Spring week", application: { basis: "trackr", materials: [{ name: "CV", optional: false }], stages: [], noProcess: false, rolling: null, conversion: null, acceptance: null, note: null } },
  { company: "Macquarie", title: "2027 Spring Insight Programme", url: "https://x.test/m", kind: "Spring week", deadline: "2026-10-14" },
];

test("renderEmail adds a 'Still to do' list after the new listings", () => {
  const { subject, text, html } = renderEmail({
    sections: SECTIONS,
    outstanding: OUTSTANDING,
    trackerUrl: "https://github.test/issues/7",
    now: NOW,
  });
  assert.equal(subject, "3 new first-year opportunities · 2 still to do · 1 not on The Trackr · 2 closing within 7 days");
  const todoAt = text.indexOf("STILL TO DO (2)");
  assert.ok(todoAt > text.indexOf("THE TRACKR (2)"), "after the new listings");
  // Soonest deadline first, with the short "apply with" summary.
  assert.ok(text.indexOf("Macquarie") < text.indexOf("Rede Partners"));
  assert.ok(text.includes("Spring week · Apply with: CV"));
  assert.ok(text.includes("Tick off what you've done: https://github.test/issues/7"));
  assert.ok(html.includes('href="https://github.test/issues/7"'));
  assert.doesNotMatch(html, /style="[^"]*"[A-Za-z]/);
});

test("renderEmail with nothing new leads with what's still to do", () => {
  const { subject, text } = renderEmail({ sections: [], outstanding: OUTSTANDING, now: NOW });
  assert.equal(subject, "2 opportunities still to do · 1 closing within 7 days");
  assert.ok(text.startsWith("2 opportunities still to do\n"));
});
