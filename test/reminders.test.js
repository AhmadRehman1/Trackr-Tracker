import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { eveningReminders, reminderEmail } from "../site/src/reminders.js";
import worker from "../site/src/worker.js";
import { emailFor } from "../src/personal.js";
import { fakeD1 } from "./helpers/fake-d1.js";

// The 6pm email (site/src/reminders.js): what's tomorrow, and what someone
// follows that has opened since the morning ("Tell me when it opens").

const DAY = "2026-12-30"; // a Wednesday
const EVENING = new Date(`${DAY}T18:00:00Z`);
const ORIGIN = "https://ahmadstrackr.me";

/** A site with these listings and one person, their progress ({ key: { status, follow, nextStep } }); `sent` is what goes out. */
async function site(listings, progress = {}, person = {}) {
  const db = fakeD1();
  const sent = [];
  const env = { DB: db, ADMIN_TOKEN: "admin", MAIL_DOMAIN: "ahmadstrackr.me", BREVO_API_KEY: "x" };
  const admin = async (path, body, method = "POST") => {
    const res = await worker.fetch(new Request(`${ORIGIN}${path}`, { method, headers: { Authorization: "Bearer admin", "Content-Type": "application/json" }, ...(body && { body: JSON.stringify(body) }) }), env, { waitUntil() {} });
    assert.equal(res.status, 200, `${path}: ${await res.clone().text()}`);
    return res.json();
  };
  await admin("/api/admin/listings", { listings: listings.map((l) => ({ kind: "Spring week", url: `https://example.com/${l.key}`, deadline: null, ...l })), seenAt: `${DAY}T05:50:00Z` });
  const { people } = await admin("/api/admin/people", { people: [{ email: "sam@example.com", name: "Sam", owner: true }] });
  const id = people[0].id;
  for (const [key, p] of Object.entries(progress))
    await db.prepare("INSERT INTO progress (person_id, key, status, note, next_step, follow, updated_at) VALUES (?1, ?2, ?3, '', ?4, ?5, ?6)").bind(id, key, p.status ?? "not_started", p.nextStep ?? null, p.follow ? 1 : 0, `${DAY}T06:00:00Z`).run();
  for (const [column, value] of Object.entries(person)) await db.prepare(`UPDATE people SET ${column} = ?1 WHERE id = ?2`).bind(value, id).run();
  const go = async (at = EVENING, answer = () => new Response(JSON.stringify({ messageId: "1", id: "1" }), { status: 201 })) => {
    const fetching = mock.method(globalThis, "fetch", async (url, init) => {
      const res = answer(url);
      if (res.ok) sent.push(JSON.parse(init.body));
      return res;
    });
    try {
      return await eveningReminders(env, at, ORIGIN);
    } finally {
      fetching.mock.restore();
    }
  };
  return { db, admin, go, sent, id };
}
const words = (m) => m.textContent ?? m.text;

test("what someone follows that opened today is said that evening, once, and noted", async () => {
  const s = await site(
    [
      { key: "trackr:bcg", company: "BCG", title: "London Insight Programme", deadline: "2027-01-24" },
      { key: "trackr:other", company: "Citi", title: "Spring Programme" },
    ],
    { "trackr:bcg": { follow: true }, "trackr:other": { follow: true } },
  );
  assert.deepEqual(await s.go(), { people: 0, sent: 0, failed: 0 }, "nothing has opened yet");
  assert.deepEqual(await s.admin("/api/admin/listings/opened", { keys: ["trackr:bcg", "trackr:gone"], day: DAY }), { marked: 1 });
  assert.deepEqual(await s.go(), { people: 1, sent: 1, failed: 0 });
  const [email] = s.sent;
  assert.equal(email.subject, "BCG has just opened");
  assert.match(words(email), /BCG: London Insight Programme\n {2}Closes 24 Jan\n {2}Apply: https:\/\/example\.com\/trackr:bcg/);
  assert.match(words(email), /You asked us to tell you\./);
  assert.doesNotMatch(words(email), /Citi|tomorrow/i);
  assert.match(email.htmlContent, /<a href="https:\/\/example\.com\/trackr:bcg"[^>]*>(?:<[^>]*>)*Apply now/, "the button goes straight to it");
  assert.match(email.htmlContent, /Open your tracker/);
  // The same evening again, and the next: said once.
  assert.deepEqual(await s.go(), { people: 0, sent: 0, failed: 0 });
  await s.admin("/api/admin/listings/opened", { keys: ["trackr:bcg"], day: "2026-12-31" });
  assert.equal((await s.go(new Date("2026-12-31T18:00:00Z"))).sent, 0, "a listing that goes to and fro isn't news twice");
});

