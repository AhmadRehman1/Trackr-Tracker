import { test, beforeEach, afterEach, mock } from "node:test";
import assert from "node:assert/strict";

// The website's date labels ("Closes in 3 days", "Tomorrow"), with the clock
// frozen and the device in London, where nearly everyone using it is.
process.env.TZ = "Europe/London";
globalThis.location ??= new URL("https://ahmadstrackr.me/opportunities");
const { daysUntil, formatDate, relativeDay, describeWhen, closesWithin, nextDateOf, isRegisterInterest, displayTitle, isOpenNow, dateOf, deadlineStatus, openState, countdown, openedLabel, verifiedLabel, notOpenYet } = await import(
  "../site/app/src/lib/dates.js"
);

// Wednesday 21 October 2026, mid-morning in London.
const NOW = "2026-10-21T10:00:00Z";
const at = (iso) => mock.timers.setTime(Date.parse(iso));
beforeEach(() => mock.timers.enable({ apis: ["Date"], now: Date.parse(NOW) }));
afterEach(() => mock.timers.reset());

test("daysUntil counts whole days from today", () => {
  assert.equal(daysUntil("2026-10-21"), 0);
  assert.equal(daysUntil("2026-10-22"), 1);
  assert.equal(daysUntil("2026-10-20"), -1);
  assert.equal(daysUntil("2027-01-01"), 72);
});

test("just after midnight in summer time, today is already the new day", () => {
  // 00:30 on 22 October in London is still 21 October in UTC.
  at("2026-10-21T23:30:00Z");
  assert.equal(daysUntil("2026-10-22"), 0);
  assert.equal(describeWhen({ deadline: "2026-10-22" }).label, "Closes today");
  assert.equal(describeWhen({ deadline: "2026-10-21" }).label, "Closed 21 Oct");
});

test("across the clocks going back, a day is still a day", () => {
  // British Summer Time ends on 25 October 2026.
  at("2026-10-24T22:00:00Z");
  assert.equal(daysUntil("2026-10-26"), 2);
});

test("formatDate leaves out this year and shows any other", () => {
  assert.equal(formatDate("2026-11-06"), "6 Nov");
  assert.equal(formatDate("2027-01-15"), "15 Jan 2027");
});

test("relativeDay: today, tomorrow, within the week, later, and past", () => {
  assert.equal(relativeDay("2026-10-21"), "today");
  assert.equal(relativeDay("2026-10-22"), "tomorrow");
  assert.equal(relativeDay("2026-10-28"), "in 7 days");
  assert.equal(relativeDay("2026-10-29"), "29 Oct");
  assert.equal(relativeDay("2026-10-12"), "was 12 Oct");
});

test("describeWhen: closing dates, urgent within a week", () => {
  assert.deepEqual(describeWhen({ deadline: "2026-10-21" }), { label: "Closes today", urgent: true });
  assert.deepEqual(describeWhen({ deadline: "2026-10-22" }), { label: "Closes tomorrow", urgent: true });
  assert.deepEqual(describeWhen({ deadline: "2026-10-28" }), { label: "Closes in 7 days", urgent: true });
  assert.deepEqual(describeWhen({ deadline: "2026-10-29" }), { label: "Closes 29 Oct", urgent: false });
  assert.deepEqual(describeWhen({ deadline: "2026-10-20" }), { label: "Closed 20 Oct" });
});

test("describeWhen: events say when they are; programmes when they start", () => {
  assert.deepEqual(describeWhen({ kind: "Event", eventDate: "2026-10-21" }), { label: "Today", soon: true });
  assert.deepEqual(describeWhen({ kind: "Event", eventDate: "2026-10-24" }), { label: "In 3 days", soon: true });
  assert.deepEqual(describeWhen({ kind: "Event", eventDate: "2026-11-30" }), { label: "30 Nov", soon: false });
  assert.deepEqual(describeWhen({ kind: "Spring week", eventDate: "2026-10-22" }), { label: "Starts Tomorrow", soon: true });
  assert.deepEqual(describeWhen({ kind: "Spring week", eventDate: "2026-10-24" }), { label: "Starts in 3 days", soon: true });
  assert.deepEqual(describeWhen({ kind: "Event", eventDate: "2026-10-01" }), { label: "Was 1 Oct" });
  // A closing date comes first; nothing at all means no label.
  assert.equal(describeWhen({ deadline: "2026-10-29", eventDate: "2026-10-22" }).label, "Closes 29 Oct");
  assert.equal(describeWhen({}), null);
});

