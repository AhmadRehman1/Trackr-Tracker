import { test } from "node:test";
import assert from "node:assert/strict";
import { byDate, collapseSeries, describeWhen, renderEmail, renderLinkEmail, sizeLine } from "../src/email.js";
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
    sourceId: "trackr",
    firstScan: false,
    entries: [
      { company: "Blackstone", title: "2027 Spring Insight Programme", url: "https://x.test/1", kind: "Spring week", deadline: "2026-10-16" },
      { company: "Dare", title: "Spring Insight Week 2027", url: "https://x.test/2", kind: "Spring week" },
      { company: "Optiver", title: "Discover tech-driven trading", url: "https://x.test/o", kind: "Event", eventDate: "2026-11-30" },
    ],
  },
  {
    name: "TargetJobs",
    sourceId: "targetjobs",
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
  assert.equal(subject, "4 new opportunities · 1 at smaller firms · 1 closing within 7 days");
});

test("renderEmail groups new listings by type, smaller firms first", () => {
  const { text } = renderEmail({ sections: SECTIONS, now: NOW, reportUrl: "https://github.test/report" });
  const order = ["NEW AT SMALLER FIRMS (1)", "NEW SPRING WEEKS (2)", "NEW EVENTS (1)"].map((h) => text.indexOf(h));
  assert.ok(order.every((i) => i > 0), JSON.stringify(order));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.equal(text.match(/Acturis/g).length, 1);
  // Only non-Trackr listings say where they came from.
  assert.ok(text.includes("Insight day · Closes 26 Nov · London · via TargetJobs"));
  assert.ok(!text.includes("via The Trackr"));
  assert.ok(text.includes("First check of TargetJobs, so this includes everything currently listed there."));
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

const APPLY_WITH_CV = {
  basis: "trackr",
  materials: [{ name: "CV", optional: false }],
  stages: [],
  noProcess: false,
  rolling: null,
  conversion: null,
  acceptance: null,
  note: null,
};

const OUTSTANDING = [
  // Coming up: deadline within 2 weeks, or an event this week.
  { company: "Rede Partners", title: "Spring into Rede", url: "https://x.test/r", kind: "Spring week", deadline: "2026-10-25", application: APPLY_WITH_CV },
  { company: "Macquarie", title: "2027 Spring Insight Programme", url: "https://x.test/m", kind: "Spring week", deadline: "2026-10-14" },
  { company: "FTI", title: "Insight Event", url: "https://x.test/f", kind: "Event", eventDate: "2026-10-13" },
  // Everything else: later or rolling.
  { company: "Point72", title: "Academy Spring Insight", url: "https://x.test/p", kind: "Spring week", deadline: "2026-11-15" },
  { company: "Capula", title: "Discover Capula - Insight Day", url: "https://x.test/c", kind: "Insight day" },
  { company: "Optiver", title: "Discover tech-driven trading", url: "https://x.test/o2", kind: "Event", eventDate: "2026-11-30" },
];

test("renderEmail lists only what's coming up, and counts the rest", () => {
  const { subject, text, html } = renderEmail({
    sections: SECTIONS,
    outstanding: OUTSTANDING,
    trackerUrl: "https://github.test/issues/7",
    now: NOW,
  });
  assert.equal(subject, "4 new opportunities · 3 coming up · 1 at smaller firms · 2 closing within 7 days");
  const comingUpAt = text.indexOf("COMING UP (3)");
  assert.ok(comingUpAt > text.indexOf("NEW EVENTS (1)"), "after the new listings");
  // Soonest first, with the short "apply with" summary.
  const comingUp = text.slice(comingUpAt, text.indexOf("EVERYTHING ELSE"));
  const positions = ["FTI", "Macquarie", "Rede Partners"].map((firm) => comingUp.indexOf(firm));
  assert.ok(positions[0] > 0 && positions[0] < positions[1] && positions[1] < positions[2], JSON.stringify(positions));
  assert.ok(comingUp.includes("Spring week · Closes 25 Oct · Apply with: CV"));
  // The rest is only counted, not listed.
  assert.ok(text.includes("EVERYTHING ELSE (3)"));
  assert.ok(text.includes("1 spring week · 1 insight day or programme · 1 event"));
  assert.ok(!text.includes("Point72") && !text.includes("Capula"));
  assert.ok(text.includes("Your checklist (tick off what you’ve done): https://github.test/issues/7"));
  assert.ok(html.includes('href="https://github.test/issues/7"'));
  assert.doesNotMatch(html, /style="[^"]*"[A-Za-z]/);
});

test("renderEmail with nothing new leads with what's coming up", () => {
  const { subject, text } = renderEmail({ sections: [], outstanding: OUTSTANDING, now: NOW });
  assert.equal(subject, "3 coming up in the next 2 weeks · 1 closing within 7 days");
  assert.ok(text.startsWith("3 coming up in the next 2 weeks\n"));
  const quiet = renderEmail({ sections: [], outstanding: OUTSTANDING.slice(3), now: NOW });
  assert.equal(quiet.subject, "3 opportunities still to do");
});

test("collapseSeries merges a firm's events that differ only by place", () => {
  const event = (title, eventDate) => ({ company: "PwC", title, url: `https://x.test/${eventDate}`, kind: "Event", eventDate });
  const rows = collapseSeries(
    [
      event("Meet PwC at University of Manchester", "2026-10-14"),
      event("Meet PWC at Durham University", "2026-10-15"),
      { company: "FTI", title: "Insight Event", url: "https://x.test/f", kind: "Event", eventDate: "2026-10-13" },
      event("Meet PwC at the University of Leeds", "2026-10-16"),
      { company: "Optiver", title: "Discover trading at Optiver", url: "https://x.test/o", kind: "Event", eventDate: "2026-10-17" },
    ],
    NOW,
  );
  assert.equal(rows.length, 3);
  assert.equal(rows[0].title, "Meet PwC at…");
  assert.deepEqual(
    rows[0].places.map((p) => [p.place, p.when]),
    [
      ["University of Manchester", "In 2 days"],
      ["Durham University", "In 3 days"],
      ["University of Leeds", "In 4 days"],
    ],
  );
  // A one-off event with "at" in its title stays as it was.
  assert.equal(rows[2].title, "Discover trading at Optiver");
  assert.equal(rows[2].places, undefined);
});

test("the friends' version doesn't mention your checklist or ticks", () => {
  const { text, html } = renderEmail({ sections: SECTIONS, outstanding: OUTSTANDING, personal: false, now: NOW });
  assert.ok(text.includes("COMING UP (3)\nClosing in the next 2 weeks or happening this week."));
  assert.ok(text.includes("Also open, with later or rolling deadlines: 1 spring week · 1 insight day or programme · 1 event."));
  assert.ok(!/tick|checklist/i.test(text), "no tick/checklist wording");
  assert.ok(!/tick|checklist/i.test(html.replace(/<[^>]+>/g, "")), "no tick/checklist wording in HTML");
  assert.ok(text.includes("a friend added you"));
  assert.ok(html.includes("a friend added you"));
});

test("with the tracker website, each person gets their own link and site wording", () => {
  const link = "https://first-year-tracker.x.workers.dev/#t=abc";
  const friend = renderEmail({
    sections: SECTIONS,
    outstanding: OUTSTANDING,
    trackerUrl: link,
    trackerKind: "site",
    personal: false,
    welcome: "Ahmad added you to their first-year opportunity tracker.",
    now: NOW,
  });
  assert.ok(friend.text.includes("COMING UP (3)\nNot marked on your tracker yet"));
  assert.ok(friend.text.includes(`Your tracker (statuses, stages and notes): ${link}`));
  assert.ok(!/tick|checklist/i.test(friend.text), "no checklist wording");
  assert.ok(friend.text.includes("Ahmad added you"));
  assert.ok(friend.text.includes("don’t share it"));
  assert.ok(friend.html.includes("Open your tracker</a>"));
  assert.ok(friend.text.includes("a friend added you"));
  assert.doesNotMatch(friend.html, /style="[^"]*"[A-Za-z]/);

  const later = renderEmail({ sections: [], outstanding: OUTSTANDING, trackerUrl: link, trackerKind: "site", now: NOW });
  assert.ok(!later.text.includes("don’t share it"), "the welcome only comes once");
});

test("renderLinkEmail sends the new link", () => {
  const { subject, text, html } = renderLinkEmail({ link: "https://t.test/#t=new", name: "Sam" });
  assert.equal(subject, "Your new tracker link");
  assert.ok(text.startsWith("Hi Sam,") && text.includes("https://t.test/#t=new"));
  assert.ok(html.includes('href="https://t.test/#t=new"'));
});

test("next steps due today or tomorrow lead the email, with practice links", async () => {
  const { applicationsFor } = await import("../src/site.js");
  const { fromTrackr } = await import("../src/application.js");
  const listings = new Map([
    ["trackr:bx", { company: "Blackstone", title: "Spring Insight", url: "https://x.test/bx", application: fromTrackr({ cv: true, process: ["OA"], notes: "SHL" }) }],
    ["trackr:gs", { company: "Goldman Sachs", title: "Spring Programme", url: null, application: null }],
    ["trackr:later", { company: "Later", title: "Week", url: null, application: null }],
  ]);
  const person = {
    progress: {
      "trackr:bx": { status: "online_test", nextStep: "2026-10-12" },
      "trackr:gs": { status: "interview", nextStep: "2026-10-13" },
      "trackr:later": { status: "applied", nextStep: "2026-10-19" },
      "trackr:x": { status: "offer" },
      "trackr:y": { status: "rejected", nextStep: "2026-10-12" },
    },
  };
  const applications = applicationsFor(person, listings, NOW);
  assert.deepEqual(applications.counts, { online_test: 1, interview: 1, applied: 1, offer: 1 });
  assert.deepEqual(applications.reminders.map((r) => [r.company, r.days]), [["Blackstone", 0], ["Goldman Sachs", 1]]);

  const link = "https://t.test/#t=abc";
  const { subject, text, html } = renderEmail({ sections: [], outstanding: OUTSTANDING, trackerUrl: link, trackerKind: "site", applications, now: NOW });
  assert.equal(subject, "2 next steps due soon · 1 closing within 7 days");
  assert.ok(text.indexOf("YOUR NEXT STEPS (2)") < text.indexOf("COMING UP"));
  assert.ok(text.includes("Blackstone: Spring Insight\n  Online test due today\n  Practice: SHL practice tests https://www.shl.com/shldirect/en/practice-tests/"));
  assert.ok(text.includes("Goldman Sachs: Spring Programme\n  Interview tomorrow"));
  assert.ok(text.includes("YOUR APPLICATIONS\n1 applied · 1 online test · 1 interview · 1 offer\nSee them: https://t.test/#t=abc&tab=mine"));
  assert.ok(html.includes("Your next steps") && html.includes("Online test due today"));
  assert.doesNotMatch(html, /style="[^"]*"[A-Za-z]/);

  const one = renderEmail({ sections: [], outstanding: [], applications: { counts: {}, reminders: applications.reminders.slice(1) }, now: NOW });
  assert.equal(one.subject, "Interview tomorrow: Goldman Sachs");
});

test("people who signed up get a stop link and the right reason", () => {
  const link = "https://ahmadstrackr.me/#t=abc";
  const { text, html } = renderEmail({
    sections: SECTIONS,
    outstanding: OUTSTANDING,
    trackerUrl: link,
    trackerKind: "site",
    personal: false,
    stopUrl: `${link}&stop=1`,
    whyNote: "You're getting this because you signed up at ahmadstrackr.me.",
    now: NOW,
  });
  assert.ok(text.includes("signed up at ahmadstrackr.me"));
  assert.ok(!text.includes("a friend added you"));
  // Daily emails offer the weekly roundup before stopping altogether.
  assert.ok(text.includes("Fewer emails? Switch to weekly, or stop them: https://ahmadstrackr.me/#t=abc&stop=1"));
  assert.ok(html.includes('href="https://ahmadstrackr.me/#t=abc&amp;stop=1"'));
  assert.ok(html.includes(">Fewer emails? Switch to weekly, or stop them</a>"));
  assert.doesNotMatch(html, /style="[^"]*"[A-Za-z]/);
  const weekly = renderEmail({ sections: SECTIONS, outstanding: OUTSTANDING, trackerUrl: link, trackerKind: "site", personal: false, weekly: true, stopUrl: `${link}&stop=1`, now: NOW });
  assert.ok(weekly.text.includes("Stop these weekly emails: https://ahmadstrackr.me/#t=abc&stop=1"));
});

test("collapseSeries keeps each one-off listing even when two share a link", () => {
  const shared = "https://x.test/events";
  const a = { company: "PwC", title: "Meet PwC at Durham University", url: shared, kind: "Event", eventDate: "2026-10-15" };
  const b = { company: "EY", title: "Meet EY at Leeds", url: shared, kind: "Event", eventDate: "2026-10-16" };
  assert.deepEqual(collapseSeries([a, b], NOW), [a, b]);
});

test("a long section is cut short with a count of the rest, so nobody gets hundreds of rows", () => {
  const listing = (i, extra) => ({ key: `trackr:x${i}`, company: `Firm ${String(i).padStart(2, "0")}`, title: `Programme ${i}`, url: `https://example.com/${i}`, kind: "Summer internship", deadline: "2026-12-20", ...extra });
  const internships = Array.from({ length: 14 }, (_, i) => listing(i));
  const springWeeks = Array.from({ length: 12 }, (_, i) => listing(100 + i, { kind: "Spring week" }));
  const closing = Array.from({ length: 18 }, (_, i) => listing(200 + i, { deadline: "2026-11-12" }));
  const { text, html, subject } = renderEmail({
    sections: [{ name: "The Trackr", sourceId: "trackr", firstScan: false, entries: [...internships, ...springWeeks] }],
    outstanding: closing,
    trackerUrl: "https://t.example/#t=abc",
    now: new Date("2026-11-03T06:00:00Z"),
  });
  // The subject and headings still count everything.
  assert.match(subject, /^26 new opportunities/);
  assert.match(text, /NEW SUMMER & OFF-CYCLE INTERNSHIPS \(14\)/);
  // Internships: the first 10, then the rest as a count. Spring weeks are all shown, as before.
  assert.match(text, /Firm 09: Programme 9\n/);
  assert.doesNotMatch(text, /Firm 10: Programme 10\n/);
  assert.match(text, /and 4 more on your tracker: https:\/\/t\.example/);
  assert.match(text, /Firm 111: Programme 111\n/);
  // Coming up: 10 of the 18.
  assert.match(text, /Firm 209: Programme 209\n/);
  assert.doesNotMatch(text, /Firm 210: Programme 210\n/);
  assert.match(text, /and 8 more on your tracker/);
  assert.equal(html.match(/and \d+ more <a /g).length, 2);
});

test("a firm's same programme in many towns is one row, and every section is capped", () => {
  const towns = ["Torquay", "Poole", "Truro", "Perth", "Hull", "Dundee"];
  const placement = towns.map((t, i) => ({ key: `higherin:p${i}`, company: "Enterprise Mobility", title: `One Year Management Placement / Internship - ${t}`, url: `https://example.com/${i}`, kind: "Internship", deadline: "2026-12-20" }));
  const many = Array.from({ length: 20 }, (_, i) => ({ key: `trackr:s${i}`, company: `Firm ${String(i).padStart(2, "0")}`, title: `Spring Week ${i}`, url: `https://example.com/s${i}`, kind: "Spring week", deadline: "2026-12-20" }));
  const { text } = renderEmail({
    sections: [{ name: "The Trackr", sourceId: "trackr", firstScan: false, entries: [...placement, ...many] }],
    trackerUrl: "https://t.example/#t=abc",
    now: new Date("2026-11-03T06:00:00Z"),
  });
  assert.match(text, /Enterprise Mobility: One Year Management Placement \/ Internship \(6 places\)\n/);
  assert.doesNotMatch(text, /- Torquay/);
  // 20 spring weeks: 15 shown, then the rest as a count.
  assert.match(text, /Firm 14: Spring Week 14\n/);
  assert.doesNotMatch(text, /Firm 15: Spring Week 15\n/);
  assert.match(text, /and 5 more on your tracker/);
});

test("what someone follows opening leads the email, names it in the subject, and isn't listed twice", () => {
  const gs = { key: "trackr:gs", company: "Goldman Sachs", title: "Spring Programme 2027", url: "https://x.test/gs", kind: "Spring week", deadline: "2026-11-30", details: "Applications just opened" };
  const followed = { name: "Opened, as you asked", sourceId: "followed", firstScan: false, entries: [gs] };
  const { subject, text, html } = renderEmail({ sections: [followed, ...SECTIONS], outstanding: [], trackerUrl: "https://t.test/#t=abc", trackerKind: "site", now: NOW });
  assert.match(subject, /^Goldman Sachs just opened · 4 new opportunities/);
  assert.ok(text.indexOf("Opened, as you asked") < text.indexOf("Blackstone"), "first");
  assert.equal(text.split("Spring Programme 2027").length - 1, 1, "once");
  assert.ok(html.includes("Opened, as you asked"));
  assert.doesNotMatch(html, /style="[^"]*"[A-Za-z]/);

  // Only the alerts (weekly between Mondays, or "only what I follow"): it says why it came.
  const two = { ...followed, entries: [gs, { ...gs, key: "trackr:jpm", company: "J.P. Morgan" }] };
  const alerts = renderEmail({ sections: [two], outstanding: [], alertsOnly: true, trackerUrl: "https://t.test/#t=abc", trackerKind: "site", now: NOW });
  assert.equal(alerts.subject, "Goldman Sachs and J.P. Morgan just opened");
  assert.ok(alerts.text.includes("You asked us to tell you when these opened."));
  assert.ok(!alerts.text.includes("weekly roundup"));
  assert.equal(alerts.text.split("You asked us to tell you").length - 1, 1, "said once");
});

test("an alerts-only email with only a reminder doesn't say something opened; three or more firms are named sensibly", () => {
  const reminders = { counts: { interview: 1 }, reminders: [{ key: "k", company: "Barclays", title: "Spring Week", status: "interview", nextStep: "2026-10-13", url: "https://x.test/b" }] };
  const due = renderEmail({ sections: [], outstanding: [], alertsOnly: true, applications: reminders, trackerUrl: "https://t.test/#t=abc", trackerKind: "site", now: NOW });
  assert.ok(!due.text.includes("You asked us to tell you"));
  const entry = (company) => ({ key: company, company, title: "Spring Week", url: "https://x.test/", kind: "Spring week", details: "Applications just opened" });
  const three = renderEmail({ sections: [{ name: "Opened, as you asked", sourceId: "followed", entries: ["PwC", "EY", "KPMG"].map(entry) }], outstanding: [], alertsOnly: true, now: NOW });
  assert.equal(three.subject, "PwC, EY and 1 more you follow just opened");
});

test("a spring week that isn't for first years says so; an internship that isn't doesn't need to", () => {
  const e = (company, kind, extra) => ({ key: company, company, title: "2027 Programme", url: "https://x.test/", kind, deadline: "2026-11-20", ...extra });
  const no = { firstYears: "no", firstYearsWhy: "Graduating in 2028." };
  const { text } = renderEmail({ sections: [{ name: "The Trackr", sourceId: "trackr", firstScan: false, entries: [e("Quant Co", "Spring week", no), e("Bank Co", "Summer internship", no), e("Usual Co", "Spring week", { firstYears: "yes", firstYearsWhy: null })] }], now: NOW });
  assert.equal(text.match(/Not for first years/g)?.length, 1);
  assert.match(text, /Quant Co[^\n]*\n[^\n]*Not for first years|Quant Co[\s\S]{0,200}Not for first years/);
});

test("internships just found to take first years have a group of their own, saying so", () => {
  const found = { key: "trackr:f", company: "Houlihan Lokey", title: "2027 Summer Analyst Programme", url: "https://x.test/hl", kind: "Summer internship", deadline: "2026-11-20", firstYears: "yes", firstYearsWhy: "The listing says: “Any year.”" };
  const { subject, text, html } = renderEmail({ sections: [{ name: "Now open to first years", sourceId: "first-years", firstScan: false, entries: [found] }], now: NOW });
  assert.match(subject, /^1 new opportunity/);
  assert.match(text, /INTERNSHIPS THAT TAKE FIRST YEARS \(1\)/);
  assert.match(text, /Already listed; we’ve just found that first years can apply/);
  assert.match(text, /Houlihan Lokey[\s\S]*Open to first years/);
  assert.doesNotMatch(text, /NEW SUMMER/);
  assert.doesNotMatch(text, /via Now open/);
  assert.match(html, /Internships that take first years/);
});

test("urgent reminders precede new listings in HTML, without repeating the section", () => {
  const { html } = renderEmail({ sections: SECTIONS, outstanding: OUTSTANDING, now: NOW });
  const headings = [...html.matchAll(/<h2[^>]*>([^<]+)/g)].map((match) => match[1].trim());
  assert.equal(headings[0], "Coming up");
  assert.equal(headings.filter((label) => label === "Coming up").length, 1);
});

test("closing dates stay on one line in the HTML email", () => {
  const { html } = renderEmail({ sections: SECTIONS, outstanding: OUTSTANDING, now: NOW });
  const cells = [...html.matchAll(/<td class="[^"]*\bdeadline\b[^"]*"[^>]*style="([^"]*)"/g)].map((m) => m[1]);
  assert.ok(cells.length > 0);
  for (const style of cells) assert.match(style, /white-space:nowrap/);
});

test("a one-off note goes in the emails sent on its own day, and in no others", async () => {
  const { NOTES, noteFor } = await import("../src/email.js");
  const note = NOTES.find((n) => n.path === "/practice");
  assert.ok(note, "the online test practice note");
  const send = (iso) => renderEmail({ sections: [], outstanding: [], trackerUrl: "https://ahmadstrackr.me/#t=abc", trackerKind: "site", now: new Date(iso) });
  const on = send(`${note.on}T05:45:00Z`);
  assert.ok(on.html.includes(note.title) && on.html.includes('href="https://ahmadstrackr.me/practice"'));
  assert.ok(on.text.includes(`${note.linkText}: https://ahmadstrackr.me/practice`));
  assert.doesNotMatch(on.html, /style="[^"]*"[A-Za-z]/);
  for (const iso of ["2026-12-18T05:45:00Z", "2026-12-20T05:45:00Z"]) {
    const off = send(iso);
    assert.ok(!off.html.includes(note.title) && !off.text.includes(note.title), iso);
  }
  // Monday's copy is for the weekly roundup only: the daily readers had it.
  const monday = (weekly) => renderEmail({ sections: [], outstanding: [], trackerUrl: "https://ahmadstrackr.me/#t=abc", trackerKind: "site", weekly, now: new Date("2026-12-21T05:45:00Z") });
  assert.ok(monday(true).html.includes(note.title));
  assert.ok(!monday(false).html.includes(note.title));
  // Without a site link (the GitHub checklist), it links to the site itself.
  assert.equal(noteFor(new Date(`${note.on}T05:45:00Z`), "https://github.com/x/y/issues/1").url, "https://ahmadstrackr.me/practice");
});

test("people on UK Finance alone are told once about the other three lists, with a link that opens them in Settings", async () => {
  const { NOTES } = await import("../src/email.js");
  const [daily, monday] = [false, true].map((weekly) => NOTES.find((n) => n.only === "finance" && !!n.weekly === weekly));
  const send = (over = {}) => renderEmail({ sections: [], outstanding: [], trackerUrl: "https://ahmadstrackr.me/#t=abc", trackerKind: "site", now: new Date(`${daily.on}T05:45:00Z`), sectors: ["finance"], ...over });
  const { html, text } = send();
  assert.ok(html.includes(daily.title) && html.includes('href="https://ahmadstrackr.me/#t=abc&amp;lists=1"'));
  assert.ok(text.includes(`${daily.linkText}: https://ahmadstrackr.me/#t=abc&lists=1`));
  // Not someone already on another, or who only hears about what they follow, nor the plain email, nor the day after.
  for (const over of [{ sectors: ["finance", "law"] }, { sectors: ["law"] }, { alertsOnly: true }, { sectors: null }, { now: new Date("2026-12-31T05:45:00Z") }]) {
    assert.ok(!send(over).html.includes(daily.title), JSON.stringify(over));
  }
  // Whoever only gets the Monday roundup has it there.
  const now = new Date(`${monday.on}T05:45:00Z`);
  assert.equal(now.getUTCDay(), 1);
  assert.ok(send({ now, weekly: true }).html.includes(monday.title) && !send({ now }).html.includes(monday.title));
});

test("coming up: a firm's programmes closing the same day share one row, in the HTML and the text", () => {
  const lloyds = ["Actuarial Internship - Bristol", "Consumer Internship - Leeds", "Risk Internship", "Audit Internship"].map((title, i) => ({ key: `trackr:l${i}`, company: "Lloyds Banking Group", title, url: `https://x.test/l${i}`, kind: "Summer internship", deadline: "2026-11-04" }));
  const other = { key: "trackr:m", company: "M&G", title: "Equities Internship", url: "https://x.test/m", kind: "Summer internship", deadline: "2026-11-04" };
  const { html, text } = renderEmail({ sections: [], outstanding: [...lloyds, other], trackerUrl: "https://t.test/#t=a", trackerKind: "site", now: new Date("2026-11-03T06:00:00Z") });
  assert.match(html, /Lloyds Banking Group<\/span><span[^>]*> &middot; 4 programmes<\/span>/);
  assert.match(html, /and 1 more<\/div>/, "three titles, then a count");
  assert.equal((html.match(/>Lloyds Banking Group<\/span>/g) ?? []).length, 1, "one row (the preview line names the firm too)");
  assert.match(text, /Lloyds Banking Group: 4 programmes\n  Closes tomorrow\n  - Actuarial Internship - Bristol: https:\/\/x\.test\/l0/);
  assert.match(text, /M&G: Equities Internship/, "one programme stays a row of its own");
});

test("every email follows the phone's dark mode where the mail app can, and the sign-in link loads no images", async () => {
  const { linkEmail } = await import("../src/link-email.js");
  const morning = renderEmail({ sections: SECTIONS, outstanding: OUTSTANDING, trackerUrl: "https://t.test/#t=a", trackerKind: "site", brandImage: "https://t.test/brand.png", now: NOW });
  const link = linkEmail("https://t.test/#t=a", "Sam");
  for (const html of [morning.html, link.html]) {
    assert.match(html, /<meta name="color-scheme" content="light dark">/);
    assert.match(html, /@media \(prefers-color-scheme: dark\)/);
    assert.match(html, /class="t-bg"/);
    assert.doesNotMatch(html, /style="[^"]*"[A-Za-z]/);
  }
  // The masthead is night in both modes, so it has the light wordmark, over the City.
  assert.match(morning.html, /src="https:\/\/t\.test\/brand-dark\.png"/);
  assert.match(morning.html, /src="https:\/\/t\.test\/sky\/email\.jpg"/);
  // Private links: no image, typeface or anything else to fetch, so opening the email tells no server anything.
  assert.doesNotMatch(link.html, /<img|\bsrc=|url\(|@import|<link/);
});

test("the next two weeks are drawn to scale, a day at a time, and only when there's a shape to show", () => {
  const now = new Date("2026-12-22T06:00:00Z");
  const closing = (day, n) => Array.from({ length: n }, (_, i) => ({ key: `${day}-${i}`, company: `Firm ${day}${i}`, title: `Programme ${i}`, url: `https://x.test/${day}/${i}`, kind: "Placement", deadline: day }));
  const heights = (html) => [...html.matchAll(/class="t-tower" style="height:(\d+)px/g)].map((m) => Number(m[1]));
  const send = (outstanding) => renderEmail({ sections: [], outstanding, brandImage: "https://t.test/brand.png", now }).html;

  const quiet = send([...closing("2026-12-22", 1), ...closing("2026-12-24", 4), ...closing("2027-01-04", 2)]);
  assert.match(quiet, /7 close in the next two weeks/);
  assert.match(quiet, /The busiest day is Thursday 24 December, with 4\./);
  // Today first; a floor each; nothing on the days between but the ground.
  assert.deepEqual(heights(quiet), [7, 2, 28, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 14]);

  // More than fit: still in proportion, not all cut to one height.
  const busy = heights(send([...closing("2026-12-23", 30), ...closing("2026-12-26", 15), ...closing("2026-12-30", 1)]));
  assert.equal(busy[1], 2 * busy[4]);
  assert.equal(busy[8], 7);

  // Programmes sharing one page each count, so the red towers add up to "closing within 7 days".
  const shared = [...closing("2026-12-23", 3), ...closing("2026-12-26", 4)].map((e) => ({ ...e, url: "https://x.test/all" }));
  const both = send([...shared, ...closing("2026-12-31", 2)]);
  const red = heights(both).slice(0, 8).filter((h) => h > 2).reduce((sum, h) => sum + h / 7, 0);
  assert.equal(red, 7);
  assert.match(both, /7 closing within 7 days/);

  // Someone's own next step comes first, then the picture, then the list it's of.
  const due = { counts: {}, reminders: [{ company: "Optiver", title: "FutureFocus", url: "https://optiver.com/", status: "online_test", nextStep: "2026-12-23", days: 1, application: null }] };
  const { html } = renderEmail({ sections: [], outstanding: [...shared, ...closing("2026-12-31", 2)], applications: due, trackerUrl: "https://t.test/#t=a", trackerKind: "site", now });
  assert.deepEqual([...html.matchAll(/<h2[^>]*>([^<]+)/g)].map((m) => m[1].trim()).slice(0, 3), ["Your next steps", "9 close in the next two weeks", "Coming up"]);

  // Past the fortnight doesn't count, and two dates aren't a shape.
  assert.doesNotMatch(send([...closing("2026-12-22", 5), ...closing("2027-01-05", 5)]), /close in the next two weeks/);
});

test("one figure alone is a line of words, not a ruled row of one", () => {
  const one = { key: "trackr:o", company: "PwC", title: "Spring Week", url: "https://x.test/o", kind: "Spring week", deadline: "2026-11-05" };
  const { html } = renderEmail({ sections: [{ name: "The Trackr", sourceId: "trackr", firstScan: false, entries: [one] }], outstanding: [], now: new Date("2026-11-03T06:00:00Z") });
  assert.doesNotMatch(html, /class="t-figure/);
  assert.match(html, /1 closing within 7 days/);
});

test("on a very big day the email stays under Gmail's clipping size, footer and all", async () => {
  const { HTML_BUDGET } = await import("../src/email.js");
  const kinds = ["Spring week", "Summer internship", "Placement", "Insight event", "Off-cycle internship"];
  const entries = Array.from({ length: 400 }, (_, i) => ({
    key: `k${i}`,
    company: `Firm ${i}`,
    title: `A long programme title for a big day, number ${i} of many`,
    url: `https://firm${i}.example/careers/students/programmes/${i}?ref=board`,
    kind: kinds[i % kinds.length],
    details: "Applications just opened · London · Apply with CV and written answers",
    deadline: "2027-01-20",
  }));
  const tracker = "https://tracker.example/#t=abc";
  const email = renderEmail({ sections: [{ name: "The Trackr", sourceId: "trackr", firstScan: false, entries }], outstanding: entries.slice(0, 200), trackerUrl: tracker, trackerKind: "site", stopUrl: `${tracker}&stop=1`, now: new Date("2027-01-02T06:00:00Z") });
  assert.ok(Buffer.byteLength(email.html) <= HTML_BUDGET, `${Buffer.byteLength(email.html)} bytes`);
  assert.match(email.html, /stop=1/, "the footer's links are still there");
  assert.match(email.html, /and \d+ more/);
});

test("next steps: an online test at a firm with drills on the site links them, as the evening reminder does", () => {
  const tracker = "https://ahmadstrackr.me/#t=abc";
  const reminders = [
    { company: "Optiver", title: "FutureFocus", url: "https://optiver.com/", status: "online_test", nextStep: "2026-12-21", days: 1, application: null },
    { company: "Nowhere Ltd", title: "Internship", url: "https://nowhere.example/", status: "interview", nextStep: "2026-12-21", days: 1, application: { basis: "trackr", materials: [], stages: ["Video interview"], tests: [] } },
  ];
  const email = renderEmail({ sections: [], outstanding: [], trackerUrl: tracker, trackerKind: "site", applications: { counts: {}, reminders }, now: new Date("2026-12-20T06:00:00Z") });
  assert.match(email.html, /href="https:\/\/ahmadstrackr\.me\/practice\/[a-z0-9-]+"/);
  assert.match(email.html, /All \d+ for Optiver/);
  assert.match(email.text, /Practice: .*https:\/\/ahmadstrackr\.me\/practice\/[a-z0-9-]+/);
  // "All N" only when there are more than the ones named.
  const one = renderEmail({ sections: [], outstanding: [], trackerUrl: tracker, trackerKind: "site", applications: { counts: {}, reminders: [{ ...reminders[0], company: "Morgan Stanley" }] }, now: new Date("2026-12-20T06:00:00Z") });
  assert.match(one.html, /ahmadstrackr\.me\/practice\//);
  assert.doesNotMatch(one.html + one.text, /All 1 for/);
  // No drills for an interview: the general practice, as before.
  assert.doesNotMatch(email.text.split("Nowhere Ltd")[1] ?? "", /ahmadstrackr\.me\/practice/);
});

// "Yours, closing soon": what someone follows, hasn't applied to, and closes within the week.
const yours = (company, deadline, extra = {}) => ({ key: `trackr:${company}`, company, title: `${company} Programme`, url: `https://x.test/yours/${encodeURIComponent(company)}`, kind: "Placement", deadline, ...extra });
const SITE = { trackerUrl: "https://t.test/#t=abc", stopUrl: "https://t.test/#t=abc&stop=1", trackerKind: "site", now: NOW };
const headingsOf = (html) => [...html.matchAll(/<h2[^>]*>([^<]+)/g)].map((m) => m[1].trim());

test("what someone follows closing in 3 days leads the subject, and has a section at the top, once", () => {
  const closing = [yours("BCG", "2026-10-15", { mayCloseEarly: true }), yours("Bain", "2026-10-17")];
  const { subject, text, html } = renderEmail({ sections: SECTIONS, outstanding: OUTSTANDING, closing, ...SITE });
  assert.match(subject, /^BCG closes in 3 days · 4 new opportunities/);
  assert.equal(headingsOf(html)[0], "Yours, closing soon");
  assert.match(text, /YOURS, CLOSING SOON \(2\)\nYou follow these and haven’t marked them as applied\. Once you do, the reminders stop\.\n\nBCG: BCG Programme\n  Closes in 3 days · Placement · May close early\n  https:\/\/x\.test\/yours\/BCG\n/);
  assert.doesNotMatch(text.match(/Bain: .*\n.*/)[0], /early/, "only where it's true");
  for (const e of closing) {
    assert.equal(text.split(e.url).length - 1, 1, `${e.company} once in the text`);
    assert.equal(html.split(`href="${e.url}"`).length - 1, 1, `${e.company} once in the HTML`);
  }
  assert.doesNotMatch(html, /style="[^"]*"[A-Za-z]/);
});

test("the subject's counts take in what they follow, in the HTML and the text alike", () => {
  const closing = [yours("BCG", "2026-10-15"), yours("Bain", "2026-10-17"), yours("LEK", "2026-10-19")];
  const without = renderEmail({ sections: SECTIONS, outstanding: OUTSTANDING, ...SITE });
  const withYours = renderEmail({ sections: SECTIONS, outstanding: OUTSTANDING, closing, ...SITE });
  const count = (s, what) => Number(s.match(new RegExp(`(\\d+) ${what}`))?.[1] ?? 0);
  for (const what of ["coming up", "closing within 7 days"]) assert.equal(count(withYours.subject, what), count(without.subject, what) + 3, what);
  assert.equal(withYours.text.split("\n")[1], withYours.subject.split(" · ").slice(1).join(" · "), "the text says the same as the subject");
  // The picture of the fortnight counts them too.
  const more = [yours("PwC", "2026-10-20"), yours("EY", "2026-10-21"), yours("KPMG", "2026-10-22"), yours("Aon", "2026-10-23")];
  const total = (extra) => Number(renderEmail({ sections: [], outstanding: more, ...extra, ...SITE }).html.match(/>(\d+) close in the next two weeks</)[1]);
  assert.deepEqual([total({}), total({ closing })], [4, 7]);
});

test("the subject for one firm, several, and a roundup; what just opened still goes first", () => {
  const subject = (closing, extra = {}) => renderEmail({ sections: [], outstanding: [], closing, ...SITE, ...extra }).subject;
  assert.equal(subject([yours("BCG", "2026-10-15")], { alertsOnly: true }), "BCG closes in 3 days");
  assert.equal(subject([yours("BCG", "2026-10-15"), yours("BCG", "2026-10-15", { key: "trackr:b2" })], { alertsOnly: true }), "BCG closes in 3 days");
  assert.equal(subject([yours("BCG", "2026-10-15"), yours("Bain", "2026-10-15")], { alertsOnly: true }), "2 programmes you follow close in 3 days");
  // Not on the other days: it's in the email, but it isn't the headline.
  for (const day of ["2026-10-14", "2026-10-16", "2026-10-19"]) assert.doesNotMatch(subject([yours("BCG", day)]), /BCG|closes? in/);
  // A roundup covers the week, so it's a figure there.
  assert.match(subject([yours("BCG", "2026-10-15")], { sections: SECTIONS, weekly: true }), /^4 new opportunities · 1 you follow closing soon/);
  const opened = { name: "Opened, as you asked", sourceId: "followed", firstScan: false, entries: [yours("Goldman Sachs", "2026-11-30")] };
  assert.match(subject([yours("BCG", "2026-10-15")], { sections: [opened], alertsOnly: true }), /^Goldman Sachs just opened · 1 you follow closing in 3 days/);
});

test("the short email for \"only what I follow\" says why it came, once, and how to stop it", () => {
  const { text, html } = renderEmail({ sections: [], outstanding: [], closing: [yours("BCG", "2026-10-15")], alertsOnly: true, ...SITE });
  for (const body of [text, html]) assert.equal(body.split("You follow this and haven’t marked it as applied. Once you do, the reminders stop.").length - 1, 1);
  assert.match(text, /Change or stop these emails: https:\/\/t\.test\/#t=abc&stop=1/);
  assert.doesNotMatch(text, /You asked us to tell you/, "nothing opened");
});

test("with eight followed on the biggest day, nothing of theirs is cut and the email stays under Gmail's limit, footer and all", async () => {
  const { HTML_BUDGET } = await import("../src/email.js");
  const now = new Date("2027-01-01T06:00:00Z");
  const kinds = ["Spring week", "Summer internship", "Placement", "Insight event", "Off-cycle internship"];
  const entry = (i, deadline) => ({ key: `k${i}`, company: `Firm & Partners’ ${i}`, title: `A long programme title for a big day, number ${i} of many`, url: `https://firm${i}.example/careers/students/programmes/${i}?ref=board`, kind: kinds[i % kinds.length], details: "Applications just opened · London", deadline });
  const closing = Array.from({ length: 11 }, (_, i) => yours(`A Long Firm Name LLP ${i}`, i < 4 ? "2027-01-04" : "2027-01-08", { title: `2027 Industrial Placement in Engineering and Technology, number ${i}`, mayCloseEarly: true }));
  for (const weekly of [false, true]) {
    const { html, text } = renderEmail({
      sections: [{ name: "The Trackr", sourceId: "trackr", firstScan: false, entries: Array.from({ length: 400 }, (_, i) => entry(i, "2027-01-20")) }],
      outstanding: Array.from({ length: 113 }, (_, i) => entry(1000 + i, "2027-01-04")),
      closing, weekly, ...SITE, now,
    });
    assert.ok(Buffer.byteLength(html) <= HTML_BUDGET, `${Buffer.byteLength(html)} bytes`);
    for (const [i, e] of closing.entries()) assert.equal(html.includes(`href="${e.url}"`), i < 8, e.company);
    assert.match(html, /and 3 more/);
    assert.match(html, /href="https:\/\/t\.test\/#t=abc&amp;stop=1"/, "the stop link");
    assert.match(html, /<\/html>\s*$/);
    assert.match(text, /&stop=1/);
  }
});

test("when this week's closing dates run past the end of Coming up, it links the list filtered to them", () => {
  const rows = (n, deadline) => Array.from({ length: n }, (_, i) => yours(`Firm ${String(i).padStart(2, "0")}`, deadline));
  const send = (outstanding, extra = {}) => renderEmail({ sections: [], outstanding, ...SITE, ...extra });
  const cut = send(rows(18, "2026-10-19"));
  assert.match(cut.html, /<a href="https:\/\/t\.test\/\?soon=1#t=abc"[^>]*>See everything closing within 7 days<\/a>/);
  assert.match(cut.text, /See everything closing within 7 days: https:\/\/t\.test\/\?soon=1#t=abc/);
  assert.doesNotMatch(cut.text, /and 8 more/, "one link, not two");
  // All of this week's are shown (or the rest are later): the count, as before.
  for (const outstanding of [rows(18, "2026-10-21"), [...rows(9, "2026-10-14"), ...rows(9, "2026-10-21")]]) {
    const { html, text } = send(outstanding);
    assert.doesNotMatch(html + text, /soon=1/);
    assert.match(text, /and 8 more on your tracker/);
  }
  assert.doesNotMatch(send(rows(9, "2026-10-14")).text, /soon=1|more on your tracker/);
  // The GitHub checklist has no such filter.
  assert.doesNotMatch(send(rows(18, "2026-10-19"), { trackerUrl: "https://github.com/x/y/issues/1", trackerKind: "issue" }).text, /soon=1/);
});

test("the log's size line gives the biggest email, and warns only when one is over the limit", () => {
  assert.equal(sizeLine([20_000, 94_966, 61_000]), "Biggest email: 95.0 KB of the 95.0 KB we allow.");
  assert.equal(sizeLine([95_000]), "Biggest email: 95.0 KB of the 95.0 KB we allow.");
  assert.equal(sizeLine([30_000, 95_600]), "Warning: Biggest email: 95.6 KB of the 95.0 KB we allow. 1 went over, so Gmail may have hidden the end of it.");
  assert.match(sizeLine([96_000, 103_000]), /103\.0 KB .* 2 went over, so Gmail may have hidden the end of them\.$/);
});
