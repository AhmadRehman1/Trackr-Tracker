import { test } from "node:test";
import assert from "node:assert/strict";

test("toIsoDate: ISO dates as written, date-times as London's date, and no guessing", async () => {
  const { toIsoDate } = await import("../src/dates.js");
  assert.equal(toIsoDate("2026-11-01"), "2026-11-01");
  assert.equal(toIsoDate("2027-01-10T00:00:00Z"), "2027-01-10");
  // Midnight in UK summer time, written either way, is still 1 July.
  assert.equal(toIsoDate("2026-07-01T00:00:00+01:00"), "2026-07-01");
  assert.equal(toIsoDate("2026-06-30T23:00:00.000Z"), "2026-07-01");
  assert.equal(toIsoDate("2026-07-01T09:00:00"), "2026-07-01");
  // Day or month first is a guess, so neither.
  assert.equal(toIsoDate("03/04/2027"), null);
  assert.equal(toIsoDate("Dec 10, 2026"), null);
  assert.equal(toIsoDate("2026-11-31"), null);
  // Unix seconds or milliseconds.
  assert.equal(toIsoDate(1_796_000_000), "2026-11-30");
  assert.equal(toIsoDate(1_796_000_000_000), "2026-11-30");
  assert.equal(toIsoDate(""), null);
});

test("dates that don't exist are null, not the next month", async () => {
  const { parseDayMonthYear, singleDate, deadlineFromText, validDate } = await import("../src/dates.js");
  assert.equal(parseDayMonthYear("31 Nov 2026"), null);
  assert.equal(parseDayMonthYear("29 Feb 2028"), "2028-02-29");
  assert.equal(singleDate("30 Feb", new Date("2026-12-11T12:00:00Z")), null);
  assert.equal(deadlineFromText("Apply by 31st September 2027"), null);
  assert.equal(validDate(2027, 2, 29), null);
});

test("today is London's date, also between midnight and 1am in summer", async () => {
  const { today } = await import("../src/dates.js");
  assert.equal(today(new Date("2026-07-01T23:30:00Z")), "2026-07-02");
  assert.equal(today(new Date("2026-12-11T23:30:00Z")), "2026-12-11");
});

test("deadlineFromText reads a date in figures only when it can be read one way", async () => {
  const { deadlineFromText } = await import("../src/dates.js");
  assert.equal(deadlineFromText("Apply by 15/01/2027"), "2027-01-15");
  assert.equal(deadlineFromText("Deadline: 01/15/2027"), "2027-01-15");
  assert.equal(deadlineFromText("Applications close on 2027-01-15"), "2027-01-15");
  assert.equal(deadlineFromText("Closing date: 03/04/2027"), null);
  assert.equal(deadlineFromText("deadline 31/02/2027"), null);
});