test("closesWithin counts today and stops at the limit, never the past", () => {
  assert.equal(closesWithin({ deadline: "2026-10-21" }, 7), true);
  assert.equal(closesWithin({ deadline: "2026-10-28" }, 7), true);
  assert.equal(closesWithin({ deadline: "2026-10-29" }, 7), false);
  assert.equal(closesWithin({ deadline: "2026-10-20" }, 7), false);
  assert.equal(closesWithin({ eventDate: "2026-10-22" }, 7), false);
});

test("nextDateOf skips dates that have passed; dateOf doesn't", () => {
  assert.equal(nextDateOf({ deadline: "2026-10-20", eventDate: "2026-11-02" }), "2026-11-02");
  assert.equal(nextDateOf({ deadline: "2026-10-25", eventDate: "2026-11-02" }), "2026-10-25");
  assert.equal(nextDateOf({ deadline: "2026-10-01", eventDate: "2026-10-02" }), null);
  assert.equal(dateOf({ deadline: "2026-10-01", eventDate: "2026-10-02" }), "2026-10-01");
  assert.equal(dateOf({}), null);
});

test("register-your-interest listings are spotted by title or by the daily run's marker", () => {
  assert.ok(isRegisterInterest({ title: "Register Your Interest - Spring Week" }));
  assert.ok(isRegisterInterest({ title: "register interest: Insight Day" }));
  assert.ok(isRegisterInterest({ title: "Spring Week", details: "Register interest · London" }));
  assert.ok(!isRegisterInterest({ title: "Spring Week", details: "London" }));
  assert.equal(displayTitle({ title: "Register Your Interest – Spring Week" }), "Spring Week");
  assert.equal(displayTitle({ title: "Spring Week" }), "Spring Week");
  // After the title too.
  assert.ok(isRegisterInterest({ title: "Audit Placement - Register your interest" }));
  assert.equal(displayTitle({ title: "Audit Placement - Register your interest" }), "Audit Placement");
  assert.equal(displayTitle({ title: "London Insight Programe 2027" }), "London Insight Programme 2027", "misspelt where it comes from");
  assert.equal(displayTitle({ title: "Programme Researcher" }), "Programme Researcher");
  assert.equal(displayTitle({ title: "Summer Internship – Register interest" }), "Summer Internship");
  for (const title of ["Internship - Interest Rate Derivatives", "Internship - Conflicts of Interest", "Placement - Register of Interests", "Placement: how to register your interest", "Placement - Register your interest in Audit"]) {
    assert.ok(!isRegisterInterest({ title }), title);
    assert.equal(displayTitle({ title }), title);
  }
  assert.equal(displayTitle({}), "");
});

test("isOpenNow: not closed, not opening later, and not register-interest only", () => {
  assert.ok(isOpenNow({ deadline: "2026-10-28", details: "London" }));
  assert.ok(isOpenNow({ details: "Rolling deadline" }));
  assert.ok(!isOpenNow({ deadline: "2026-10-20" }));
  assert.ok(!isOpenNow({ details: "Not open yet" }));
  assert.ok(!isOpenNow({ details: "Opens 3 Nov · London" }));
  assert.ok(!isOpenNow({ title: "Register Your Interest - Spring Week" }));
});

test("isOpenNow: a listing with no closing date and nothing saying it's rolling isn't counted as open", () => {
  assert.ok(!isOpenNow({ details: "London" }));
  assert.ok(!isOpenNow({}));
  assert.ok(isOpenNow({ apply: { flags: [{ tone: "rolling" }] } }));
  assert.ok(isOpenNow({ mayCloseEarly: true }));
});

