import { test } from "node:test";
import assert from "node:assert/strict";
import { emailFor, whyNoEmail } from "../src/personal.js";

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

// "Tell me when it opens": a programme the person follows, in today's "Just opened".
const gs = L("trackr:gs", "Spring week", { deadline: "2026-11-30", details: "Applications just opened" });
const jpm = L("trackr:jpm", "Spring week", { deadline: "2026-12-05", details: "Applications just opened" });
const placement = L("higherin:p", "Placement", { deadline: "2026-12-10", details: "Applications just opened" });
const withOpened = {
  ...base,
  current: [...current, gs, jpm, placement],
  sections: [{ name: "Just opened", sourceId: "opened", firstScan: false, entries: [gs, jpm, placement] }, ...sections],
  freshKeys: new Set([...base.freshKeys, "trackr:gs", "trackr:jpm", "higherin:p"]),
  listings: new Map([...current, gs, jpm, placement].map((e) => [e.key, e])),
};
const following = (...keys) => Object.fromEntries(keys.map((k) => [k, { status: "not_started", follow: true }]));
const keysIn = (plan) => plan.sections.map((s) => [s.sourceId, s.entries.map((e) => e.key)]);

test("daily: what you follow comes first, once, even outside the types you picked", () => {
  const plan = emailFor(person({ types: ["spring"], progress: following("trackr:gs", "higherin:p") }), { ...withOpened, now: TUESDAY });
  assert.equal(plan.send, true);
  assert.equal(plan.alertsOnly, false);
  assert.deepEqual(keysIn(plan)[0], ["followed", ["trackr:gs", "higherin:p"]], "a placement, though they picked spring weeks: they asked");
  // Not a second time under "Just opened", where the rest still are.
  assert.deepEqual(keysIn(plan)[1], ["opened", ["trackr:jpm"]]);
  assert.ok(!plan.outstanding.some((e) => e.key === "trackr:gs"));
});

test("weekly: told the day it opens, with just that; the Monday roundup is unchanged", () => {
  const who = person({ frequency: "weekly", progress: following("trackr:gs") });
  const tuesday = emailFor(who, { ...withOpened, now: TUESDAY });
  assert.deepEqual([tuesday.send, tuesday.alertsOnly, tuesday.weekly], [true, true, false]);
  assert.deepEqual(keysIn(tuesday), [["followed", ["trackr:gs"]]]);
  assert.deepEqual(tuesday.outstanding, []);
  // Nothing followed opened: no mid-week email, as before.
  assert.equal(emailFor(person({ frequency: "weekly", progress: following("trackr:nope") }), { ...withOpened, now: TUESDAY }).send, false);
  // On a Monday it leads the roundup.
  const monday = emailFor(who, { ...withOpened, now: MONDAY });
  assert.deepEqual([monday.alertsOnly, monday.weekly], [false, true]);
  assert.equal(keysIn(monday)[0][0], "followed");
});

test("\"only what I follow\": an email only when something followed opens, or one of their own dates is near", () => {
  const quiet = emailFor(person({ frequency: "follows" }), { ...withOpened, now: TUESDAY });
  assert.equal(quiet.send, false, "lots new today, but none of it followed");
  const told = emailFor(person({ frequency: "follows", progress: following("trackr:jpm") }), { ...withOpened, now: TUESDAY });
  assert.deepEqual([told.send, told.alertsOnly], [true, true]);
  assert.deepEqual(keysIn(told), [["followed", ["trackr:jpm"]]]);
  const due = emailFor(person({ frequency: "follows", progress: { "trackr:s": { status: "interview", nextStep: "2026-10-21" } } }), { ...withOpened, now: TUESDAY });
  assert.equal(due.send, true, "their own interview tomorrow still comes");
  assert.deepEqual(due.sections, []);
});

test("no alert for something they've since marked not interested", () => {
  const plan = emailFor(person({ progress: { "trackr:gs": { status: "not_interested", follow: true } } }), { ...withOpened, now: TUESDAY });
  assert.ok(!keysIn(plan).some(([id]) => id === "followed"));
});

