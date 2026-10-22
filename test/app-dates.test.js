import { test, beforeEach, afterEach, mock } from "node:test";
import assert from "node:assert/strict";

// The website's date labels ("Closes in 3 days", "Tomorrow"), with the clock
// frozen and the device in London, where nearly everyone using it is.
process.env.TZ = "Europe/London";
globalThis.location ??= new URL("https://ahmadstrackr.me/opportunities");
const { daysUntil, formatDate, relativeDay, describeWhen, closesWithin, nextDateOf, isRegisterInterest, displayTitle, isOpenNow, dateOf } = await import(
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
