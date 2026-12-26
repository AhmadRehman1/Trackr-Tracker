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

test("deadlineFromText reads the ways firms write a closing date (all from adverts read on 22 Dec 2026)", async () => {
  const { deadlineFromText } = await import("../src/dates.js");
  const now = new Date("2026-12-22T12:00:00Z");
  for (const [text, date] of [
    // TC Group, PA Consulting, Deloitte, Coppett Hill, WTW, Cummins, Knight Frank, Burges Salmon
    ["the dates for these are as follows: <p>Closing date - 31st January 2027</p><p>Telephone interview dates - Anticipated w/c 15th and 22nd February 2027</p>", "2027-01-31"],
    ["This role will be closing on Monday 25th January at 9:00am.", "2027-01-25"],
    ["Applications will close at 12pm (noon) on Friday 29th January 2027. Start &amp; End Date: 14th June to 20th August 2027", "2027-01-29"],
    ["Application deadline: Applications for the Analyst position (September 2027 start) will close by 11:59pm GMT 31st December 2026. Christmas applications: if you submit after 6:00pm GMT 23rd December", "2026-12-31"],
    ["<b>Closing Date:&nbsp;</b>1st February 2027", "2027-02-01"],
    ["CLOSING DATE: 18th December", "2026-12-18"],
    ["CLOSING DATE: 13th of November 2026", "2026-11-13"],
    ["Applications open : Monday 11th January 2027 Applications close : 11:59pm on Monday 22nd February 2027", "2027-02-22"],
    ["Vacation Scheme application deadline &ndash; 5 January 2027", "2027-01-05"],
    ["Application Deadline 1 November, 2026", "2026-11-01"],
    ["Deadline: 23:59, 8 January 2027", "2027-01-08"],
    // The same date twice is one date.
    ["Closing date: 8 January 2027. Apply by January 8, 2027.", "2027-01-08"],
  ]) assert.equal(deadlineFromText(text, now), date, text);
});

test("deadlineFromText says nothing when the text isn't clear", async () => {
  const { deadlineFromText } = await import("../src/dates.js");
  const now = new Date("2026-12-22T12:00:00Z");
  for (const text of [
    // Bosch: 4 January or 1 April; and a month with no day.
    "Deadline for Applications: 04/01/2027",
    "Deadline for Applications: January 2027",
    // Cummins, word for word.
    "CLOSING DATE: (6 weeks from closing date)",
    // Two programmes on one page (St James's Place).
    "Finance placement: applications close 23 December 2026. Investment placement: applications close 8 January 2027.",
    // With no year, the weekday has to fit: 25 January 2027 is a Monday.
    "This role will be closing on Friday 25th January.",
    // Not about applying.
    "Our office will close on 24 December and the careers site will be closed from 18 December 2026.",
    "We reserve the right to close this vacancy at any time.",
  ]) assert.equal(deadlineFromText(text, now), null, text);
  // With the year written, the weekday is the slip (Burges Salmon's site has 5 January 2027, a Tuesday).
  assert.equal(deadlineFromText("submit your application before midnight on Monday 5 January 2027 to be considered", now), "2027-01-05");
});

test("a mistyped year isn't a date", async () => {
  const { toIsoDate } = await import("../src/dates.js");
  assert.equal(toIsoDate("0206-11-18T00:00:00.000Z"), null);
  assert.equal(toIsoDate("1025-09-22"), null);
  assert.equal(toIsoDate("2026-11-18"), "2026-11-18");
});