test("first years also get the internships that take first years, and hear when one already listed is found to", () => {
  const yes = L("trackr:yes", "Summer internship", { deadline: "2026-12-10", firstYears: "yes", firstYearsWhy: "The listing says: “Any year.”" });
  const no = L("trackr:no", "Summer internship", { deadline: "2026-12-11", firstYears: "no", firstYearsWhy: "Penultimate only." });
  const found = L("trackr:found", "Off-cycle internship", { deadline: "2026-12-12", firstYears: "yes", firstYearsWhy: "The listing says: “First years welcome.”" });
  const older = L("trackr:older", "Placement", { deadline: "2026-12-13", firstYears: "yes", firstYearsWhy: "Higherin: “For 1st and 2nd years”." });
  const all = [...current, yes, no, found, older];
  const input = {
    ...base,
    current: all,
    listings: new Map(all.map((e) => [e.key, e])),
    sections: [...sections, { name: "The Trackr", sourceId: "trackr", firstScan: false, entries: [yes, no] }],
    freshKeys: new Set([...base.freshKeys, "trackr:yes", "trackr:no"]),
    // Found today: already listed (in yesterday's run), so it's news; the placement was found last week.
    firstYearsOpen: { "trackr:yes": "2026-10-20", "trackr:found": "2026-10-20", "trackr:older": "2026-10-14" },
    now: TUESDAY,
  };
  const keys = (plan) => plan.sections.map((s) => [s.sourceId, s.entries.map((e) => e.key)]);

  // The usual first-year choice: the new internship that takes them, and the one just found to.
  const first = emailFor(person(), input);
  assert.deepEqual(keys(first), [["trackr", ["trackr:s"]], ["targetjobs", ["targetjobs:e"]], ["trackr", ["trackr:yes"]], ["first-years", ["trackr:found"]]]);
  assert.ok(first.outstanding.some((e) => e.key === "trackr:older"), "found earlier: with the rest of the list");
  assert.ok(!first.outstanding.some((e) => e.key === "trackr:no" || e.key === "trackr:found"));
  // Something to say even when nothing else is new for them.
  assert.equal(emailFor(person({ types: ["work"] }), input).send, true);
  // Marked as not interested: not news.
  assert.deepEqual(keys(emailFor(person({ types: ["work"], progress: { "trackr:found": { status: "not_interested" } } }), input)), [["trackr", ["trackr:yes"]]]);

  // Applying for internships only: every internship as usual, no first-years section.
  const penultimate = emailFor(person({ types: ["internships"] }), input);
  assert.deepEqual(keys(penultimate), [["trackr", ["trackr:yes", "trackr:no"]]]);

  // Weekly, on a Monday: anything found to take first years in the last 7 days.
  const weekly = emailFor(person({ frequency: "weekly" }), { ...input, now: new Date("2026-10-26T06:00:00Z"), firstSeen: { firstUpload: "2026-10-01T06:00:00Z", firstSeen: {} } });
  assert.deepEqual(keys(weekly), [["first-years", ["trackr:yes", "trackr:found"]]]);
});

