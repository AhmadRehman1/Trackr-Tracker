import { test } from "node:test";
import assert from "node:assert/strict";
import { calendarFeed, fold, text } from "../site/src/calendar.js";
import { fakeD1 } from "./helpers/fake-d1.js";
import worker from "../site/src/worker.js";

const NOW = new Date("2026-10-13T06:00:00Z");
const L = (key, extra) => ({ key, company: "Goldman Sachs", title: "Spring Programme", url: "https://gs.example/apply", active: true, ...extra });

test("text is escaped and long lines fold at 75 octets without splitting characters", () => {
  assert.equal(text("A, B; C\\D\nE"), "A\\, B\\; C\\\\D\\nE");
  const long = `SUMMARY:${"é".repeat(60)}`;
  const folded = fold(long);
  for (const line of folded.split("\r\n")) assert.ok(new TextEncoder().encode(line).length <= 75);
  assert.equal(folded.replace(/\r\n /g, ""), long);
  assert.equal(fold("short"), "short");
});

test("the feed holds next steps with a reminder, and closing dates of tracked programmes", () => {
  const ics = calendarFeed({
    personId: 7,
    host: "ahmadstrackr.me",
    now: NOW,
    listings: [
      L("trackr:1", { deadline: "2026-10-20" }),
      L("trackr:2", { company: "UBS", deadline: "2026-11-01" }),
      L("trackr:3", { company: "Citi", deadline: "2026-10-25" }),
      L("trackr:4", { company: "BlackRock", deadline: "2026-10-30" }),
      L("trackr:5", { company: "Barclays", deadline: "2026-10-01" }),
    ],
    progress: {
      "trackr:1": { status: "online_test", nextStep: "2026-10-17" },
      "trackr:2": { status: "not_started", nextStep: null },
      "trackr:3": { status: "rejected", nextStep: "2026-10-18" },
      "trackr:5": { status: "not_started", nextStep: null },
    },
  });
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n"));
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  const events = ics.split("BEGIN:VEVENT").slice(1);
  assert.equal(events.length, 2, "test date + UBS closing; not rejected Citi, untracked BlackRock or past Barclays");
  assert.match(events[0], /SUMMARY:Test due: Goldman Sachs: Spring Programme/);
  assert.match(events[0], /DTSTART;VALUE=DATE:20261017\r\nDTEND;VALUE=DATE:20261018/);
  assert.match(events[0], /UID:step-7-trackr_3a1@ahmadstrackr\.me/);
  assert.match(events[0], /BEGIN:VALARM\r\nACTION:DISPLAY\r\n.*\r\nTRIGGER:-PT6H/);
  assert.match(events[1], /SUMMARY:Closes: UBS: Spring Programme/);
  assert.match(events[1], /URL:https:\/\/gs\.example\/apply/);
});

test("?all adds every open closing date, without reminders for untracked ones", () => {
  const ics = calendarFeed({
    personId: 1,
    host: "x.test",
    now: NOW,
    all: true,
    listings: [L("a:1", { deadline: "2026-10-30" }), L("a:2", { deadline: "2026-10-31", active: false })],
    progress: {},
  });
  const events = ics.split("BEGIN:VEVENT").slice(1);
  assert.equal(events.length, 1);
  assert.doesNotMatch(events[0], /VALARM/);
});

test("the feed URL: made on request, private, and replaced with a new tracker link", async () => {
  const env = { DB: fakeD1(), ADMIN_TOKEN: "admin" };
  const call = async (method, path, token) => {
    const res = await worker.fetch(new Request(`https://ahmadstrackr.me${path}`, { method, headers: token ? { Authorization: `Bearer ${token}` } : {} }), env);
    return res;
  };
  const admin = (path, body) =>
    worker.fetch(new Request(`https://ahmadstrackr.me${path}`, { method: "POST", headers: { Authorization: "Bearer admin", "Content-Type": "application/json" }, body: JSON.stringify(body) }), env).then((r) => r.json());
  await admin("/api/admin/listings", { listings: [{ key: "trackr:a", company: "Jane Street", title: "INSIGHT, 2027; London", deadline: "2099-01-05" }], seenAt: "2026-10-13T06:00:00Z" });
  const [me] = (await admin("/api/admin/people", { people: [{ email: "me@x.com" }] })).people;

  const { url } = await (await call("POST", "/api/me/calendar", me.token)).json();
  assert.match(url, /^https:\/\/ahmadstrackr\.me\/cal\/[A-Za-z0-9_-]{40,}\.ics$/);
  assert.ok(!url.includes(me.token), "not the tracker link's secret");
  assert.equal((await (await call("POST", "/api/me/calendar", me.token)).json()).url, url, "the same link each time");

  const path = new URL(url).pathname;
  let res = await call("GET", `${path}?all=1`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Content-Type"), "text/calendar; charset=utf-8");
  assert.match(await res.text(), /SUMMARY:Closes: Jane Street: INSIGHT\\, 2027\\; London/);
  assert.doesNotMatch(await (await call("GET", path)).text(), /VEVENT/, "untracked: only in the all feed");

  assert.equal((await call("GET", "/cal/not-a-real-calendar-token-000.ics")).status, 404);
  await call("POST", "/api/me/rotate", me.token);
  assert.equal((await call("GET", path)).status, 404, "a new tracker link stops the old feed");
});
