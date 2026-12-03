import { test } from "node:test";
import assert from "node:assert/strict";
import { isLateBackup, londonHour } from "../src/dates.js";

test("London time, in winter and summer", () => {
  assert.equal(londonHour(new Date("2026-12-02T02:09:00Z")), 2);
  assert.equal(londonHour(new Date("2026-07-01T05:00:00Z")), 6, "summer time is an hour ahead");
});

test("a backup run from GitHub's schedule before 6am in London is yesterday's, arriving late, and does nothing", () => {
  // 1 December's backup ran at 02:09 on 2 December and sent that day's email at 2am.
  assert.equal(isLateBackup("schedule", new Date("2026-12-02T02:09:00Z")), true);
  assert.equal(isLateBackup("schedule", new Date("2026-12-02T05:59:00Z")), true);
  // On time (06:15 and 07:00 UTC), or late the same day: still the backup.
  assert.equal(isLateBackup("schedule", new Date("2026-12-02T06:15:00Z")), false);
  assert.equal(isLateBackup("schedule", new Date("2026-12-02T19:01:00Z")), false);
  assert.equal(isLateBackup("schedule", new Date("2026-07-01T05:15:00Z")), false, "06:15 in London in summer");
  // The website's 6am start, and runs started by hand, always go ahead.
  assert.equal(isLateBackup("workflow_dispatch", new Date("2026-12-02T05:45:00Z")), false);
  assert.equal(isLateBackup(undefined, new Date("2026-12-02T02:00:00Z")), false);
});