test("weekly: what opened this time last year (or says it opens) within 2 weeks gets its own section", async () => {
  const { renderEmail } = await import("../src/email.js");
  const due = L("trackr:due", "Spring week", { details: "Not open yet", opening: { opens: null, lastYear: "2025-10-27" } });
  const opens = L("trackr:opens", "Spring week", { details: "Opens 25 Oct", opening: { opens: "2026-10-25", lastYear: null } });
  const later = L("trackr:later", "Spring week", { details: "Not open yet", opening: { opens: null, lastYear: "2025-12-20" } });
  const overdue = L("trackr:overdue", "Spring week", { details: "Not open yet", opening: { opens: null, lastYear: "2025-10-01" } });
  const all = [...current, due, opens, later, overdue];
  const plan = emailFor(person({ frequency: "weekly" }), { ...base, current: all, listings: new Map(all.map((e) => [e.key, e])), now: MONDAY });
  const soon = plan.sections.find((s) => s.sourceId === "opening-soon");
  assert.deepEqual(soon.entries.map((e) => e.key), ["trackr:opens", "trackr:due"]);
  assert.ok(!plan.outstanding.some((e) => soon.entries.includes(e)), "not repeated under what's still to do");
  // Daily emails don't have it.
  assert.equal(emailFor(person(), { ...base, current: all, now: TUESDAY }).sections.some((s) => s.sourceId === "opening-soon"), false);
  const email = renderEmail({ sections: plan.sections, outstanding: plan.outstanding, weekly: true, now: MONDAY });
  assert.match(email.text, /expected to open in the next 2 weeks \(2\)/i);
  assert.match(email.subject, /1 new opportunity/, "the headline counts only what's new");
});

test("the run's log says why someone got no email today", () => {
  assert.equal(whyNoEmail({ frequency: "weekly" }), "weekly (Mondays)");
  assert.equal(whyNoEmail({ frequency: "follows" }), "only what they follow, and none of it opened or closes in 3 days");
  assert.equal(whyNoEmail({ frequency: "daily" }), "nothing new or closing soon in what they chose");
  assert.equal(whyNoEmail({}), "nothing new or closing soon in what they chose");
});

// "Remind me before it closes": a followed programme that's open, with its closing date near.
const FROM = new Date("2026-11-10T05:45:00Z"); // a Tuesday
const onDay = (n) => new Date(FROM.getTime() + n * 86_400_000);
const bcg = L("trackr:bcg", "Placement", { deadline: "2026-11-20" });
const later = L("trackr:later", "Spring week", { deadline: "2027-02-01" });
const rush = { ...base, current: [bcg, later], sections: [], freshKeys: new Set(), listings: new Map([bcg, later].map((e) => [e.key, e])) };
const follower = (frequency, progress = following("trackr:bcg")) => person({ frequency, types: ["spring"], progress });
const said = (who, input = rush) =>
  Array.from({ length: 12 }, (_, n) => ({ n, plan: emailFor(who, { ...input, now: onDay(n) }) }))
    .filter(({ plan }) => plan.send)
    .map(({ n, plan }) => [10 - n, plan.closing.map((e) => e.key)]);

test("closing soon, daily: what they follow is at the top from 7 days to 2 before, whatever types they picked", () => {
  assert.deepEqual(said(follower("daily")), [7, 6, 5, 4, 3, 2].map((days) => [days, ["trackr:bcg"]]), "the day before is the 6pm email's");
});

test("following something with no closing date sends nothing, until a date is found", () => {
  const undated = { ...bcg, deadline: null };
  const input = { ...rush, current: [undated, later], listings: new Map([undated, later].map((e) => [e.key, e])) };
  for (const frequency of ["daily", "weekly", "follows"]) assert.deepEqual(said(follower(frequency), input).filter(([, closing]) => closing.length > 0), [], frequency);
  // Found with five days to go: the reminders start that morning.
  const from = (n) => (n < 5 ? input : rush);
  const days = Array.from({ length: 12 }, (_, n) => (emailFor(follower("daily"), { ...from(n), now: onDay(n) }).closing.length > 0 ? 10 - n : null)).filter(Boolean);
  assert.deepEqual(days, [5, 4, 3, 2]);
});

test("closing soon, weekly: in the last Monday's roundup before it closes, and no email of its own", () => {
  // Closes Friday 20 Nov: Monday 16 Nov.
  assert.deepEqual(said(follower("weekly")), [[4, ["trackr:bcg"]]]);
  // Whichever day it closes, one Monday gives 3 days' notice or more, or is the only one within reach.
  for (let d = 16; d <= 29; d++) {
    const e = { ...bcg, deadline: `2026-11-${d}` };
    const input = { ...rush, current: [e, later], listings: new Map([[e.key, e]]) };
    const mondays = ["2026-11-09", "2026-11-16", "2026-11-23"].map((m) => new Date(`${m}T05:45:00Z`)).map((now) => emailFor(follower("weekly"), { ...input, now })).filter((p) => p.closing.length > 0);
    assert.ok(mondays.length >= 1, `closing ${d} Nov`);
    assert.ok(mondays.every((p) => p.weekly && p.send));
  }
});