test("the next morning's email doesn't say it again, and does if the evening's couldn't be sent", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-31T05:45:00Z") });
  const entry = { key: "trackr:bcg", company: "BCG", title: "London Insight Programme", kind: "Spring week", deadline: "2027-01-24", url: "https://example.com/bcg" };
  const alert = async (answer) => {
    const s = await site([entry], { "trackr:bcg": { follow: true } }, { email_frequency: "follows" });
    await s.admin("/api/admin/listings/opened", { keys: [entry.key], day: DAY });
    await s.go(EVENING, answer);
    const { people } = await s.admin("/api/admin/people", null, "GET");
    return emailFor(people[0], { sections: [{ name: "Just opened", sourceId: "opened", firstScan: false, entries: [entry] }], current: [entry], freshKeys: new Set([entry.key]), listings: [], firstSeen: { firstSeen: {} }, sourceNames: {}, remindDays: 3 });
  };
  assert.equal((await alert()).send, false, "told at 6pm");
  mock.method(console, "error", () => {});
  const morning = await alert(() => new Response("down", { status: 503 }));
  mock.restoreAll();
  assert.equal(morning.send, true);
  assert.equal(morning.sections[0].sourceId, "followed");
});

test("not for what they've applied to or said no to, nor with emails off, nor a listing that's closed since", async () => {
  const listing = { key: "trackr:bcg", company: "BCG", title: "Insight" };
  for (const [progress, person, why] of [
    [{ follow: true, status: "applied" }, {}, "applied"],
    [{ follow: true, status: "not_interested" }, {}, "said no"],
    [{ follow: false }, {}, "doesn't follow it"],
    [{ follow: true }, { emails_off: 1 }, "emails off"],
    [{ follow: true }, { source: "signup", confirmed_at: null }, "hasn't opened their link"],
  ]) {
    const s = await site([listing], { "trackr:bcg": progress }, person);
    await s.admin("/api/admin/listings/opened", { keys: ["trackr:bcg"], day: DAY });
    assert.equal((await s.go()).sent, 0, why);
  }
  const s = await site([listing], { "trackr:bcg": { follow: true } });
  await s.admin("/api/admin/listings/opened", { keys: ["trackr:bcg"], day: DAY });
  await s.db.prepare("UPDATE listings SET active = 0").run();
  assert.equal((await s.go()).sent, 0, "closed");
});

test("with something tomorrow as well, that leads, and what opened has a part of its own", async () => {
  const s = await site(
    [
      { key: "trackr:ey", company: "EY", title: "Insight Programme" },
      { key: "trackr:bcg", company: "BCG", title: "London Insight Programme", deadline: "2026-12-31" },
      { key: "trackr:ps", company: "Piper Sandler", title: "Spring Week" },
      { key: "trackr:ubs", company: "UBS", title: "Spring Week", deadline: "2026-12-31" },
    ],
    { "trackr:ey": { status: "interview", nextStep: "2026-12-31" }, "trackr:bcg": { follow: true }, "trackr:ps": { follow: true }, "trackr:ubs": { follow: true } },
  );
  await s.admin("/api/admin/listings/opened", { keys: ["trackr:bcg", "trackr:ps"], day: DAY });
  await s.go();
  const [email] = s.sent;
  assert.equal(email.subject, "Tomorrow: 2 things for your applications, and 2 programmes you follow have just opened");
  const text = words(email);
  assert.ok(text.indexOf("EY: Insight") < text.indexOf("UBS: Spring Week") && text.indexOf("UBS: Spring Week") < text.indexOf("Just opened") && text.indexOf("Just opened") < text.indexOf("BCG: London"));
  assert.match(text, /BCG: London Insight Programme\n {2}Closes tomorrow/, "opened and closing: still said as opened, with its date");
  assert.match(text, /Piper Sandler: Spring Week\n {2}Open now/);
  const html = email.htmlContent ?? email.html;
  assert.equal(html.match(/>Just opened/g).length, 1);
  assert.doesNotMatch(html, /undefined|NaN|null/);
});

test("a test, an interview or a closing date tomorrow reads as it always has", () => {
  const items = [{ company: "EY", title: "Insight", url: "https://example.com/ey", what: "online_test", drills: null }];
  const one = reminderEmail({ name: "Sam", items, origin: ORIGIN, token: "t" });
  assert.equal(one.subject, "Tomorrow: your EY test");
  assert.match(one.text, /^Hi Sam,\n\nHere’s what’s on tomorrow, with practice for the test\.\n\nEY: Insight\n {2}Online test due tomorrow\n/);
  assert.match(one.html, /From the dates on your tracker\./);
  assert.equal(reminderEmail({ name: null, items: [{ ...items[0], what: "closes" }], origin: ORIGIN, token: "t" }).subject, "Tomorrow: EY closes");
  assert.equal(reminderEmail({ name: null, items: [items[0], { ...items[0], what: "interview" }], origin: ORIGIN, token: "t" }).subject, "Tomorrow: 2 things for your applications");
  // Two programmes at one firm are one firm's news.
  const both = ["A", "B"].map((title) => ({ company: "BCG", title, url: null, what: "opened", closes: null }));
  assert.equal(reminderEmail({ name: null, items: both, origin: ORIGIN, token: "t" }).subject, "BCG has just opened");
});

test("the website only takes a list of keys and a day", async () => {
  const s = await site([{ key: "trackr:bcg", company: "BCG", title: "Insight" }]);
  for (const bad of [{ keys: "trackr:bcg", day: DAY }, { keys: [1], day: DAY }, { keys: ["trackr:bcg"] }, { keys: ["trackr:bcg"], day: "today" }]) {
    await assert.rejects(s.admin("/api/admin/listings/opened", bad), /400/);
  }
});
