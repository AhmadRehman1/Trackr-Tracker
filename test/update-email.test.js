import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { UPDATES } from "../site/app/src/lib/whats-new.js";
import { HTML_BUDGET } from "../src/email.js";
import worker from "../site/src/worker.js";
import { fakeD1 } from "./helpers/fake-d1.js";
import { FINISH_ID, renderFinish, renderUpdate, sendUpdate, whyNotFinish, whyNotFollower, whyNotSent } from "../src/update-email.js";

const SITE = { url: "https://ahmadstrackr.me" };
const person = (id, extra = {}) => ({ id, email: `p${id}@example.com`, token: `t${id}`, active: true, source: "signup", confirmed: true, emailsOn: true, frequency: "daily", unsubscribeKey: `u${id}`, ...extra });
const PEOPLE = [
  person(1, { owner: true, source: "admin" }),
  person(2, { name: "Priya" }),
  person(3, { frequency: "weekly" }),
  person(4, { emailsOn: false }),
  person(5, { confirmed: false }),
  person(6, { frequency: "follows" }),
  person(7, { active: false }),
];

/** Sends to PEOPLE, with the site's record of who's had it in `had`. */
async function run(options = {}, had = new Set()) {
  const sent = [];
  const lines = [];
  const result = await sendUpdate({
    people: PEOPLE,
    site: SITE,
    claim: async (p) => !had.has(p.id) && !!had.add(p.id),
    release: async (p) => void had.delete(p.id),
    send: async (email, to, avoid) => void sent.push({ ...email, to, avoid }),
    log: (line) => lines.push(line),
    ...options,
  });
  return { sent, lines, result, had };
}

test("everyone with regular emails on gets it, once, however often it's run", async () => {
  const first = await run();
  assert.deepEqual(first.sent.map((e) => e.to), ["p1@example.com", "p2@example.com", "p3@example.com"]);
  assert.deepEqual(first.result, { sent: 3, already: 0, failed: 0 });
  const again = await run({}, first.had);
  assert.deepEqual(again.sent, []);
  assert.equal(again.result.already, 3);
});

test("not to anyone who turned emails off, hasn't opened their link, was removed, or only wants what they follow", () => {
  assert.deepEqual(PEOPLE.map((p) => whyNotSent(p)), [null, null, null, "turned emails off", "haven't opened the link we emailed them", "only want what they follow", "removed"]);
});

test("someone who marked an email as spam isn't sent it, by any provider", async () => {
  const { sent, lines } = await run({ saidStop: new Set(["p2@example.com"]), avoid: new Set(["p2@example.com"]) });
  assert.deepEqual(sent.map((e) => e.to), ["p1@example.com", "p3@example.com"]);
  assert.match(lines.join("\n"), /Not sent to 1: marked an email as spam/);
});