test("closing soon, \"only what I follow\": one short email, 3 days before", () => {
  assert.deepEqual(said(follower("follows")), [[3, ["trackr:bcg"]]]);
  const { alertsOnly, sections, outstanding } = emailFor(follower("follows"), { ...rush, now: onDay(7) });
  assert.deepEqual([alertsOnly, sections, outstanding], [true, [], []]);
});

test("closing soon: stops once it's marked as anything, or unfollowed, and never comes for what isn't followed", () => {
  for (const status of ["applied", "online_test", "interview", "offer", "rejected", "not_interested"]) {
    for (const frequency of ["daily", "weekly", "follows"]) assert.deepEqual(said(follower(frequency, { "trackr:bcg": { status, follow: true } })).filter(([, keys]) => keys.length > 0), [], `${status}, ${frequency}`);
  }
  assert.deepEqual(said(follower("follows", { "trackr:bcg": { status: "not_started", follow: false } })), []);
  assert.deepEqual(said(follower("follows", { "trackr:later": { status: "not_started", follow: true } })), [], "a date months away");
});

test("closing soon: a date moved later is said again for the new date; an event's own date never counts", () => {
  const moved = (n) => (n < 8 ? bcg : { ...bcg, deadline: "2026-11-21" });
  const days = Array.from({ length: 12 }, (_, n) => n).filter((n) => {
    const e = moved(n);
    return emailFor(follower("follows"), { ...rush, current: [e, later], listings: new Map([[e.key, e]]), now: onDay(n) }).send;
  });
  assert.deepEqual(days, [7, 8], "3 days before the 20th, then 3 before the 21st");
  const event = L("trackr:bcg", "Event", { eventDate: "2026-11-20" });
  assert.deepEqual(said(follower("follows"), { ...rush, current: [event, later], listings: new Map([[event.key, event]]) }), []);
});

test("closing soon: in no other section, even when it's new, matches a saved search or just opened", () => {
  const e = { ...bcg, kind: "Spring week" };
  const everywhere = (plan) => [...plan.sections.flatMap((s) => s.entries), ...plan.outstanding, ...plan.closing].filter((x) => x.key === e.key).length;
  const input = (sourceId) => ({ ...rush, current: [e, later], listings: new Map([[e.key, e]]), sections: [{ name: "New", sourceId, firstScan: false, entries: [e] }], freshKeys: new Set([e.key]), firstSeen: { firstUpload: "2026-10-01T06:00:00Z", firstSeen: { [e.key]: "2026-11-12T06:00:00Z" } } });
  for (const frequency of ["daily", "weekly", "follows"]) {
    for (const sourceId of ["trackr", "opened"]) {
      for (let n = 0; n <= 10; n++) {
        const plan = emailFor({ ...follower(frequency), searches: [{ query: "q=bcg", name: "bcg", createdAt: "2026-10-01T06:00:00Z" }] }, { ...input(sourceId), now: onDay(n) });
        assert.ok(everywhere(plan) <= 1, `${frequency}, ${sourceId}, ${10 - n} days: ${everywhere(plan)} times`);
      }
    }
  }
  // The day it opens it's said as that, not as a reminder too.
  const both = emailFor(follower("follows"), { ...input("opened"), now: onDay(7) });
  assert.deepEqual([keysIn(both), both.closing], [[["followed", ["trackr:bcg"]]], []]);
});