test("deadlineStatus: open, may close early, rolling, not confirmed, opening soon and closed", () => {
  const id = (l) => deadlineStatus({ active: true, ...l }).id;
  assert.equal(id({ deadline: "2026-11-05" }), "open");
  assert.equal(id({ deadline: "2026-11-05", mayCloseEarly: true }), "closingEarly");
  assert.equal(id({ deadline: "2026-11-05", apply: { flags: [{ tone: "rolling" }] } }), "closingEarly");
  assert.equal(id({ details: "Rolling deadline" }), "rolling");
  assert.equal(id({}), "unconfirmed");
  assert.equal(id({ details: "Not open yet (last year it opened 14 Nov)", opening: { lastYear: "2025-11-14" } }), "opening");
  assert.equal(id({ deadline: "2027-01-24", opening: { opens: "2027-01-01" } }), "opening");
  assert.equal(id({ deadline: "2026-10-20" }), "closed");
  assert.equal(deadlineStatus({ active: false, deadline: "2026-11-05" }).id, "closed");
  assert.equal(deadlineStatus({ active: true, deadline: "2027-01-24", opening: { opens: "2027-01-01" } }).label, "Opens 1 Jan 2027");
  assert.equal(deadlineStatus({ active: true, details: "Not open yet", opening: { lastYear: "2025-11-14" } }).label, "Opening soon · last year 14 Nov 2025");
  // Last year it had opened by now (1 Oct): it may be open already, so it says check.
  assert.deepEqual(deadlineStatus({ active: true, details: "Not open yet (last year it opened 1 Oct)", opening: { lastYear: "2025-10-01" } }), { id: "due", label: "May be open now · last year it opened 1 Oct 2025" });
  assert.ok(!isOpenNow({ details: "Not open yet", opening: { lastYear: "2025-10-01" } }), "not counted as taking applications");
  // Unless someone has checked and it's still shut.
  assert.equal(id({ details: "Not open yet", opening: { lastYear: "2025-10-01" }, checkedNotOpen: true }), "opening");
  assert.equal(deadlineStatus({ active: true }).label, "Closing date not confirmed");
  // Once its opening date has come, it's open.
  at("2027-01-02T10:00:00Z");
  assert.equal(id({ deadline: "2027-01-24", opening: { opens: "2027-01-01" } }), "open");
});

test("openState sorts the list: taking applications, date not confirmed, may be open now, opening later, closed", () => {
  assert.equal(openState({ active: true, deadline: "2026-11-05" }), 0);
  assert.equal(openState({ active: true, details: "Rolling deadline" }), 0);
  assert.equal(openState({ active: true }), 1);
  assert.equal(openState({ active: true, details: "Not open yet", opening: { lastYear: "2025-10-01" } }), 2);
  assert.equal(openState({ active: true, details: "Not open yet" }), 3);
  assert.equal(openState({ active: false, deadline: "2026-11-05" }), 4);
  assert.ok(notOpenYet({ title: "Register your interest - Spring Week" }));
});

test("countdown, opened and who checked the date", () => {
  assert.equal(countdown({ deadline: "2026-11-30" }), "40 days left");
  assert.equal(countdown({ deadline: "2026-10-22" }), "1 day left");
  assert.equal(countdown({ deadline: "2026-10-21" }), "Last day");
  assert.equal(countdown({ deadline: "2026-10-20" }), null);
  assert.equal(countdown({}), null);
  assert.equal(openedLabel({ opened: "2026-10-01" }), "Opened 1 Oct");
  assert.equal(openedLabel({ opened: "2026-11-01" }), null);
  assert.equal(verifiedLabel({ verified: { on: "2026-10-07", by: "firm" } }), "Date checked on the firm’s page 7 Oct");
  assert.equal(verifiedLabel({ verified: { on: "2026-10-07", by: "aggregator" } }), "Date from other trackers, not yet confirmed by the firm");
  assert.equal(verifiedLabel({}), null);
});

test("pipe-separated titles from firms' careers sites read as a sentence; others are left alone", async () => {
  const { tidyTitle, displayTitle } = await import("../site/app/src/lib/dates.js");
  for (const [raw, shown] of [
    ["2027 | EMEA | Birmingham | Engineering | Summer Analyst", "Engineering Summer Analyst 2027 - Birmingham"],
    ["2027 | EMEA | London | Asset Management | Private Credit | Seasonal/Off-Cycle", "Asset Management (Private Credit) Off-cycle Internship 2027 - London"],
    ["2027 | EMEA | London | FICC & Equities (Sales & Trading) | Seasonal/OffCycle", "FICC & Equities (Sales & Trading) Off-cycle Internship 2027 - London"],
    ["2027 | Year Long Internship Program | DA Engineer", "Year Long Internship Program - DA Engineer 2027"],
    ["DealCloud Internship | London | 6-months", "DealCloud Internship - 6-months - London"],
    ["Year in Industry Placement | Finance", "Year in Industry Placement - Finance"],
    ["2027 | EMEA", "2027 | EMEA"],
    ["Spring Insight Programme 2027", "Spring Insight Programme 2027"],
    ["Analyst - Programme | ", "Analyst - Programme"],
  ]) assert.equal(tidyTitle(raw), shown, raw);
  // Shown tidied, after the register-interest prefix comes off; the stored title is untouched.
  const l = { title: "Register interest - 2027 | EMEA | London | Engineering | Summer Analyst" };
  assert.equal(displayTitle(l), "Engineering Summer Analyst 2027 - London");
  assert.equal(l.title, "Register interest - 2027 | EMEA | London | Engineering | Summer Analyst");
});