test("those who only follow programmes can be sent it by name, and nobody else is", async () => {
  const { sent } = await run({ whyNot: (p) => whyNotFollower(p, new Set()) });
  assert.deepEqual(sent.map((e) => e.to), ["p6@example.com"]);
  const follower = PEOPLE.find((p) => p.frequency === "follows");
  assert.equal(whyNotFollower({ ...follower, emailsOn: false }, new Set()), "turned emails off");
  assert.match(whyNotFollower(follower, new Set([follower.email])), /spam/);
  assert.match(whyNotFollower({ ...follower, confirmed: false }, new Set()), /haven't opened/);
});

test("the reminder goes only to people who signed up and never opened their link, once ever", async () => {
  const now = Date.parse("2026-12-24T16:00:00Z");
  const waiting = person(8, { confirmed: false, name: "Priya", welcomedAt: "2026-12-12T10:00:00Z" });
  const why = (extra, lists = {}) => whyNotFinish({ ...waiting, ...extra }, { now, ...lists });
  assert.equal(why({}), null);
  assert.equal(why({ confirmed: true }), "have opened their link");
  assert.equal(why({ source: "admin" }), "have opened their link");
  assert.equal(why({ emailsOn: false }), "turned emails off");
  assert.equal(why({ active: false }), "removed");
  assert.equal(why({ welcomedAt: "2026-12-24T09:00:00Z" }), "signed up in the last day");
  assert.match(why({}, { saidStop: new Set(["p8@example.com"]) }), /spam/);
  assert.match(why({}, { missed: new Set(["p8@example.com"]) }), /turned an email away/);
  assert.match(FINISH_ID, /^\d{4}-\d{2}-[a-z0-9-]{1,40}$/, "an id the site accepts");
  const options = { people: [...PEOPLE.filter((p) => p.confirmed), waiting], whyNot: (p) => whyNotFinish(p, { now }), render: (p) => renderFinish(p, SITE) };
  const first = await run(options);
  assert.deepEqual(first.sent.map((e) => e.to), ["p8@example.com"]);
  assert.deepEqual((await run(options, first.had)).sent, []);
});

test("the reminder has their link, when they signed up and what to do if they didn't, and loads nothing", () => {
  const { subject, html, text, headers } = renderFinish(person(8, { name: "Priya", welcomedAt: "2026-12-12T23:30:00Z" }), SITE);
  assert.equal(subject, "Your tracker is ready: here’s your link");
  for (const part of [html, text]) {
    assert.match(part, /https:\/\/ahmadstrackr\.me\/#t=t8/);
    assert.match(part, /You signed up on 12 December but/);
    assert.match(part, /Ignore this email\. It’s the only reminder we’ll send\./);
    assert.doesNotMatch(part, /undefined|null|Invalid/);
  }
  assert.doesNotMatch(html, /<img|url\(/, "opening it tells no server anything");
  assert.match(headers["List-Unsubscribe"], /api\/unsubscribe\/u8/);
  assert.match(renderFinish(person(9), SITE).text, /^Hi,\n\nYou signed up but/);
});

test("one that can't be sent is tried again next time, and the rest still go", async () => {
  const sent = [];
  const failing = await run({ send: async (email, to) => { if (to.startsWith("p2")) throw new Error("full"); sent.push(to); } });
  assert.deepEqual(sent, ["p1@example.com", "p3@example.com"]);
  assert.equal(failing.result.failed, 1);
  const next = await run({}, failing.had);
  assert.deepEqual(next.sent.map((e) => e.to), ["p2@example.com"]);
});

test("if the site can't say who's had it, it stops rather than risk a second copy", async () => {
  const sent = [];
  await assert.rejects(run({ claim: async () => { throw new Error("down"); }, send: async (_, to) => sent.push(to) }), /down/);
  assert.deepEqual(sent, []);
});

test("a test goes to the owner alone, marked as one, and doesn't count as having had it", async () => {
  const { sent, had } = await run({ onlyOwner: true });
  assert.deepEqual(sent.map((e) => e.to), ["p1@example.com"]);
  assert.match(sent[0].subject, /^\[Test\] /);
  assert.equal(had.size, 0);
});

test("someone Brevo isn't reaching is sent it another way, and the log never has a whole address", async () => {
  const { sent, lines } = await run({ avoid: new Set(["p2@example.com"]) });
  assert.deepEqual(sent.map((e) => e.avoid), [[], ["brevo"], []]);
  assert.doesNotMatch(lines.join("\n"), /p\d@example/);
});

test("the email says what's new, whose tracker it opens, why they got it and how to stop, in both versions", () => {
  const { subject, html, text, headers } = renderUpdate(PEOPLE[1], SITE);
  assert.equal(subject, UPDATES[0].subject);
  assert.ok(subject.length <= 70, `${subject.length} characters`);
  for (const item of UPDATES[0].items) {
    assert.ok(html.includes(item.title), item.title);
    assert.ok(text.includes(item.text), item.title);
  }
  for (const part of [html.replaceAll("&amp;", "&"), text]) {
    assert.match(part, /Hi Priya\. /);
    assert.match(part, /https:\/\/ahmadstrackr\.me\/#t=t2&stop=1/);
    assert.match(part, /https:\/\/ahmadstrackr\.me\/whats-new/);
    assert.match(part, /one-off email/);
    assert.match(part, /You’re getting this because/);
    assert.doesNotMatch(part, /undefined|null/);
  }
  assert.match(headers["List-Unsubscribe"], /api\/unsubscribe\/u2/);
  assert.ok(Buffer.byteLength(html) < HTML_BUDGET);
  // No name given: no "Hi undefined".
  assert.doesNotMatch(renderUpdate(PEOPLE[2], SITE).text, /^Hi/);
});

test("the greeting opens and ends the email up to its last day in London, and is never sent late or put on the page", () => {
  const greeting = { until: "2026-12-26", top: "Merry Christmas from us", end: "Merry Christmas, and good luck." };
  const at = (when) => renderUpdate(PEOPLE[1], SITE, { ...UPDATES[0], greeting }, new Date(when));
  for (const part of [at("2026-12-24T11:00:00Z").html, at("2026-12-26T23:59:00Z").text]) {
    assert.ok(part.includes(greeting.top) && part.includes(greeting.end));
    assert.ok(part.indexOf(greeting.top) < part.indexOf(UPDATES[0].lede) || part.indexOf(greeting.top) < part.indexOf("<h1"), "first");
  }
  for (const part of Object.values(at("2026-12-27T00:00:00Z")).filter((p) => typeof p === "string")) assert.doesNotMatch(part, /Christmas/);
  assert.match(at("2026-12-27T00:00:00Z").html, /What’s new/);
  assert.doesNotMatch(readFileSync(new URL("../site/public/whats-new.html", import.meta.url), "utf8"), /Christmas/);
});

test("each picture is a file the site has, that Outlook can show, with words for when it's off", () => {
  const { html } = renderUpdate(PEOPLE[1], SITE);
  for (const { title, picture } of UPDATES.flatMap((u) => u.items).filter((i) => i.picture)) {
    assert.match(picture.src, /^\/[\w/-]+\.(jpg|png)$/, title);
    // A firm's own picture is drawn by the Worker (site/src/card.js).
    if (!picture.src.startsWith("/card/")) assert.ok(statSync(new URL(`../site/public${picture.src}`, import.meta.url)).size < 150_000, title);
    assert.ok(picture.alt.length > 20 && picture.width >= 800 && picture.height, title);
    assert.ok(html.includes(`src="https://ahmadstrackr.me${picture.src}"`), title);
  }
});

test("each update has an id of its own that the site accepts, newest first", () => {
  assert.equal(new Set(UPDATES.map((u) => u.id)).size, UPDATES.length);
  for (const u of UPDATES) assert.match(u.id, /^\d{4}-\d{2}-[a-z0-9-]{1,40}$/);
  assert.deepEqual(UPDATES.map((u) => u.date), UPDATES.map((u) => u.date).sort().reverse());
});

test("the site records who's had it: once each, given back if it couldn't be sent, and gone with their tracker", async () => {
  const env = { DB: fakeD1(), ADMIN_TOKEN: "admin" };
  const call = async (method, path, body, token = "admin") => {
    const res = await worker.fetch(new Request(`https://x.test${path}`, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: body && JSON.stringify(body) }), env, { waitUntil() {} });
    return { status: res.status, body: await res.json() };
  };
  const { people } = (await call("POST", "/api/admin/people", { people: [{ email: "o@x.test", owner: true }, { email: "sam@x.test" }] })).body;
  const sam = people.find((p) => p.email === "sam@x.test");
  const ask = (action, update = UPDATES[0].id, person = sam.id) => call("POST", "/api/admin/update-email", { update, person, action });
  assert.deepEqual((await ask("claim")).body, { claimed: true });
  assert.deepEqual((await ask("claim")).body, { claimed: false });
  assert.deepEqual((await ask("claim", "2027-01-next")).body, { claimed: true }, "a later update is another email");
  assert.deepEqual((await ask("release")).body, { released: true });
  assert.deepEqual((await ask("claim")).body, { claimed: true });
  for (const bad of [["claim", "whatever"], ["claim", UPDATES[0].id, "1"], ["send"]]) assert.equal((await ask(...bad)).status, 400, String(bad));
  assert.equal((await call("POST", "/api/admin/update-email", { update: UPDATES[0].id, person: sam.id, action: "claim" }, sam.token)).status, 401, "only the watcher can");
  await env.DB.prepare("UPDATE people SET source = 'signup' WHERE email = 'sam@x.test'").run();
  assert.equal((await call("DELETE", "/api/me", undefined, sam.token)).status, 200);
  assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM update_emails").first()).n, 0);
});

test("the script sends nothing unless it's told who to, and never twice", async (t) => {
  const had = new Set();
  const mailed = [];
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const body = raw ? JSON.parse(raw) : {};
      let answer = { events: [], contacts: [] };
      if (req.url === "/api/admin/people") answer = { people: PEOPLE };
      else if (req.url === "/api/admin/update-email") answer = body.action === "claim" ? { claimed: !had.has(body.person) && !!had.add(body.person) } : {};
      else if (req.method === "POST") (mailed.push(body.to[0].email), (answer = { messageId: "x" }));
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(answer));
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => new Promise((r) => server.close(r)));
  const url = `http://127.0.0.1:${server.address().port}`;
  const env = { PATH: process.env.PATH, TRACKER_URL: url, TRACKER_ADMIN_TOKEN: "x", TRACKER_DOMAIN: "ahmadstrackr.me", BREVO_API_KEY: "x", BREVO_API_URL: url };
  const script = (...args) => new Promise((done) => execFile(process.execPath, ["scripts/send-update.mjs", ...args], { cwd: new URL("..", import.meta.url), env }, (err, out, errors) => done({ code: err?.code ?? 0, out: out + errors })));

  const count = await script();
  assert.equal(count.code, 0, count.out);
  assert.match(count.out, /Would go to 3 of 7.*Nothing sent/);
  assert.deepEqual(mailed, []);
  assert.equal((await script("--test")).code, 0);
  assert.deepEqual(mailed.splice(0), ["p1@example.com"]);
  const all = await script("--everyone");
  assert.equal(all.code, 0, all.out);
  assert.deepEqual(mailed.splice(0), ["p1@example.com", "p2@example.com", "p3@example.com"]);
  assert.match(all.out, /Sent to 3\./);
  assert.match((await script("--everyone")).out, /Sent to 0\. 3 had it already/);
  assert.deepEqual(mailed, []);
  assert.equal((await script("--follows")).code, 0);
  assert.deepEqual(mailed.splice(0), ["p6@example.com"]);
  // The other email, to the one who hasn't opened their link.
  had.clear();
  assert.match((await script("--finish")).out, /reminder to finish.*\nWould go to 1 of 7.*Nothing sent/);
  assert.deepEqual(mailed, []);
  assert.equal((await script("--finish", "--test")).code, 0);
  assert.deepEqual(mailed.splice(0), ["p1@example.com"]);
  assert.match((await script("--finish", "--everyone")).out, /Sent to 1\./);
  assert.match((await script("--finish", "--everyone")).out, /Sent to 0\. 1 had it already/);
  assert.deepEqual(mailed.splice(0), ["p5@example.com"]);
  assert.notEqual((await script("--finish", "--follows")).code, 0);
  assert.notEqual((await script("--test", "--everyone")).code, 0);
});
