import { test } from "node:test";
import assert from "node:assert/strict";
import { emailFor } from "../src/personal.js";

const MONDAY = new Date("2026-10-19T06:00:00Z");
const TUESDAY = new Date("2026-10-20T06:00:00Z");

const L = (key, kind, extra = {}) => ({ key, company: key, title: key, url: `https://x.test/${key}`, kind, ...extra });
const spring = L("trackr:s", "Spring week", { deadline: "2026-12-01" });
const event = L("targetjobs:e", "Event", { eventDate: "2026-12-02" });
const insight = L("higherin:i", "Insight day", { deadline: "2026-10-21" }); // closes within 3 days of Monday
const current = [spring, event, insight];
const sections = [{ name: "The Trackr", sourceId: "trackr", firstScan: false, entries: [spring] }, { name: "TargetJobs", sourceId: "targetjobs", firstScan: false, entries: [event] }];
const base = {
  sections,
  current,
  freshKeys: new Set(["trackr:s", "targetjobs:e"]),
  listings: new Map(current.map((e) => [e.key, e])),
  sourceNames: { trackr: "The Trackr", targetjobs: "TargetJobs", higherin: "Higherin" },
  remindDays: 3,
  firstSeen: {
    firstUpload: "2026-10-01T06:00:00Z",
    firstSeen: { "trackr:s": "2026-10-01T06:00:00Z", "targetjobs:e": "2026-10-17T06:00:00Z", "higherin:i": "2026-10-10T06:00:00Z" },
  },
};
const person = (extra = {}) => ({ welcomedAt: "2026-10-01", frequency: "daily", types: null, progress: {}, ...extra });

test("daily: only the types you picked", () => {
  const plan = emailFor(person({ types: ["events"] }), { ...base, now: TUESDAY });
  assert.equal(plan.send, true);
  assert.deepEqual(plan.sections.map((s) => s.entries.map((e) => e.key)), [["targetjobs:e"]]);
  assert.deepEqual(plan.outstanding.map((e) => e.key), [], "the insight day isn't wanted");
});

test("daily: nothing new for you and nothing closing means no email", () => {
  const plan = emailFor(person({ types: ["work"] }), { ...base, now: TUESDAY });
  assert.equal(plan.send, false);
});

test("daily: what you've marked doesn't come up again", () => {
  const plan = emailFor(person({ progress: { "trackr:s": { status: "applied" } } }), { ...base, now: TUESDAY });
  assert.deepEqual(plan.sections.map((s) => s.sourceId), ["targetjobs"]);
});

test("weekly: on Mondays, everything new in the last 7 days (not the first upload)", () => {
  const plan = emailFor(person({ frequency: "weekly" }), { ...base, now: MONDAY });
  assert.equal(plan.send, true);
  assert.equal(plan.weekly, true);
  assert.deepEqual(plan.sections.map((s) => [s.name, s.entries.map((e) => e.key)]), [["TargetJobs", ["targetjobs:e"]]]);
  // The spring week was in the first upload, and the insight day is older than a week: "coming up"/counted instead.
  assert.deepEqual(plan.outstanding.map((e) => e.key).sort(), ["higherin:i", "trackr:s"]);
});

test("weekly: other days stay quiet, unless one of your next steps is due", () => {
  assert.equal(emailFor(person({ frequency: "weekly" }), { ...base, now: TUESDAY }).send, false);
  const due = person({ frequency: "weekly", progress: { "trackr:s": { status: "online_test", nextStep: "2026-10-21" } } });
  const plan = emailFor(due, { ...base, now: TUESDAY });
  assert.equal(plan.send, true);
  assert.deepEqual(plan.applications.reminders.map((r) => r.key), ["trackr:s"]);
});

test("a welcome or a test always sends", () => {
  assert.equal(emailFor(person({ types: ["work"], welcomedAt: null }), { ...base, now: TUESDAY }).send, true);
  assert.equal(emailFor(person({ frequency: "weekly" }), { ...base, now: TUESDAY, test: true }).send, true);
});

test("campus events only reach people at that university", () => {
  const campus = L("targetjobs:c", "Event", { title: "Meet PwC at University of Exeter", details: "University of Exeter", eventDate: "2026-12-03" });
  const withCampus = { ...base, current: [...current, campus], sections: [{ name: "TargetJobs", sourceId: "targetjobs", firstScan: false, entries: [event, campus] }], freshKeys: new Set(["targetjobs:e", "targetjobs:c"]) };
  const keysFor = (university) => emailFor(person({ university }), { ...withCampus, now: TUESDAY }).sections.flatMap((s) => s.entries.map((e) => e.key));
  assert.deepEqual(keysFor(null), ["targetjobs:e"]);
  assert.deepEqual(keysFor("Exeter University"), ["targetjobs:e", "targetjobs:c"]);
  assert.deepEqual(keysFor("Durham University"), ["targetjobs:e"]);
});

test("until someone says what they're applying for, internships and placements stay out of their email", () => {
  const internship = { key: "trackr:intern", company: "Lazard", title: "2027 Summer Internship", kind: "Summer internship", deadline: "2026-12-20", url: "https://example.com/i" };
  const spring = { key: "trackr:spring", company: "Citi", title: "Spring Week", kind: "Spring week", deadline: "2026-12-20", url: "https://example.com/s" };
  const args = { sections: [{ name: "The Trackr", sourceId: "trackr", firstScan: false, entries: [internship, spring] }], current: [internship, spring], freshKeys: new Set(["trackr:intern", "trackr:spring"]), listings: [], sourceNames: {}, remindDays: 3, now: new Date("2026-11-03T06:00:00Z") };
  const keys = (p) => emailFor(p, args).sections.flatMap((s) => s.entries.map((e) => e.key));
  const someone = { welcomedAt: "2026-10-01", frequency: "daily", progress: {} };
  assert.deepEqual(keys({ ...someone, types: null }), ["trackr:spring"]);
  assert.deepEqual(keys({ ...someone, types: ["internships"] }), ["trackr:intern"]);
});