test("closing soon: following something that's already open brings no \"opened\" email", () => {
  for (const frequency of ["daily", "weekly", "follows"]) {
    for (let n = 0; n <= 10; n++) assert.ok(!keysIn(emailFor(follower(frequency), { ...rush, now: onDay(n) })).some(([id]) => id === "followed"));
  }
});

test("a spring week that isn't for first years doesn't go to someone who says they're one, unless they follow it", () => {
  const week = L("trackr:quant", "Spring week", { deadline: "2026-12-05", firstYears: "no", firstYearsWhy: "Graduating in 2028." });
  const all = [...current, week];
  const input = { ...base, current: all, listings: new Map(all.map((e) => [e.key, e])), sections: [{ ...sections[0], entries: [spring, week] }], freshKeys: new Set(["trackr:s", "trackr:quant"]), now: TUESDAY };
  const got = (extra) => emailFor(person(extra), input).sections.flatMap((s) => s.entries.map((e) => e.key));
  assert.deepEqual(got({ year: "first" }), ["trackr:s"]);
  assert.deepEqual(got({ year: "school" }), ["trackr:s"]);
  // A second year, and someone who hasn't said: sent, marked "Not for first years" (src/email.js).
  assert.deepEqual(got({ year: "second", types: ["spring"] }), ["trackr:s", "trackr:quant"]);
  assert.deepEqual(got({}), ["trackr:s", "trackr:quant"]);
  // Not among what's left to do either.
  assert.ok(!emailFor(person({ year: "first" }), { ...input, sections: [], freshKeys: new Set() }).outstanding.some((e) => e.key === "trackr:quant"));
  // Followed, it's what they asked for.
  const opened = { ...input, sections: [{ name: "Just opened", sourceId: "opened", firstScan: false, entries: [week] }] };
  assert.deepEqual(emailFor(person({ year: "first", progress: { "trackr:quant": { status: "not_started", follow: true } } }), opened).sections.map((s) => s.sourceId), ["followed"]);
});

test("closing soon: a first year who follows a spring week that isn't for first years still gets its reminder", () => {
  const week = { ...bcg, kind: "Spring week", firstYears: "no", firstYearsWhy: "Graduating in 2028." };
  const input = { ...rush, current: [week, later], listings: new Map([week, later].map((e) => [e.key, e])) };
  for (const frequency of ["daily", "weekly", "follows"]) {
    const first = { ...follower(frequency), year: "first" };
    assert.deepEqual(said(first, input), said(follower(frequency)), frequency);
    // Not followed: it isn't sent, here or anywhere else in the email.
    const plan = emailFor({ ...first, progress: {} }, { ...input, now: onDay(7) });
    assert.ok(![...plan.closing, ...plan.outstanding, ...plan.sections.flatMap((s) => s.entries)].some((e) => e.key === week.key), frequency);
  }
});

test("only the lists someone's on: UK Finance until they say, and a listing in two lists reaches both", () => {
  const vac = L("trackr:v", "Vacation scheme", { sectors: ["law"] });
  const lab = L("targetjobs:l", "Placement", { sectors: ["engineering"] });
  const both = L("trackr:b", "Placement", { sectors: ["finance", "tech"] });
  const old = L("trackr:o", "Placement");
  const all = [vac, lab, both, old];
  const day = { ...base, now: TUESDAY, current: all, sections: [{ name: "x", sourceId: "trackr", firstScan: false, entries: all }], freshKeys: new Set(all.map((e) => e.key)), listings: new Map(all.map((e) => [e.key, e])) };
  const got = (extra) => emailFor(person({ types: ["internships", "placements"], ...extra }), day).sections.flatMap((s) => s.entries.map((e) => e.key));
  assert.deepEqual(got({}), ["trackr:b", "trackr:o"]);
  assert.deepEqual(got({ sectors: null }), ["trackr:b", "trackr:o"]);
  assert.deepEqual(got({ sectors: ["law"] }), ["trackr:v"]);
  assert.deepEqual(got({ sectors: ["tech", "engineering"] }), ["targetjobs:l", "trackr:b"]);
});
