import { test } from "node:test";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { fakeD1 } from "./helpers/fake-d1.js";
import { fakeProviders, QUOTA } from "./helpers/fake-mail.js";
import { fakeSmtp } from "./helpers/fake-smtp.js";
import worker, { alertIfNotStarted, listingRow, listingText, referralCode } from "../site/src/worker.js";
import { firmPath, namesAFirm, slugOf } from "../site/app/src/lib/firms.js";
import { FIRMS } from "../src/firm-tests.js";

function site() {
  const env = { DB: fakeD1(), ADMIN_TOKEN: "admin-secret" };
  const call = async (method, path, { token, body } = {}) => {
    const res = await worker.fetch(
      new Request(`https://tracker.test${path}`, {
        method,
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      env,
    );
    return { status: res.status, data: await res.json() };
  };
  const admin = (method, path, body) => call(method, path, { token: "admin-secret", body });
  return { call, admin, env };
}

const LISTINGS = [
  { key: "trackr:a", company: "Blackstone", title: "Spring Insight", kind: "Spring week", deadline: "2026-10-20" },
  { key: "higherin:b", company: "Dare", title: "Insight Day", kind: "Insight day", notOnTrackr: true },
];

async function setUp() {
  const s = site();
  await s.admin("POST", "/api/admin/listings", { listings: LISTINGS, seenAt: "2026-10-13T06:00:00Z" });
  const { data } = await s.admin("POST", "/api/admin/people", {
    people: [{ email: "Me@Example.com", owner: true }, { email: "sam@example.com", name: "Sam" }],
  });
  const [me, sam] = data.people;
  return { ...s, me, sam };
}

test("admin endpoints need the admin token", async () => {
  const s = site();
  assert.equal((await s.call("GET", "/api/admin/people")).status, 401);
  assert.equal((await s.call("GET", "/api/admin/people", { token: "wrong" })).status, 401);
  assert.equal((await s.admin("GET", "/api/admin/people")).status, 200);
  // No admin token configured: admin is off entirely.
  const res = await worker.fetch(new Request("https://t.test/api/admin/people"), { DB: fakeD1() });
  assert.equal(res.status, 401);
});

test("people get their own link, and syncing again keeps it", async () => {
  const { admin, me, sam } = await setUp();
  assert.equal(me.email, "me@example.com");
  assert.equal(me.owner, true);
  assert.equal(sam.name, "Sam");
  assert.match(me.token, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(me.token, sam.token);

  const again = await admin("POST", "/api/admin/people", { people: [{ email: "me@example.com", owner: true }] });
  const [me2, sam2] = again.data.people;
  assert.equal(me2.token, me.token, "same link as before");
  assert.equal(sam2.active, false, "removed from the list: switched off");
  assert.equal(sam2.name, "Sam");
});

test("a personal link only opens that person's tracker", async () => {
  const { call, me, sam } = await setUp();
  assert.equal((await call("GET", "/api/me")).status, 401);
  assert.equal((await call("GET", "/api/me", { token: "made-up" })).status, 401);

  const saved = await call("PUT", "/api/progress/trackr%3Aa", { token: me.token, body: { status: "applied", note: "CV v3" } });
  assert.equal(saved.status, 200);
  assert.equal(saved.data.status, "applied");

  const mine = await call("GET", "/api/me", { token: me.token });
  assert.deepEqual(mine.data.listings.map((l) => l.key).sort(), ["higherin:b", "trackr:a"]);
  assert.equal(mine.data.progress["trackr:a"].note, "CV v3");
  const theirs = await call("GET", "/api/me", { token: sam.token });
  assert.equal(theirs.data.me.name, "Sam");
  assert.deepEqual(theirs.data.progress, {});
});

test("saving progress checks the status, note and listing", async () => {
  const { call, me } = await setUp();
  const put = (key, body) => call("PUT", `/api/progress/${encodeURIComponent(key)}`, { token: me.token, body });
  assert.equal((await put("trackr:a", { status: "hacked" })).status, 400);
  assert.equal((await put("trackr:a", { note: "x".repeat(2001) })).status, 400);
  assert.equal((await put("trackr:a", {})).status, 400);
  assert.equal((await put("trackr:zzz", { status: "applied" })).status, 404);

  // A note alone leaves the status as it was, and vice versa.
  await put("trackr:a", { status: "interview" });
  await put("trackr:a", { note: "Superday Friday" });
  const { data } = await put("trackr:a", { status: "offer" });
  assert.deepEqual([data.status, data.note], ["offer", "Superday Friday"]);
});

test("closed listings are hidden unless you're tracking them, and progress survives", async () => {
  const { call, admin, me, sam } = await setUp();
  await call("PUT", "/api/progress/trackr%3Aa", { token: me.token, body: { status: "online_test" } });

  // Next day, both listings have closed.
  await admin("POST", "/api/admin/listings", { listings: [], seenAt: "2026-10-14T06:00:00Z" });
  const { data } = await admin("POST", "/api/admin/listings/retire", { seenAt: "2026-10-14T06:00:00Z" });
  assert.equal(data.retired, 2);

  const mine = await call("GET", "/api/me", { token: me.token });
  assert.deepEqual(mine.data.listings.map((l) => [l.key, l.active]), [["trackr:a", false]]);
  assert.equal(mine.data.progress["trackr:a"].status, "online_test");
  assert.equal((await call("GET", "/api/me", { token: sam.token })).data.listings.length, 0);

  // It reopens: back as active, first seen date unchanged.
  await admin("POST", "/api/admin/listings", { listings: [LISTINGS[0]], seenAt: "2026-10-15T06:00:00Z" });
  const reopened = (await call("GET", "/api/me", { token: sam.token })).data.listings;
  assert.deepEqual(reopened.map((l) => [l.key, l.active, l.firstSeen]), [["trackr:a", true, "2026-10-13T06:00:00Z"]]);
  assert.equal((await call("GET", "/api/me", { token: sam.token })).data.firstUpload, "2026-10-13T06:00:00Z");
});

test("importing ticks never overwrites progress", async () => {
  const { call, admin, me } = await setUp();
  await call("PUT", "/api/progress/trackr%3Aa", { token: me.token, body: { status: "interview" } });
  const { data } = await admin("POST", `/api/admin/people/${me.id}/import`, {
    statuses: { "trackr:a": "applied", "higherin:b": "applied", "gone:c": "applied" },
  });
  assert.equal(data.imported, 1);
  const people = (await admin("GET", "/api/admin/people")).data.people;
  assert.deepEqual(people[0].progress, {
    "trackr:a": { status: "interview", note: "", nextStep: null },
    "higherin:b": { status: "applied", note: "", nextStep: null },
  });
});

test("a new link replaces the old one", async () => {
  const { call, admin, sam } = await setUp();
  const { data } = await admin("POST", `/api/admin/people/${sam.id}/rotate`);
  assert.notEqual(data.token, sam.token);
  assert.equal((await call("GET", "/api/me", { token: sam.token })).status, 401);
  assert.equal((await call("GET", "/api/me", { token: data.token })).status, 200);
  assert.equal((await admin("POST", "/api/admin/people/999/rotate")).status, 404);
});

test("a next-step date can be set, kept, and cleared", async () => {
  const { call, admin, me } = await setUp();
  const put = (body) => call("PUT", "/api/progress/trackr%3Aa", { token: me.token, body });
  assert.equal((await put({ nextStep: "17/10/2026" })).status, 400);
  assert.equal((await put({ nextStep: "2026-02-30" })).status, 400, "not a real date");

  let res = await put({ status: "online_test", nextStep: "2026-10-17" });
  assert.deepEqual([res.data.status, res.data.nextStep], ["online_test", "2026-10-17"]);
  res = await put({ note: "SHL numerical" });
  assert.equal(res.data.nextStep, "2026-10-17", "left alone when not sent");
  assert.equal((await admin("GET", "/api/admin/people")).data.people[0].progress["trackr:a"].nextStep, "2026-10-17");
  res = await put({ nextStep: "" });
  assert.equal(res.data.nextStep, null);
});

test("oversized uploads are refused", async () => {
  const { admin } = await setUp();
  const huge = [{ key: "x:1", company: "A", title: "B", details: "x".repeat(1_100_000) }];
  assert.equal((await admin("POST", "/api/admin/listings", { listings: huge, seenAt: "2026-10-14T06:00:00Z" })).status, 413);
});

test("retiring only touches websites that loaded this run", async () => {
  const { call, admin, me } = await setUp();
  // Next day: The Trackr is down, so only Higherin's listings are uploaded.
  await admin("POST", "/api/admin/listings", { listings: [LISTINGS[1]], seenAt: "2026-10-14T06:00:00Z" });
  const { data } = await admin("POST", "/api/admin/listings/retire", { seenAt: "2026-10-14T06:00:00Z", sources: ["higherin"] });
  assert.equal(data.retired, 0);
  const keys = (await call("GET", "/api/me", { token: me.token })).data.listings.map((l) => [l.key, l.active]).sort();
  assert.deepEqual(keys, [["higherin:b", true], ["trackr:a", true]]);

  // Both load the day after, and one Trackr listing has really closed.
  await admin("POST", "/api/admin/listings", { listings: [LISTINGS[1]], seenAt: "2026-10-15T06:00:00Z" });
  const next = await admin("POST", "/api/admin/listings/retire", { seenAt: "2026-10-15T06:00:00Z", sources: ["higherin", "trackr"] });
  assert.equal(next.data.retired, 1);
  assert.equal((await admin("POST", "/api/admin/listings/retire", { seenAt: "x", sources: "trackr" })).status, 400);
});

test("retiring closes listings the run found closed by key, even from a website that didn't load in full", async () => {
  const { call, admin, me } = await setUp();
  await admin("POST", "/api/admin/listings", { listings: [LISTINGS[1]], seenAt: "2026-10-14T06:00:00Z" });
  // Only Higherin loaded in full; The Trackr's listing had a dead link.
  const { data } = await admin("POST", "/api/admin/listings/retire", { seenAt: "2026-10-14T06:00:00Z", sources: ["higherin"], keys: ["trackr:a"] });
  assert.equal(data.retired, 1);
  const keys = (await call("GET", "/api/me", { token: me.token })).data.listings.map((l) => [l.key, l.active]).sort();
  assert.deepEqual(keys, [["higherin:b", true]]);
  assert.equal((await admin("POST", "/api/admin/listings/retire", { seenAt: "x", keys: "trackr:a" })).status, 400);
});

test("retiring: a source read except for some boards closes what's missing, but not on those boards", async () => {
  const { call, admin, me } = await setUp();
  const board = (key) => ({ ...LISTINGS[1], key: `firm-boards:${key}`, deadline: null, eventDate: null });
  await admin("POST", "/api/admin/listings", { listings: [board("greenhouse-imc-1"), board("ashby-x_y-1"), board("ashby-xzy-1"), board("lever-a-1")], seenAt: "2026-10-13T06:00:00Z" });
  await admin("POST", "/api/admin/listings", { listings: [...LISTINGS, board("lever-a-1")], seenAt: "2026-10-14T06:00:00Z" });
  // IMC's board and x_y's didn't answer; the rest of the firms' boards did.
  const partly = { "firm-boards": ["firm-boards:greenhouse-imc-", "firm-boards:ashby-x_y-"] };
  const { data } = await admin("POST", "/api/admin/listings/retire", { seenAt: "2026-10-14T06:00:00Z", sources: ["higherin"], partly });
  assert.equal(data.retired, 1);
  const open = (await call("GET", "/api/me", { token: me.token })).data.listings.filter((l) => l.active && l.key.startsWith("firm-boards:")).map((l) => l.key).sort();
  assert.deepEqual(open, ["firm-boards:ashby-x_y-1", "firm-boards:greenhouse-imc-1", "firm-boards:lever-a-1"]);
  for (const bad of [["firm-boards"], { "firm-boards": "x" }, { "firm-boards": [""] }]) {
    assert.equal((await admin("POST", "/api/admin/listings/retire", { seenAt: "x", partly: bad })).status, 400, JSON.stringify(bad));
  }
});

test("retiring closes anything past its date, even from a website that didn't load", async () => {
  const { call, admin, me } = await setUp();
  // The Trackr is down on the 21st, the day after Blackstone's closing date.
  const { data } = await admin("POST", "/api/admin/listings/retire", { seenAt: "2026-10-21T06:00:00Z", sources: ["higherin"] });
  assert.equal(data.retired, 2, "Blackstone (closed) and Dare (not seen today) both retire");
  const keys = (await call("GET", "/api/me", { token: me.token })).data.listings.map((l) => [l.key, l.active]).sort();
  assert.deepEqual(keys, []);
});

// A stand-in for Resend's API that records what it was asked to send.
async function fakeResend(status = 200, { lastEvent = "delivered", readStatus = 200 } = {}) {
  const sent = [];
  const { createServer } = await import("node:http");
  const server = createServer((req, res) => {
    if (req.method === "GET") {
      // GET /emails/<id>: what became of it.
      res.writeHead(readStatus, { "Content-Type": "application/json" });
      res.end(JSON.stringify(readStatus === 200 ? { object: "email", id: req.url.split("/").pop(), last_event: lastEvent } : { message: "restricted" }));
      return;
    }
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      sent.push({ auth: req.headers.authorization, ua: req.headers["user-agent"], ...JSON.parse(raw) });
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(status === 200 ? { id: "email_1" } : { message: "nope" }));
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { url: `http://127.0.0.1:${server.address().port}`, sent, close: () => new Promise((r) => server.close(r)) };
}

function signupSite(resend, extra = {}) {
  const env = { DB: fakeD1(), ADMIN_TOKEN: "admin-secret", RESEND_API_KEY: "re_test", MAIL_DOMAIN: "ahmadstrackr.me", RESEND_API_URL: resend.url, ...extra };
  const call = async (method, path, { token, body, ip = "1.1.1.1" } = {}) => {
    const res = await worker.fetch(
      new Request(`https://ahmadstrackr.me${path}`, {
        method,
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json", "CF-Connecting-IP": ip },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      env,
    );
    return { status: res.status, data: await res.json() };
  };
  return { env, call, admin: (m, p, b) => call(m, p, { token: "admin-secret", body: b }) };
}

test("the demo shows open listings without anyone's progress, and needs no link", async () => {
  const { call, admin, me } = await setUp();
  await call("PUT", "/api/progress/trackr%3Aa", { token: me.token, body: { status: "applied", note: "secret" } });
  const { status, data } = await call("GET", "/api/demo");
  assert.equal(status, 200);
  assert.deepEqual(data.listings.map((l) => l.key).sort(), ["higherin:b", "trackr:a"]);
  assert.equal(data.progress, undefined);
  assert.ok(!JSON.stringify(data).includes("secret"));
  assert.ok(!JSON.stringify(data).includes("@"), "no email addresses");
  await admin("GET", "/api/admin/people");
});

test("emailing a link: new people get a tracker, existing ones get their own link back", async () => {
  const resend = await fakeResend();
  try {
    const s = signupSite(resend);
    await s.admin("POST", "/api/admin/people", { people: [{ email: "me@x.com", owner: true }] });
    const me = (await s.admin("GET", "/api/admin/people")).data.people[0];

    const r1 = await s.call("POST", "/api/login", { body: { email: " New@Uni.ac.uk " } });
    assert.equal(r1.status, 200);
    assert.match(r1.data.message, /Check your inbox/);
    assert.equal(resend.sent.length, 1);
    const mail = resend.sent[0];
    assert.equal(mail.auth, "Bearer re_test");
    assert.ok(mail.ua);
    assert.equal(mail.from, "Ahmad's Trackr <noreply@ahmadstrackr.me>");
    assert.deepEqual(mail.to, ["new@uni.ac.uk"]);
    const people = (await s.admin("GET", "/api/admin/people")).data.people;
    const fresh = people.find((p) => p.email === "new@uni.ac.uk");
    assert.equal(fresh.source, "signup");
    assert.ok(fresh.welcomedAt, "already welcomed: the daily run won't send a second welcome");
    assert.ok(mail.text.includes(`https://ahmadstrackr.me/#t=${fresh.token}`));
    assert.ok(mail.html.includes(`https://ahmadstrackr.me/#t=${fresh.token}`));

    // The owner "logs in" from another device: same link, no new tracker.
    await s.call("POST", "/api/login", { body: { email: "me@x.com" }, ip: "2.2.2.2" });
    assert.ok(resend.sent[1].text.includes(`#t=${me.token}`));
    assert.equal((await s.admin("GET", "/api/admin/people")).data.people.length, 2);

    // The daily sync doesn't switch off people who signed up themselves.
    await s.admin("POST", "/api/admin/people", { people: [{ email: "me@x.com", owner: true }] });
    assert.equal((await s.admin("GET", "/api/admin/people")).data.people.find((p) => p.source === "signup").active, true);
  } finally {
    await resend.close();
  }
});

test("a browser that autofills a \"website\" field still gets the email; the real bot trap is recorded, not silent", async () => {
  const resend = await fakeResend();
  try {
    const s = signupSite(resend);
    // Safari fills fields named "website" from your contact card: that's a person, not a bot.
    const { status, data } = await s.call("POST", "/api/login", { body: { email: "ahmad@icloud.com", website: "https://ahmadstrackr.me" } });
    assert.equal(status, 200, JSON.stringify(data));
    assert.equal(resend.sent.length, 1, "sent");
    // The trap field (named so nothing autofills it) still catches bots, and the owner can see it happened.
    await s.call("POST", "/api/login", { body: { email: "bot@spam.test", trap: "http://spam.test" }, ip: "9.9.9.9" });
    assert.equal(resend.sent.length, 1, "not sent to the bot");
    const [caught] = (await s.admin("GET", "/api/admin/link-requests")).data.requests;
    assert.deepEqual([caught.email, caught.outcome], ["bot@spam.test", "not sent"]);
    assert.match(caught.detail, /^Treated as a bot/);
  } finally {
    await resend.close();
  }
});

test("emailing a link is limited, and bots get nothing", async () => {
  const resend = await fakeResend();
  try {
    const s = signupSite(resend, { LOGIN_DAILY_LIMIT: "3" });
    assert.equal((await s.call("POST", "/api/login", { body: { email: "nope" } })).status, 400);
    // Honeypot filled in: looks fine, sends nothing.
    assert.equal((await s.call("POST", "/api/login", { body: { email: "bot@x.com", trap: "spam" } })).status, 200);
    assert.equal(resend.sent.length, 0);

    // Asking twice within 2 minutes sends one email, and says where to look.
    await s.call("POST", "/api/login", { body: { email: "a@x.com" }, ip: "3.3.3.3" });
    const again = await s.call("POST", "/api/login", { body: { email: "a@x.com" }, ip: "3.3.3.3" });
    assert.equal(resend.sent.length, 1);
    assert.match(again.data.message, /a moment ago.*Junk/);

    // One network can only ask 100 times an hour.
    for (let i = 0; i < 98; i++) await s.call("POST", "/api/login", { body: { email: `x${i}@x.com` }, ip: "3.3.3.3" });
    assert.equal((await s.call("POST", "/api/login", { body: { email: "y@x.com" }, ip: "3.3.3.3" })).status, 429);

    // Daily cap (3 here): the 4th email of the day isn't sent.
    const capped = await s.call("POST", "/api/login", { body: { email: "z@x.com" }, ip: "4.4.4.4" });
    assert.equal(capped.status, 503);
    assert.match(capped.data.error, /daily email limit/);
    assert.equal(resend.sent.length, 3);
  } finally {
    await resend.close();
  }
});

test("a group chat's worth of students on one campus network can all sign up within the hour", async () => {
  const resend = await fakeResend();
  try {
    const s = signupSite(resend);
    // Eduroam (and mobile networks) put many people behind one address.
    const campus = "144.173.1.1";
    for (let i = 0; i < 60; i++) {
      const { status, data } = await s.call("POST", "/api/login", { body: { email: `student${i}@exeter.ac.uk` }, ip: campus });
      assert.equal(status, 200, `student ${i}: ${JSON.stringify(data)}`);
    }
    assert.equal(resend.sent.length, 60);
  } finally {
    await resend.close();
  }
});

test("emailing a link says so clearly when it isn't set up or Resend fails", async () => {
  const resend = await fakeResend(500);
  try {
    const off = signupSite(resend, { RESEND_API_KEY: "" });
    assert.match((await off.call("POST", "/api/login", { body: { email: "a@x.com" } })).data.error, /isn't switched on/);
    const s = signupSite(resend);
    const r = await s.call("POST", "/api/login", { body: { email: "a@x.com" } });
    assert.equal(r.status, 503);
    assert.match(r.data.error, /couldn't send your link right now/);
    // A failed send doesn't count towards the 10-minute limit: trying again sends.
    await s.call("POST", "/api/login", { body: { email: "a@x.com" } });
    assert.equal(resend.sent.length, 2);
  } finally {
    await resend.close();
  }
});

test("the one-click unsubscribe key stops the emails, and only that", async () => {
  const s = await setUp();
  const env = { DB: s.env.DB, ADMIN_TOKEN: "admin-secret" };
  const people = (await s.admin("GET", "/api/admin/people")).data.people;
  const key = people[1].unsubscribeKey;
  assert.match(key, /^[0-9a-f]{48}$/);
  assert.notEqual(key, people[0].unsubscribeKey);
  const hit = (method, k = key) => worker.fetch(new Request(`https://tracker.test/api/unsubscribe/${k}`, { method, body: method === "POST" ? "List-Unsubscribe=One-Click" : undefined }), env);

  // Opening it in a browser (or a link checker) only asks.
  const asked = await hit("GET");
  assert.equal(asked.status, 200);
  assert.match(await asked.text(), /<form method="post">/);
  assert.equal((await s.call("GET", "/api/me", { token: s.sam.token })).data.me.emailsOn, true);

  // Gmail's one-click POST switches them off.
  const done = await hit("POST");
  assert.equal(done.status, 200);
  assert.match(await done.text(), /Emails stopped/);
  assert.equal((await s.call("GET", "/api/me", { token: s.sam.token })).data.me.emailsOn, false);
  assert.equal((await s.call("GET", "/api/me", { token: s.me.token })).data.me.emailsOn, true, "nobody else's");

  // The key isn't a sign-in link.
  assert.equal((await s.call("GET", "/api/me", { token: key })).status, 401);
  // A wrong key gets the same answer and changes nothing.
  assert.equal((await hit("POST", "0".repeat(48))).status, 200);
});

test("the unsubscribe page offers a weekly email first, and notes how emails were turned off", async () => {
  const s = await setUp();
  const env = { DB: s.env.DB, ADMIN_TOKEN: "admin-secret" };
  const people = (await s.admin("GET", "/api/admin/people")).data.people;
  const [mine, sams] = [people[0].unsubscribeKey, people[1].unsubscribeKey];
  const hit = (key, body) => worker.fetch(new Request(`https://tracker.test/api/unsubscribe/${key}`, { method: body ? "POST" : "GET", body, headers: body ? { "Content-Type": "application/x-www-form-urlencoded" } : {} }), env);
  const me = async (token) => (await s.call("GET", "/api/me", { token })).data.me;

  // Opened in a browser: weekly first, then stopping; nothing changes yet.
  const page = await (await hit(sams)).text();
  assert.match(page, /<h1>Fewer emails\?<\/h1>/);
  assert.ok(page.indexOf('value="weekly"') < page.indexOf('value="stop"'), "weekly comes first");
  assert.doesNotMatch(page, /style=/, "no inline styles (the CSP blocks them)");
  assert.equal((await me(s.sam.token)).frequency, "daily");

  // Weekly instead: still on, weekly.
  assert.match(await (await hit(sams, "choice=weekly")).text(), /Weekly it is/);
  assert.deepEqual([(await me(s.sam.token)).emailsOn, (await me(s.sam.token)).frequency], [true, "weekly"]);
  // Already weekly: the page only offers stopping.
  assert.match(await (await hit(sams)).text(), /Stop the weekly emails\?/);

  // Stopping from the page, and from a mail app's one-click button, are told apart.
  await hit(sams, "choice=stop");
  await hit(mine, "List-Unsubscribe=One-Click");
  const { data } = await s.call("GET", "/api/stats", { token: s.me.token });
  assert.equal(data.emailsOff.total, 2);
  assert.deepEqual(Object.fromEntries(data.emailsOff.how), { "unsubscribe page": 1, "mail app button": 1 });
  assert.deepEqual(data.emailsOff.when, [["within a day of joining", 2]]);
});

test("turning emails off in Settings or from an email's link is noted too, and only the first time", async () => {
  const { call, me, sam } = await setUp();
  await call("PUT", "/api/me/settings", { token: sam.token, body: { emailsOn: false, via: "email link" } });
  await call("PUT", "/api/me/settings", { token: sam.token, body: { emailsOn: false } }); // already off: still "email link"
  await call("PUT", "/api/me/settings", { token: me.token, body: { emailsOn: false } });
  assert.equal((await call("PUT", "/api/me/settings", { token: me.token, body: { emailsOn: false, via: "hacked" } })).status, 400);
  // Back on: not counted as off any more.
  const { data } = await call("GET", "/api/stats", { token: me.token });
  assert.deepEqual(Object.fromEntries(data.emailsOff.how), { "email link": 1, settings: 1 });
  await call("PUT", "/api/me/settings", { token: sam.token, body: { emailsOn: true } });
  assert.equal((await call("GET", "/api/stats", { token: me.token })).data.emailsOff.total, 1);
});

test("sign-ups note where they came from, and the stats page sums it up", async () => {
  const resend = await fakeResend();
  try {
    const s = signupSite(resend);
    const join = (email, from) => s.call("POST", "/api/login", { body: { email, from }, ip: email });
    await join("a@gmail.com", { ref: "", site: "google.com", page: "/firms/goldman-sachs" });
    await join("b@gmail.com", { ref: "", site: "www.google.co.uk", page: "/" });
    await join("c@gmail.com", { ref: "share", site: "", page: "/firms/jp-morgan" });
    await join("d@gmail.com", { ref: "tsr", site: "", page: "/signup" });
    await join("e@gmail.com", { ref: "", site: "", page: "/" });
    await join("f@gmail.com", "not an object");
    await join("g@gmail.com", { site: "x".repeat(500), page: "/" });
    // Signing in again doesn't change where someone first came from.
    await s.env.DB.prepare("DELETE FROM link_requests").run();
    await join("a@gmail.com", { site: "bing.com", page: "/" });
    await s.admin("POST", "/api/admin/people", { people: [{ email: "owner@x.com", owner: true }] });
    const owner = (await s.admin("GET", "/api/admin/people")).data.people.find((p) => p.email === "owner@x.com");
    const { data } = await s.call("GET", "/api/stats", { token: owner.token });
    assert.deepEqual(Object.fromEntries(data.sources), {
      Google: 2,
      "A shared link": 1,
      "Link marked “tsr”": 1,
      "Direct (group chats, apps, typed in)": 1,
      "Before this was recorded": 1,
      [`${"x".repeat(80)}`]: 1,
    });
    assert.deepEqual(data.landings[0], ["/", 3]);
  } finally {
    await resend.close();
  }
});

test("referral codes are random, never a name, and use only easy-to-read characters", () => {
  const codes = new Set(Array.from({ length: 2000 }, () => referralCode()));
  assert.equal(codes.size, 2000, "no repeats");
  for (const code of codes) assert.match(code, /^[a-hjkmnp-z2-9]{8}$/);
  // Every character turns up: none is left out by the way bytes are turned into letters.
  assert.equal(new Set([...codes].join("")).size, 31);
});

test("the owner makes a referral link per friend, and sees how many people each brought in", async () => {
  const resend = await fakeResend();
  try {
    const s = signupSite(resend);
    await s.admin("POST", "/api/admin/people", { people: [{ email: "owner@x.com", owner: true }, { email: "sam@x.com", name: "Sam" }] });
    const people = (await s.admin("GET", "/api/admin/people")).data.people;
    const owner = people.find((p) => p.email === "owner@x.com");
    const sam = people.find((p) => p.email === "sam@x.com");

    // Only the owner can make, see or remove them.
    assert.equal((await s.call("GET", "/api/referrals", { token: sam.token })).status, 403);
    assert.equal((await s.call("POST", "/api/referrals", { token: sam.token, body: { name: "Sam" } })).status, 403);
    assert.equal((await s.call("GET", "/api/referrals")).status, 401);
    assert.equal((await s.call("POST", "/api/referrals", { token: owner.token, body: { name: "   " } })).status, 400);

    const make = async (name) => (await s.call("POST", "/api/referrals", { token: owner.token, body: { name } })).data;
    const ali = await make("  Ali  ");
    const bea = await make("Bea");
    assert.equal(ali.name, "Ali");
    assert.match(ali.code, /^[a-z2-9]{8}$/);
    assert.notEqual(ali.code, bea.code);
    assert.equal(ali.link, `https://ahmadstrackr.me/?ref=${ali.code}`);
    assert.ok(!ali.link.toLowerCase().includes("ali"), "the link doesn't give the name away");

    // People arrive on each friend's link; only new trackers count.
    const join = (email, ref) => s.call("POST", "/api/login", { body: { email, from: { ref, page: "/" } }, ip: email });
    await join("a1@gmail.com", ali.code);
    await join("a2@gmail.com", ali.code.toUpperCase()); // retyped in capitals: still Ali's
    await join("a3@gmail.com", ali.code);
    await join("b1@gmail.com", bea.code);
    await join("x1@gmail.com", "zzzzzzzz"); // the right shape, but no one's code
    await join("sam@x.com", ali.code); // already had a tracker: signing in again isn't a referral

    // Someone counts once they've opened the link we emailed them.
    const tokens = Object.fromEntries((await s.admin("GET", "/api/admin/people")).data.people.map((p) => [p.email, p.token]));
    for (const email of ["a1@gmail.com", "a2@gmail.com", "b1@gmail.com"]) await s.call("GET", "/api/me", { token: tokens[email] });

    const list = async () => (await s.call("GET", "/api/referrals", { token: owner.token })).data;
    let data = await list();
    assert.equal(data.goal, 50);
    // Most people brought in first.
    assert.deepEqual(
      data.links.map((l) => [l.name, l.joined, l.waiting]),
      [
        ["Ali", 2, 1],
        ["Bea", 1, 0],
      ],
    );

    // The stats page names the friend instead of the code.
    const sources = Object.fromEntries((await s.call("GET", "/api/stats", { token: owner.token })).data.sources);
    assert.equal(sources["Ali’s referral link"], 3);
    assert.equal(sources["Bea’s referral link"], 1);
    assert.equal(sources["Link marked “zzzzzzzz”"], 1);

    // Someone who deletes their tracker stops counting.
    await s.call("DELETE", "/api/me", { token: tokens["a1@gmail.com"] });
    assert.deepEqual((await list()).links[0], { ...data.links[0], joined: 1 });

    // Removing a link stops it counting; the people it brought in keep their trackers.
    assert.equal((await s.call("DELETE", `/api/referrals/${bea.code}`, { token: sam.token })).status, 403);
    assert.equal((await s.call("DELETE", `/api/referrals/${bea.code}`, { token: owner.token })).status, 200);
    assert.equal((await s.call("DELETE", `/api/referrals/${bea.code}`, { token: owner.token })).status, 404);
    data = await list();
    assert.deepEqual(data.links.map((l) => l.name), ["Ali"]);
    assert.equal((await s.call("GET", "/api/me", { token: tokens["b1@gmail.com"] })).status, 200);
  } finally {
    await resend.close();
  }
});

test("following a programme (tell me when it opens) is saved, read back, turned off, and seen by the daily run and stats", async () => {
  const { call, admin, me, sam } = await setUp();
  const follow = (token, key, on) => call("PUT", `/api/progress/${encodeURIComponent(key)}`, { token, body: { follow: on } });
  const saved = await follow(sam.token, "higherin:b", true);
  assert.equal(saved.status, 200);
  assert.deepEqual([saved.data.follow, saved.data.status], [true, "not_started"], "following alone is enough to save");
  assert.equal((await follow(sam.token, "higherin:b", "yes")).status, 400);
  assert.equal((await call("GET", "/api/me", { token: sam.token })).data.progress["higherin:b"].follow, true);
  // Seen by the daily run (only when on, so other rows look as before).
  const people = (await admin("GET", "/api/admin/people")).data.people;
  assert.equal(people.find((p) => p.email === "sam@example.com").progress["higherin:b"].follow, true);
  // Changing the status keeps the follow.
  await call("PUT", "/api/progress/higherin%3Ab", { token: sam.token, body: { status: "applied" } });
  assert.equal((await call("GET", "/api/me", { token: sam.token })).data.progress["higherin:b"].follow, true);
  // The owner's stats: the most followed are the ones still waiting to open.
  await admin("POST", "/api/admin/listings", { listings: [...LISTINGS, { key: "trackr:soon", company: "Rothschild", title: "Spring Week", details: "Not open yet" }], seenAt: "2026-10-13T06:00:00Z" });
  await follow(me.token, "trackr:soon", true);
  await follow(sam.token, "trackr:soon", true);
  const { data } = await call("GET", "/api/stats", { token: me.token });
  assert.deepEqual([data.following.people, data.following.total], [2, 3]);
  assert.deepEqual(data.following.top.map((t) => [t.company, t.count]), [["Rothschild", 2]], "Dare is open, so not waiting");
  // Just the keys, for the firm pages' buttons; yours only.
  assert.deepEqual((await call("GET", "/api/me/follows", { token: sam.token })).data.follows.sort(), ["higherin:b", "trackr:soon"]);
  assert.equal((await call("GET", "/api/me/follows")).status, 401);
  // Off again.
  assert.equal((await follow(sam.token, "higherin:b", false)).data.follow, false);
  assert.deepEqual((await call("GET", "/api/me/follows", { token: sam.token })).data, { follows: ["trackr:soon"] });
  assert.equal((await call("GET", "/api/me", { token: sam.token })).data.progress["higherin:b"].follow, undefined);
});

test("a sign-up from \"tell me when it opens\" carries the programme in the emailed link, and only a real, listed one", async () => {
  const resend = await fakeResend();
  try {
    const s = signupSite(resend);
    await s.admin("POST", "/api/admin/listings", { listings: LISTINGS, seenAt: "2026-10-13T06:00:00Z" });
    const linkSent = async (email, follow) => {
      await s.call("POST", "/api/login", { body: { email, follow }, ip: email });
      return resend.sent.at(-1).text.match(/https:\/\/ahmadstrackr\.me\/#t=\S+/)[0];
    };
    assert.match(await linkSent("a@x.com", "higherin:b"), /#t=[\w-]+&follow=higherin%3Ab$/);
    assert.match(await linkSent("b@x.com", "nope:1"), /#t=[\w-]+$/, "unknown programme: a plain link");
    assert.match(await linkSent("c@x.com", { key: "higherin:b" }), /#t=[\w-]+$/);
    // Nothing is followed until the link is opened (it isn't the server's job to trust the form).
    const people = (await s.admin("GET", "/api/admin/people")).data.people;
    assert.deepEqual(people.find((p) => p.email === "a@x.com").progress, {});
  } finally {
    await resend.close();
  }
});

test("\"only what I follow\" is an email setting, and its unsubscribe page only offers stopping", async () => {
  const s = await setUp();
  const saved = await s.call("PUT", "/api/me/settings", { token: s.sam.token, body: { frequency: "follows" } });
  assert.equal(saved.status, 200);
  assert.equal(saved.data.frequency, "follows");
  assert.equal((await s.call("PUT", "/api/me/settings", { token: s.sam.token, body: { frequency: "hourly" } })).status, 400);
  const key = (await s.admin("GET", "/api/admin/people")).data.people.find((p) => p.email === "sam@example.com").unsubscribeKey;
  const page = await (await worker.fetch(new Request(`https://tracker.test/api/unsubscribe/${key}`), { DB: s.env.DB })).text();
  assert.match(page, /<h1>Stop the emails\?<\/h1>/);
  assert.doesNotMatch(page, /value="weekly"/, "weekly would be more emails, not fewer");
  assert.match(page, /when something you follow opens or is about to close/);
  const { data } = await s.call("GET", "/api/stats", { token: s.me.token });
  assert.equal(data.people.followsOnly, 1);
});

test("daily emails can be switched off and on from the page", async () => {
  const { call, admin, sam } = await setUp();
  assert.equal((await call("GET", "/api/me", { token: sam.token })).data.me.emailsOn, true);
  assert.equal((await call("PUT", "/api/me/emails", { token: sam.token, body: { on: "no" } })).status, 400);
  await call("PUT", "/api/me/emails", { token: sam.token, body: { on: false } });
  assert.equal((await call("GET", "/api/me", { token: sam.token })).data.me.emailsOn, false);
  assert.equal((await admin("GET", "/api/admin/people")).data.people[1].emailsOn, false);
  await call("PUT", "/api/me/emails", { token: sam.token, body: { on: true } });
  assert.equal((await admin("GET", "/api/admin/people")).data.people[1].emailsOn, true);
});

test("settings: name, how often, which types, university and year, saved per person", async () => {
  const { call, admin, sam } = await setUp();
  const me = (await call("GET", "/api/me", { token: sam.token })).data.me;
  assert.deepEqual(me, { name: "Sam", emailsOn: true, frequency: "daily", types: ["spring", "insight", "work", "events"], chosen: false, university: null, year: null, sectors: ["finance"], shareTimings: false, owner: false });

  const put = (body) => call("PUT", "/api/me/settings", { token: sam.token, body });
  assert.equal((await put({ frequency: "hourly" })).status, 400);
  assert.equal((await put({ types: [] })).status, 400);
  assert.equal((await put({ types: ["spring", "crypto"] })).status, 400);
  assert.equal((await put({ name: "x".repeat(41) })).status, 400);
  assert.equal((await put({ university: "x".repeat(81) })).status, 400);
  assert.equal((await put({ year: "sixth" })).status, 400);
  assert.equal((await put({ year: 1 })).status, 400);

  const saved = await put({ name: "  Samira ", frequency: "weekly", types: ["events", "spring"], university: "University of Exeter", year: "second" });
  assert.deepEqual(saved.data, { name: "Samira", emailsOn: true, frequency: "weekly", types: ["spring", "events"], chosen: true, university: "University of Exeter", year: "second", sectors: ["finance"], shareTimings: false, owner: false });
  const row = (await admin("GET", "/api/admin/people")).data.people[1];
  assert.deepEqual([row.name, row.frequency, row.types, row.university, row.year], ["Samira", "weekly", ["spring", "events"], "University of Exeter", "second"]);
  // Cleared with an empty value.
  assert.equal((await put({ university: "" })).data.university, null);
  assert.equal((await put({ year: "" })).data.year, null);
  // Until someone chooses, nothing is stored (they get the first-year types); a choice is kept as given.
  assert.equal((await admin("GET", "/api/admin/people")).data.people[0].types, null);
  await put({ types: ["spring", "insight", "work", "events", "internships", "placements"] });
  assert.deepEqual((await admin("GET", "/api/admin/people")).data.people[1].types, ["spring", "insight", "work", "events", "internships", "placements"]);
  // Only what's sent changes.
  assert.equal((await put({ emailsOn: false })).data.name, "Samira");
});

test("the lists someone's on: UK Finance until they say, and only the four there are", async () => {
  const { call, admin, sam } = await setUp();
  const put = (body) => call("PUT", "/api/me/settings", { token: sam.token, body });
  const stored = async () => (await admin("GET", "/api/admin/people")).data.people[1].sectors;
  assert.equal(await stored(), null);
  for (const bad of [[], ["science"], "law", ["law", "retail"]]) assert.equal((await put({ sectors: bad })).status, 400);
  assert.deepEqual((await put({ sectors: ["engineering", "law"] })).data.sectors, ["law", "engineering"]);
  assert.deepEqual(await stored(), ["law", "engineering"]);
  // Saving something else leaves them alone.
  assert.deepEqual((await put({ name: "Sam" })).data.sectors, ["law", "engineering"]);
});

test("a new list's first upload isn't called new this week, but its next listings are", async () => {
  const { admin } = await setUp();
  const law = (key) => ({ key, company: "Forsters", title: "Vacation Scheme", url: "https://x.test/law", kind: "Vacation scheme", sectors: ["law"] });
  await admin("POST", "/api/admin/listings", { listings: [law("trackr:law1")], seenAt: "2026-12-27T06:00:00Z", quietly: true });
  await admin("POST", "/api/admin/listings", { listings: [law("trackr:law2")], seenAt: "2026-12-28T06:00:00Z" });
  const { firstUpload, firstSeen } = (await admin("GET", "/api/admin/listings/first-seen")).data;
  assert.equal(firstSeen["trackr:law1"], firstUpload);
  assert.equal(firstSeen["trackr:law2"], "2026-12-28T06:00:00Z");
});

test("stats are for the owner only", async () => {
  const { call, me, sam } = await setUp();
  assert.equal((await call("GET", "/api/stats", { token: sam.token })).status, 403);
  assert.equal((await call("GET", "/api/stats")).status, 401);
  await call("PUT", "/api/progress/trackr%3Aa", { token: me.token, body: { status: "applied" } });
  await call("PUT", "/api/progress/trackr%3Aa", { token: sam.token, body: { status: "interview" } });
  await call("PUT", "/api/progress/higherin%3Ab", { token: sam.token, body: { status: "not_interested" } });
  await call("POST", "/api/feedback", { body: { message: "Add law firms?", email: "Kim@x.com" } });
  const { status, data } = await call("GET", "/api/stats", { token: me.token });
  assert.equal(status, 200);
  assert.equal(data.people.total, 2);
  assert.equal(data.people.active, 2);
  assert.equal(data.people.tracking, 2);
  assert.deepEqual(data.statuses, { applied: 1, interview: 1, not_interested: 1 });
  assert.deepEqual(data.topTracked, [{ key: "trackr:a", company: "Blackstone", title: "Spring Insight", count: 2 }]);
  assert.deepEqual(data.feedback.map((f) => [f.email, f.message]), [["kim@x.com", "Add law firms?"]]);
  // Both changed something just now; the not-interested mark counts as activity too.
  assert.equal(data.people.activeThisWeek, 2);
  // Eight weeks, oldest first, each starting on a Monday; both people are new this week.
  assert.equal(data.newByWeek.length, 8);
  assert.deepEqual(data.newByWeek.map((w) => w.count), [0, 0, 0, 0, 0, 0, 0, 2]);
  for (const w of data.newByWeek) assert.equal(new Date(`${w.weekStart}T00:00:00Z`).getUTCDay(), 1);
  assert.ok(data.newByWeek[7].weekStart <= new Date().toISOString().slice(0, 10));
  // Nobody has said their year yet.
  assert.deepEqual(data.years, [["Not said yet", 2]]);
});

test("stats: this week is since Monday, so last week's sign-ups and activity aren't counted in it", async () => {
  const { call, env, me, sam } = await setUp();
  const now = new Date();
  const monday = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - ((now.getUTCDay() + 6) % 7));
  // Sam signed up, and marked something, late last Sunday: inside the last 7 days, but last week.
  const lastSunday = new Date(monday - 3_600_000).toISOString();
  await env.DB.prepare("UPDATE people SET source = 'signup', created_at = ?1 WHERE email = 'sam@example.com'").bind(lastSunday).run();
  await call("PUT", "/api/progress/trackr%3Aa", { token: sam.token, body: { status: "applied" } });
  await env.DB.prepare("UPDATE progress SET updated_at = ?1").bind(lastSunday).run();
  // Someone signing up today counts.
  await env.DB.prepare("UPDATE people SET source = 'signup' WHERE email = 'me@example.com'").run();
  const { data } = await call("GET", "/api/stats", { token: me.token });
  assert.equal(data.people.signupsThisWeek, 1);
  assert.equal(data.people.activeThisWeek, 0);
  // The same weeks as "New people each week": Sam's is last week's.
  assert.deepEqual(data.newByWeek.slice(-2).map((w) => w.count), [1, 1]);
});

test("stats: the last fourteen days, and this week against last week by the same moment, not all of it", async () => {
  const { call, env, me } = await setUp();
  const now = new Date();
  const monday = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - ((now.getUTCDay() + 6) % 7));
  const at = (ms) => new Date(ms).toISOString();
  const lastMonday = monday - 7 * 86_400_000;
  // In last week by now; later last week than now; and the week before.
  const joined = [lastMonday, monday - 1, lastMonday - 1];
  for (const [i, ms] of joined.entries())
    await env.DB.prepare("INSERT INTO people (email, token, active, source, created_at) VALUES (?1, ?2, 1, 'signup', ?3)").bind(`p${i}@example.com`, `tok-${i}-0123456789`, at(ms)).run();
  await env.DB.prepare("UPDATE people SET source = 'signup' WHERE email = 'me@example.com'").run();
  const { data } = await call("GET", "/api/stats", { token: me.token });
  assert.equal(data.people.signupsThisWeek, 1);
  assert.equal(data.people.signupsLastWeekByNow, 1);
  assert.equal(data.newByDay.length, 14);
  assert.equal(data.newByDay[13].day, now.toISOString().slice(0, 10));
  assert.deepEqual([...data.newByDay].sort((a, b) => a.day.localeCompare(b.day)), data.newByDay, "oldest first");
  assert.equal(data.newByDay[13].count, 2, "both people set up just now");
  assert.equal(data.newByDay.find((d) => d.day === at(lastMonday).slice(0, 10)).count, 1);
});

test("stats count people by the year they said they're in, in year order, and how emails were turned off while setting up", async () => {
  const { call, me, sam } = await setUp();
  await call("PUT", "/api/me/settings", { token: sam.token, body: { year: "second", types: ["internships"], emailsOn: false, via: "setup" } });
  await call("PUT", "/api/me/settings", { token: me.token, body: { year: "first" } });
  const { data } = await call("GET", "/api/stats", { token: me.token });
  assert.deepEqual(data.years, [["First year", 1], ["Second year", 1]]);
  assert.deepEqual(Object.fromEntries(data.emailsOff.how), { setup: 1 });
});

test("feedback: saved, emailed to the owner, limited, and bots ignored", async () => {
  const p = await fakeProviders();
  try {
    const s = providerSite(p);
    await s.admin("POST", "/api/admin/people", { people: [{ email: "me@x.com", owner: true }, { email: "sam@x.com" }] });
    const sam = (await s.admin("GET", "/api/admin/people")).data.people[1];
    assert.equal((await s.call("POST", "/api/feedback", { body: { message: "  " } })).status, 400);
    assert.equal((await s.call("POST", "/api/feedback", { body: { message: "spam", trap: "x" } })).status, 200);
    assert.equal(p.sent.length, 0);

    // From someone with a link: their address is the reply address.
    const r = await s.call("POST", "/api/feedback", { token: sam.token, body: { message: "Love it" } });
    assert.match(r.data.message, /Thanks/);
    assert.equal(p.sent[0].via, "brevo");
    assert.equal(recipient(p.sent[0]), "me@x.com");
    assert.deepEqual(p.sent[0].body.replyTo, { email: "sam@x.com" });
    assert.match(p.sent[0].body.subject, /feedback from sam@x\.com/);
    for (let i = 0; i < 4; i++) await s.call("POST", "/api/feedback", { body: { message: `m${i}` } });
    assert.equal((await s.call("POST", "/api/feedback", { body: { message: "one more" } })).status, 429);
  } finally {
    await p.close();
  }
});

test("signing up with a name keeps it; logging in again doesn't change it", async () => {
  const resend = await fakeResend();
  try {
    const s = signupSite(resend);
    await s.call("POST", "/api/login", { body: { email: "zara@uni.ac.uk", name: " Zara " } });
    assert.match(resend.sent[0].text, /^Hi Zara,/);
    await s.call("POST", "/api/login", { body: { email: "zara@uni.ac.uk", name: "Someone Else" }, ip: "9.9.9.9" });
    const zara = (await s.admin("GET", "/api/admin/people")).data.people.find((p) => p.email === "zara@uni.ac.uk");
    assert.equal(zara.name, "Zara");
  } finally {
    await resend.close();
  }
});

test("the 6am trigger asks GitHub to start the daily run", async () => {
  const { startDailyRun } = await import("../site/src/worker.js");
  const { createServer } = await import("node:http");
  const calls = [];
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      calls.push({ url: req.url, auth: req.headers.authorization, body: JSON.parse(raw) });
      res.writeHead(204);
      res.end();
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    const api = `http://127.0.0.1:${server.address().port}`;
    assert.deepEqual(await startDailyRun({}), { started: false, reason: "not set up" });
    assert.deepEqual(await startDailyRun({ DISPATCH_TOKEN: "ghp_x", GITHUB_REPO: "o/r", GITHUB_API_URL: api }), { started: true });
    assert.deepEqual(calls, [{ url: "/repos/o/r/actions/workflows/spring-week-check.yml/dispatches", auth: "Bearer ghp_x", body: { ref: "main" } }]);
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test("first-seen times for weekly emails", async () => {
  const { admin } = await setUp();
  await admin("POST", "/api/admin/listings", { listings: [{ key: "trackr:new", company: "C", title: "D" }, ...LISTINGS], seenAt: "2026-10-16T06:00:00Z" });
  const { data } = await admin("GET", "/api/admin/listings/first-seen");
  assert.equal(data.firstUpload, "2026-10-13T06:00:00Z");
  assert.deepEqual(data.firstSeen, { "trackr:a": "2026-10-13T06:00:00Z", "higherin:b": "2026-10-13T06:00:00Z", "trackr:new": "2026-10-16T06:00:00Z" });
});

test("the install manifest opens straight into your tracker, and ignores junk", async () => {
  const get = async (q) => (await worker.fetch(new Request(`https://ahmadstrackr.me/app.webmanifest${q}`), { DB: fakeD1() })).json();
  assert.equal((await get("?t=abcdefghijklmnopqrstuvwxyz_-0123")).start_url, "/#t=abcdefghijklmnopqrstuvwxyz_-0123");
  assert.equal((await get("?t=<script>")).start_url, "/");
  assert.equal((await get("")).start_url, "/");
});

test("deleting your tracker removes you and everything you saved; listed people can't", async () => {
  const resend = await fakeResend();
  try {
    const s = signupSite(resend);
    await s.admin("POST", "/api/admin/listings", { listings: LISTINGS, seenAt: "2026-10-13T06:00:00Z" });
    await s.admin("POST", "/api/admin/people", { people: [{ email: "me@x.com", owner: true }, { email: "friend@x.com" }] });
    await s.call("POST", "/api/login", { body: { email: "new@uni.ac.uk" } });
    const people = (await s.admin("GET", "/api/admin/people")).data.people;
    const fresh = people.find((p) => p.email === "new@uni.ac.uk");
    const owner = people.find((p) => p.owner);
    const friend = people.find((p) => p.email === "friend@x.com");
    await s.call("PUT", "/api/progress/trackr%3Aa", { token: fresh.token, body: { status: "applied", note: "CV v2" } });

    assert.equal((await s.call("DELETE", "/api/me")).status, 401);
    assert.equal((await s.call("DELETE", "/api/me", { token: owner.token })).status, 403);
    const listed = await s.call("DELETE", "/api/me", { token: friend.token });
    assert.equal(listed.status, 409);
    assert.match(listed.data.error, /ask them to remove you/);

    const gone = await s.call("DELETE", "/api/me", { token: fresh.token });
    assert.equal(gone.status, 200);
    assert.deepEqual(gone.data, { deleted: true });
    assert.equal((await s.call("GET", "/api/me", { token: fresh.token })).status, 401);
    assert.ok(!(await s.admin("GET", "/api/admin/people")).data.people.some((p) => p.email === "new@uni.ac.uk"));
    // Signing up again starts afresh.
    await s.call("POST", "/api/login", { body: { email: "new@uni.ac.uk" }, ip: "3.3.3.3" });
    const again = (await s.admin("GET", "/api/admin/people")).data.people.find((p) => p.email === "new@uni.ac.uk");
    assert.deepEqual((await s.call("GET", "/api/me", { token: again.token })).data.progress, {});
  } finally {
    await resend.close();
  }
});

test("a new link replaces your old one, from the page", async () => {
  const { call, sam } = await setUp();
  const res = await call("POST", "/api/me/rotate", { token: sam.token });
  assert.equal(res.status, 200);
  assert.match(res.data.token, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(res.data.token, sam.token);
  assert.equal((await call("GET", "/api/me", { token: sam.token })).status, 401, "the old link stops working");
  assert.equal((await call("GET", "/api/me", { token: res.data.token })).status, 200);
  assert.equal((await call("POST", "/api/me/rotate")).status, 401);
});

test("the public listings can be cached briefly; personal data never is", async () => {
  const { me } = await setUp();
  const env = { DB: fakeD1(), ADMIN_TOKEN: "admin-secret" };
  const demo = await worker.fetch(new Request("https://t.test/api/demo"), env);
  assert.equal(demo.headers.get("Cache-Control"), "public, max-age=300");
  const mine = await worker.fetch(new Request("https://t.test/api/me", { headers: { Authorization: `Bearer ${me.token}` } }), env);
  assert.equal(mine.headers.get("Cache-Control"), "no-store");
});

test("pages that don't exist get the site's 404 page", async () => {
  const assets = { fetch: async (url) => new Response(`<h1>404 for ${new URL(url).pathname}</h1>`, { status: 200 }) };
  const res = await worker.fetch(new Request("https://t.test/nope"), { DB: fakeD1(), ASSETS: assets });
  assert.equal(res.status, 404);
  assert.match(res.headers.get("Content-Type"), /text\/html/);
  assert.match(await res.text(), /404 for \/404\.html/);
  // Without the assets binding (as in tests), plain JSON.
  assert.equal((await worker.fetch(new Request("https://t.test/nope"), { DB: fakeD1() })).status, 404);
});

test("the daily run starts at 05:45 London time, summer and winter", async () => {
  const { isLondonRunTime } = await import("../site/src/worker.js");
  assert.equal(isLondonRunTime(new Date("2026-07-01T04:45:00Z")), true, "BST: 04:45 UTC is 05:45");
  assert.equal(isLondonRunTime(new Date("2026-07-01T05:45:00Z")), false);
  assert.equal(isLondonRunTime(new Date("2026-12-01T05:45:00Z")), true, "GMT");
  assert.equal(isLondonRunTime(new Date("2026-12-01T04:45:00Z")), false);
});

test("at 06:15 London the scheduler starts the run again only if the morning emails haven't gone out", async () => {
  const { isLondonRunTime, isLondonRetryTime } = await import("../site/src/worker.js");
  // Each cron's London time, summer and winter: only one starts, only one checks.
  assert.equal(isLondonRetryTime(new Date("2026-07-01T05:15:00Z")), true, "BST: 05:15 UTC is 06:15");
  assert.equal(isLondonRetryTime(new Date("2026-12-01T06:15:00Z")), true, "GMT");
  assert.equal(isLondonRetryTime(new Date("2026-07-01T06:15:00Z")), false, "BST: 07:15");
  assert.equal(isLondonRetryTime(new Date("2026-12-01T05:15:00Z")), false, "GMT: 05:15");
  assert.equal(isLondonRunTime(new Date("2026-12-01T05:15:00Z")), false, "05:15 London doesn't start the run");
  assert.equal(isLondonRetryTime(new Date("2026-07-01T05:45:00Z")), false, "BST: 06:45 is neither");

  const dispatches = [];
  const gh = createServer((req, res) => {
    dispatches.push(req.url);
    res.writeHead(204).end();
  });
  await new Promise((r) => gh.listen(0, r));
  let last;
  const fire = (at, e) => worker.scheduled({ scheduledTime: Date.parse(at) }, e, { waitUntil: (p) => (last = p) }).then(() => last);
  try {
    const env = { DB: fakeD1(), ADMIN_TOKEN: "admin-secret", DISPATCH_TOKEN: "x", GITHUB_REPO: "o/r", GITHUB_API_URL: `http://127.0.0.1:${gh.address().port}` };
    // No emails claimed for 1 December by 06:15: started again.
    await fire("2026-12-01T06:15:00Z", env);
    assert.equal(dispatches.length, 1);
    // Claimed on 2 December: left alone.
    await env.DB.prepare("INSERT INTO morning_emails (day, claimed_at) VALUES ('2026-12-02', 'x')").run();
    await fire("2026-12-02T06:15:00Z", env);
    assert.equal(dispatches.length, 1);
    const { runs } = await (await worker.fetch(new Request("https://t.test/api/admin/cron-runs", { headers: { Authorization: "Bearer admin-secret" } }), env)).json();
    assert.deepEqual(
      runs.map((r) => [r.started, r.reason]),
      [
        [null, "morning emails already sent"],
        [true, "retry: no morning emails by 06:15"],
      ],
    );
  } finally {
    gh.close();
  }
});

test("three times each weekday the scheduler has the listings refreshed, which isn't the daily run", async () => {
  const { isRefreshTime } = await import("../site/src/worker.js");
  const at = (time) => isRefreshTime(new Date(time));
  for (const hour of ["10", "13", "16"]) {
    assert.equal(at(`2026-12-22T${hour}:15:00Z`), true, `${hour}:15 GMT, a Tuesday`);
    assert.equal(at(`2026-07-01T${hour}:15:00Z`), true, `${hour}:15 UTC in summer`);
    assert.equal(at(`2026-12-26T${hour}:15:00Z`), false, "a Saturday");
  }
  // The scheduler's other firings, winter and summer.
  for (const time of ["04:45", "05:45", "05:15", "06:15", "07:15", "17:00", "18:00"]) {
    assert.equal(at(`2026-12-22T${time}:00Z`), false, time);
    assert.equal(at(`2026-07-01T${time}:00Z`), false, `${time} in summer`);
  }

  const dispatches = [];
  let answer = 204;
  const gh = createServer((req, res) => {
    dispatches.push(req.url);
    res.writeHead(answer).end();
  });
  await new Promise((r) => gh.listen(0, r));
  let last;
  try {
    const env = { DB: fakeD1(), ADMIN_TOKEN: "admin-secret", DISPATCH_TOKEN: "x", GITHUB_REPO: "o/r", GITHUB_API_URL: `http://127.0.0.1:${gh.address().port}` };
    const fire = (time) => worker.scheduled({ scheduledTime: Date.parse(time) }, env, { waitUntil: (p) => (last = p) }).then(() => last);
    await fire("2026-12-22T10:15:00Z");
    assert.deepEqual(dispatches, ["/repos/o/r/actions/workflows/refresh-listings.yml/dispatches"]);
    answer = 403;
    await fire("2026-12-22T13:15:00Z");
    const { runs } = await (await worker.fetch(new Request("https://t.test/api/admin/cron-runs", { headers: { Authorization: "Bearer admin-secret" } }), env)).json();
    assert.deepEqual(runs.map((r) => [r.started, r.reason]), [[null, "listings refresh didn't start: GitHub 403"], [null, "listings refresh started"]]);
  } finally {
    gh.close();
  }
});

test("at 07:15 London, the owner is emailed if there are still no morning emails, and not otherwise", async () => {
  const { isLondonAlarmTime } = await import("../site/src/worker.js");
  assert.equal(isLondonAlarmTime(new Date("2026-12-01T07:15:00Z")), true, "GMT");
  assert.equal(isLondonAlarmTime(new Date("2026-07-01T06:15:00Z")), true, "BST: 06:15 UTC is 07:15");
  assert.equal(isLondonAlarmTime(new Date("2026-12-01T06:15:00Z")), false, "GMT: 06:15 is the retry");
  const p = await fakeProviders();
  let last;
  const fire = (at, e) => worker.scheduled({ scheduledTime: Date.parse(at) }, e, { waitUntil: (x) => (last = x) }).then(() => last);
  try {
    const s = providerSite(p, { GITHUB_REPO: "o/r" });
    await s.admin("POST", "/api/admin/people", { people: [{ email: "me@x.com", owner: true }] });
    await s.env.DB.prepare("INSERT INTO cron_runs (at, london_hour, started, reason) VALUES ('2026-12-01T05:45:00.000Z', 5, 0, 'GitHub 403')").run();
    // Nothing claimed for 1 December by 07:15: the owner hears, with what was tried.
    await fire("2026-12-01T07:15:00Z", s.env);
    const alarm = p.sent.find((m) => JSON.stringify(m.body).includes("Trackr: no morning emails by 07:15"));
    assert.ok(alarm, "the owner is emailed");
    assert.equal(recipient(alarm), "me@x.com");
    const body = JSON.stringify(alarm.body);
    assert.match(body, /05:45 UTC: couldn't start the run \(GitHub 403\)/);
    assert.match(body, /github\.com\/o\/r\/actions\/workflows\/spring-week-check\.yml/);
    // Emails out on 2 December: nobody is bothered.
    await s.env.DB.prepare("INSERT INTO morning_emails (day, claimed_at) VALUES ('2026-12-02', 'x')").run();
    const before = p.sent.length;
    await fire("2026-12-02T07:15:00Z", s.env);
    assert.equal(p.sent.length, before);
    const { runs } = await (await worker.fetch(new Request("https://t.test/api/admin/cron-runs", { headers: { Authorization: "Bearer admin-secret" } }), s.env)).json();
    assert.deepEqual(runs.slice(0, 2).map((r) => r.reason), ["alarm: morning emails sent", "alarm: no morning emails by 07:15, owner told"]);
  } finally {
    await p.close();
  }
});

test("every scheduler firing is recorded, with what GitHub said", async () => {
  // Each firing finishes before the next, as they're hours apart.
  const fire = (at, e) => worker.scheduled({ scheduledTime: Date.parse(at) }, e, { waitUntil: (p) => (last = p) }).then(() => last);
  let last;
  const env = { DB: fakeD1(), ADMIN_TOKEN: "admin-secret" };
  await fire("2026-12-01T04:45:00Z", env);
  await fire("2026-12-01T05:45:00Z", env);
  // A token GitHub rejects, and GitHub unreachable: both recorded, neither throws.
  const gh = createServer((req, res) => res.writeHead(401).end("Bad credentials"));
  await new Promise((r) => gh.listen(0, r));
  try {
    const api = `http://127.0.0.1:${gh.address().port}`;
    await fire("2026-12-02T05:45:00Z", { ...env, DISPATCH_TOKEN: "x", GITHUB_REPO: "o/r", GITHUB_API_URL: api });
    await fire("2026-12-03T05:45:00Z", { ...env, DISPATCH_TOKEN: "x", GITHUB_REPO: "o/r", GITHUB_API_URL: "http://127.0.0.1:1" });
  } finally {
    gh.close();
  }
  const res = await worker.fetch(new Request("https://t.test/api/admin/cron-runs", { headers: { Authorization: "Bearer admin-secret" } }), env);
  const { runs } = await res.json();
  assert.equal(runs.length, 4);
  assert.deepEqual(runs[3], { at: "2026-12-01T04:45:00.000Z", londonHour: 4, started: null, reason: "not the run time" });
  assert.deepEqual(runs[2], { at: "2026-12-01T05:45:00.000Z", londonHour: 5, started: false, reason: "not set up" });
  assert.deepEqual(runs[1].reason, "GitHub 401");
  assert.match(runs[0].reason, /couldn't reach GitHub/);
  assert.equal((await worker.fetch(new Request("https://t.test/api/admin/cron-runs"), env)).status, 401);
});

test("requests sent at the same moment can't slip under the limits", async () => {
  const resend = await fakeResend();
  try {
    const s = signupSite(resend);
    const same = await Promise.all(Array.from({ length: 4 }, () => s.call("POST", "/api/login", { body: { email: "a@x.com" }, ip: "5.5.5.5" })));
    assert.ok(same.every((r) => r.status === 200));
    assert.equal(resend.sent.length, 1, "one email for one address");
    const many = await Promise.all(Array.from({ length: 103 }, (_, i) => s.call("POST", "/api/login", { body: { email: `p${i}@x.com` }, ip: "6.6.6.6" })));
    assert.equal(many.filter((r) => r.status === 429).length, 3, "a hundred an hour per network");
    // A refused request doesn't stop the address getting its link from elsewhere.
    const refused = many.findIndex((r) => r.status === 429);
    await s.call("POST", "/api/login", { body: { email: `p${refused}@x.com` }, ip: "7.7.7.7" });
    assert.ok(resend.sent.some((m) => m.to[0] === `p${refused}@x.com`));

    const notes = await Promise.all(Array.from({ length: 8 }, (_, i) => s.call("POST", "/api/feedback", { body: { message: `m${i}` }, ip: "8.8.8.8" })));
    assert.equal(notes.filter((r) => r.status === 429).length, 3);
  } finally {
    await resend.close();
  }
});

test("re-signing up after being removed sticks; the daily sync keeps a name set on the site", async () => {
  const resend = await fakeResend();
  try {
    const s = signupSite(resend);
    await s.admin("POST", "/api/admin/people", { people: [{ email: "me@x.com", owner: true }, { email: "kim@x.com", name: "Kimberly" }] });
    await s.admin("POST", "/api/admin/people", { people: [{ email: "me@x.com", owner: true }] });
    await s.call("POST", "/api/login", { body: { email: "kim@x.com" } });
    await s.admin("POST", "/api/admin/people", { people: [{ email: "me@x.com", owner: true }] });
    let kim = (await s.admin("GET", "/api/admin/people")).data.people.find((p) => p.email === "kim@x.com");
    assert.equal(kim.active, true);
    assert.equal(kim.source, "signup");

    await s.call("PUT", "/api/me/settings", { token: kim.token, body: { name: "Kim" } });
    await s.admin("POST", "/api/admin/people", { people: [{ email: "me@x.com", owner: true }, { email: "kim@x.com", name: "Kimberly" }] });
    kim = (await s.admin("GET", "/api/admin/people")).data.people.find((p) => p.email === "kim@x.com");
    assert.equal(kim.name, "Kim");
  } finally {
    await resend.close();
  }
});

test("merging keeps a follow: someone waiting on the old copy is told when the kept one opens", async () => {
  const { call, admin, me, sam } = await setUp();
  await admin("POST", "/api/admin/listings", { listings: [{ key: "trackr:dare", company: "Dare", title: "Insight Day" }], seenAt: "2026-10-14T06:00:00Z" });
  // me follows only the copy that goes; sam follows the kept copy, then the other more recently.
  await call("PUT", "/api/progress/higherin%3Ab", { token: me.token, body: { follow: true } });
  await call("PUT", "/api/progress/trackr%3Adare", { token: sam.token, body: { follow: true } });
  await new Promise((r) => setTimeout(r, 5));
  await call("PUT", "/api/progress/higherin%3Ab", { token: sam.token, body: { note: "ask Priya" } });
  await admin("POST", "/api/admin/listings/merge", { pairs: [["higherin:b", "trackr:dare"]] });
  const mine = (await call("GET", "/api/me", { token: me.token })).data.progress;
  assert.equal(mine["trackr:dare"]?.follow, true, "moved with the rest of the row");
  const sams = (await call("GET", "/api/me", { token: sam.token })).data.progress;
  assert.equal(sams["trackr:dare"].follow, true, "still following after the newer row's note won");
  assert.equal(sams["trackr:dare"].note, "ask Priya");
});

test("merging moves progress to the listing's other copy, newest wins", async () => {
  const { call, admin, me, sam } = await setUp();
  await admin("POST", "/api/admin/listings", { listings: [{ key: "firm-boards:a", company: "Blackstone", title: "Spring Insight" }], seenAt: "2026-10-14T06:00:00Z" });
  await call("PUT", "/api/progress/trackr%3Aa", { token: me.token, body: { status: "applied", note: "sent CV", nextStep: "2026-10-30" } });
  await call("PUT", "/api/progress/firm-boards%3Aa", { token: sam.token, body: { status: "interview" } });
  await new Promise((r) => setTimeout(r, 5));
  await call("PUT", "/api/progress/trackr%3Aa", { token: sam.token, body: { status: "applied" } });
  const { data } = await admin("POST", "/api/admin/listings/merge", { pairs: [["trackr:a", "firm-boards:a"], ["trackr:a", "gone:z"]] });
  assert.equal(data.moved, 2);
  const mine = (await call("GET", "/api/me", { token: me.token })).data.progress;
  assert.deepEqual(Object.keys(mine), ["firm-boards:a"]);
  assert.equal(mine["firm-boards:a"].note, "sent CV");
  assert.equal(mine["firm-boards:a"].nextStep, "2026-10-30");
  assert.equal((await call("GET", "/api/me", { token: sam.token })).data.progress["firm-boards:a"].status, "applied");
  assert.equal((await admin("POST", "/api/admin/listings/merge", { pairs: [["a"]] })).status, 400);
});

test("a malformed listing key is a 400, not a crash", async () => {
  const { call, me } = await setUp();
  assert.equal((await call("PUT", "/api/progress/%E0%A4%A", { token: me.token, body: { status: "applied" } })).status, 400);
});

test("/opportunities serves the front page's file, /signin its own page; other unknown pages get the 404 page", async () => {
  const seen = [];
  const ASSETS = {
    fetch: async (req) => {
      const path = new URL(req.url ?? req).pathname;
      seen.push(path);
      return path === "/" ? new Response("<!doctype html>front", { headers: { "Content-Type": "text/html" } }) : new Response("<h1>404 page</h1>", { status: 200, headers: { "Content-Security-Policy": "default-src 'self'" } });
    },
  };
  const env = { DB: fakeD1(), ADMIN_TOKEN: "x", ASSETS };
  const page = await worker.fetch(new Request("https://ahmadstrackr.me/opportunities"), env);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /front/);
  await worker.fetch(new Request("https://ahmadstrackr.me/signin"), env);
  const missing = await worker.fetch(new Request("https://ahmadstrackr.me/opportunities/x"), env);
  assert.equal(missing.status, 404);
  assert.match(await missing.text(), /404 page/);
  assert.equal(missing.headers.get("Content-Security-Policy"), "default-src 'self'", "keeps the security headers");
  assert.deepEqual(seen, ["/", "/signin", "/404.html"]);
});

const SHELL = `<!doctype html><html><head><title>Ahmad's Trackr</title>
<meta name="description" content="old">
</head><body><div id="root"><!--ssr--><div class="boot"></div><!--/ssr--></div></body></html>`;

const PAGE_LISTINGS = [
  { key: "trackr:a", company: "Blackstone", title: "Spring Insight", kind: "Spring week", deadline: "2099-10-20" },
  { key: "higherin:b", company: "Dare", title: "Insight Day", kind: "Insight day" },
  { key: "trackr:old", company: "Gone Ltd", title: "Closed one", kind: "Spring week", deadline: "2020-01-01" },
];

function pageSite(db = fakeD1()) {
  const ASSETS = { fetch: async () => new Response(SHELL, { headers: { "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": "default-src 'self'" } }) };
  const env = { DB: db, ADMIN_TOKEN: "admin-secret", ASSETS };
  return { env, get: (path) => worker.fetch(new Request(`https://ahmadstrackr.me${path}`), env) };
}

test("/ and /opportunities come with their listings in the HTML, for search engines", async () => {
  const { env, get } = pageSite();
  await worker.fetch(new Request("https://ahmadstrackr.me/api/admin/listings", { method: "POST", headers: { Authorization: "Bearer admin-secret" }, body: JSON.stringify({ listings: [...PAGE_LISTINGS, { key: "x:c", company: "Evil <Co>", title: "</script><b>", kind: "Event" }], seenAt: "2026-10-13T06:00:00Z" }) }), env);

  const home = await get("/");
  assert.equal(home.headers.get("Content-Security-Policy"), "default-src 'self'", "keeps the security headers");
  const html = await home.text();
  const [, named] = /<title>([^<]*)<\/title>/.exec(html);
  assert.match(named, /^Ahmad's Trackr: .*spring weeks/, "the name first, then what it is");
  const [, said] = /<meta name="description" content="([^"]*)">/.exec(html);
  assert.ok(named.length <= 60 && said.length <= 160, "search results show all of both");
  assert.match(html, /<link rel="canonical" href="https:\/\/ahmadstrackr.me\/">/);
  const description = /<meta name="description" content="([^"]*)">/.exec(html)[1];
  assert.ok(description.length <= 160, "search results show the whole description");
  const ld = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1]);
  const site = ld["@graph"].find((t) => t["@type"] === "WebSite");
  assert.equal(site.name, "Ahmad's Trackr");
  assert.ok(site.alternateName.includes("Ahmads Trackr"));
  assert.equal(site.url, "https://ahmadstrackr.me/");
  assert.ok(html.includes('href="/opportunities?type=all&amp;open-now=1"'));
  assert.match(html, /<h1 id="hero-title">Spring weeks, internships and placements/);
  assert.match(html, /<strong>Blackstone<\/strong>/);
  assert.doesNotMatch(html, /<strong>Gone Ltd/, "closed listings are left out");
  assert.doesNotMatch(html, /class="boot"/, "the skeleton is replaced");
  assert.doesNotMatch(html, /<b>|<\/script><b>/, "listing text is escaped");
  const boot = /<script type="application\/json" id="boot-data">([\s\S]*?)<\/script>/.exec(html);
  assert.equal(JSON.parse(boot[1]).listings.length, 4, "the app gets all the listings");

  // /city: the same page, at an address people with a tracker can open. The front page stays the one search engines list.
  const city = await get("/city");
  assert.equal(city.status, 200);
  assert.match(await city.text(), /<link rel="canonical" href="https?:\/\/[^/"]+\/">/);
  const all = await (await get("/opportunities")).text();
  assert.match(all, /<h1>3 listed opportunities<\/h1>/);
  assert.match(all, /<meta name="description" content="3 live UK spring weeks, internships/);
  assert.doesNotMatch(all, /application\/ld\+json/, "the site's description is on the front page only");
  assert.match(all, /href="https:\/\/ahmadstrackr.me\/opportunities"/);
  const searched = await (await get("/opportunities?q=Natrium%20Capital")).text();
  assert.match(searched, /<link rel="canonical" href="https:\/\/ahmadstrackr.me\/opportunities">/, "a firm searched for names the list as the page to index");
  assert.match(all, /<strong>Dare<\/strong>/);
});

test("www. and http:// pages redirect to https://ahmadstrackr.me; the API doesn't", async () => {
  const { env } = pageSite();
  const go = (url, init) => worker.fetch(new Request(url, init), env);
  for (const [from, to] of [
    ["https://www.ahmadstrackr.me/", "https://ahmadstrackr.me/"],
    ["http://ahmadstrackr.me/opportunities?type=spring", "https://ahmadstrackr.me/opportunities?type=spring"],
    ["http://www.ahmadstrackr.me/sitemap.xml", "https://ahmadstrackr.me/sitemap.xml"],
  ]) {
    const res = await go(from);
    assert.equal(res.status, 301, from);
    assert.equal(res.headers.get("Location"), to);
  }
  assert.equal((await go("https://www.ahmadstrackr.me/api/demo")).status, 200);
  assert.notEqual((await go("http://www.ahmadstrackr.me/api/login", { method: "POST", body: "{}" })).status, 301);
  assert.equal((await go("http://127.0.0.1:8788/")).status, 200, "local testing stays on http");
});

test("the front page still loads if the listings can't be read", async () => {
  const { get } = pageSite({ prepare: () => { throw new Error("D1 down"); } });
  const res = await get("/");
  assert.equal(res.status, 200);
  assert.match(await res.text(), /class="boot"/);
});

test("/sitemap.xml lists the pages, dated by the last listings update", async () => {
  const { env, get } = pageSite();
  await worker.fetch(new Request("https://ahmadstrackr.me/api/admin/listings", { method: "POST", headers: { Authorization: "Bearer admin-secret" }, body: JSON.stringify({ listings: LISTINGS, seenAt: "2026-10-13T06:00:00Z" }) }), env);
  const res = await get("/sitemap.xml");
  assert.match(res.headers.get("Content-Type"), /xml/);
  const xml = await res.text();
  for (const path of ["/", "/opportunities", "/how-it-works", "/faq", "/signup"]) assert.match(xml, new RegExp(`<loc>https://ahmadstrackr.me${path}</loc>`));
  assert.match(xml, /<lastmod>2026-10-13<\/lastmod>/);
});

test("website sign-ups are confirmed by opening their link; listed people already are", async () => {
  const resend = await fakeResend();
  try {
    const s = signupSite(resend);
    await s.admin("POST", "/api/admin/people", { people: [{ email: "me@x.com", owner: true }] });
    await s.call("POST", "/api/login", { body: { email: "new@x.com" } });
    const find = async (email) => (await s.admin("GET", "/api/admin/people")).data.people.find((p) => p.email === email);
    assert.equal((await find("me@x.com")).confirmed, true);
    const fresh = await find("new@x.com");
    assert.equal(fresh.confirmed, false, "not until they open the link");
    assert.match(resend.sent[0].text, /Open it once to confirm/);
    assert.equal(resend.sent[0].from, "Ahmad's Trackr <noreply@ahmadstrackr.me>");
    assert.equal(resend.sent[0].reply_to, "info@ahmadstrackr.me", "replies go to an inbox");
    await s.call("GET", "/api/me", { token: fresh.token });
    assert.equal((await find("new@x.com")).confirmed, true);
  } finally {
    await resend.close();
  }
});

test("the owner is told when the 6am run can't start", async () => {
  const p = await fakeProviders();
  try {
    const s = providerSite(p);
    await s.admin("POST", "/api/admin/people", { people: [{ email: "me@x.com", owner: true }] });
    await alertIfNotStarted(s.env, { started: true });
    await alertIfNotStarted(s.env, { started: false, reason: "not set up" });
    assert.equal(p.sent.length, 0);
    await alertIfNotStarted(s.env, { started: false, reason: "GitHub 401" });
    assert.equal(p.sent.length, 1);
    assert.equal(recipient(p.sent[0]), "me@x.com");
    assert.match(p.sent[0].body.textContent, /GitHub 401[\s\S]*DISPATCH_TOKEN/);
  } finally {
    await p.close();
  }
});

test("asking again within 2 minutes doesn't hold up the next email", async () => {
  const resend = await fakeResend();
  try {
    const s = signupSite(resend);
    await s.call("POST", "/api/login", { body: { email: "a@x.com" } });
    await s.call("POST", "/api/login", { body: { email: "a@x.com" } });
    assert.equal(resend.sent.length, 1);
    // Two minutes pass after the email that was sent.
    const old = new Date(Date.now() - 3 * 60_000).toISOString();
    await s.env.DB.prepare("UPDATE link_requests SET created_at = ?1 WHERE sent = 1").bind(old).run();
    await s.call("POST", "/api/login", { body: { email: "a@x.com" } });
    assert.equal(resend.sent.length, 2, "the skipped request doesn't block this one");
  } finally {
    await resend.close();
  }
});

test("tracked listings, closed ones included, for reminders", async () => {
  const { call, admin, me } = await setUp();
  await call("PUT", "/api/progress/trackr%3Aa", { token: me.token, body: { status: "interview", nextStep: "2026-11-20" } });
  await admin("POST", "/api/admin/listings/retire", { seenAt: "2099-01-01T00:00:00Z", sources: ["trackr"] });
  const { data } = await admin("GET", "/api/admin/listings/tracked");
  assert.deepEqual(Object.keys(data), ["trackr:a"]);
  assert.equal(data["trackr:a"].company, "Blackstone");
});

test("someone removed from the list and signed up again by anyone has to confirm again", async () => {
  const resend = await fakeResend();
  try {
    const s = signupSite(resend);
    await s.admin("POST", "/api/admin/people", { people: [{ email: "me@x.com", owner: true }, { email: "friend@x.com" }] });
    // Taken off the friends list: switched off.
    await s.admin("POST", "/api/admin/people", { people: [{ email: "me@x.com", owner: true }] });
    // A stranger types their address into the sign-up box.
    await s.call("POST", "/api/login", { body: { email: "friend@x.com" } });
    const friend = (await s.admin("GET", "/api/admin/people")).data.people.find((p) => p.email === "friend@x.com");
    assert.equal(friend.active, true);
    assert.equal(friend.confirmed, false, "no emails until they open the link themselves");
  } finally {
    await resend.close();
  }
});

test("settings: internships and placements are email types of their own", async () => {
  const { call, sam } = await setUp();
  const put = (body) => call("PUT", "/api/me/settings", { token: sam.token, body });
  assert.deepEqual((await put({ types: ["spring", "internships", "placements"] })).data.types, ["spring", "internships", "placements"]);
  assert.deepEqual((await put({ types: ["spring", "insight", "work", "events", "internships", "placements"] })).data.types, ["spring", "insight", "work", "events", "internships", "placements"]);
  assert.equal((await put({ types: ["graduate"] })).status, 400);
});

// The firm pages are drawn inside faq.html, the static pages' header and footer.
function firmSite() {
  const faq = readFileSync(new URL("../site/public/faq.html", import.meta.url), "utf8");
  const ASSETS = {
    fetch: async (req) => {
      const path = new URL(req.url ?? req).pathname;
      if (path === "/faq") return new Response(faq, { headers: { "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": "default-src 'self'" } });
      if (path === "/404.html") return new Response("<h1>Not found</h1>", { headers: { "Content-Type": "text/html" } });
      return new Response(SHELL, { headers: { "Content-Type": "text/html; charset=utf-8" } });
    },
  };
  const env = { DB: fakeD1(), ADMIN_TOKEN: "admin-secret", ASSETS };
  const get = (path) => worker.fetch(new Request(`https://ahmadstrackr.me${path}`, { redirect: "manual" }), env);
  const listings = (rows) => worker.fetch(new Request("https://ahmadstrackr.me/api/admin/listings", { method: "POST", headers: { Authorization: "Bearer admin-secret" }, body: JSON.stringify({ listings: rows, seenAt: "2026-10-13T06:00:00Z" }) }), env);
  return { env, get, listings };
}

const FIRM_LISTINGS = [
  { key: "trackr:gs1", company: "Goldman Sachs", title: "2027 Spring Programme", kind: "Spring week", deadline: "2099-11-25", url: "https://example.com/gs", details: "London" },
  { key: "workday:gs2", company: "Goldman Sachs", title: "2027 Summer Analyst", kind: "Summer internship", details: "Not open yet" },
  { key: "x:jpm", company: "JPMC", title: "Markets Spring Week", kind: "Spring week", deadline: "2099-12-01" },
  { key: "x:junk", company: "Summer Analyst", title: "Summer Analyst", kind: "Summer internship", deadline: "2099-12-10" },
  { key: "x:old", company: "Gone Ltd", title: "Closed", kind: "Spring week", deadline: "2020-01-01" },
  { key: "x:evil", company: "Evil <Co>", title: "</script><b>", kind: "Event", eventDate: "2099-01-01" },
];

test("a firm page offers \"Tell me when it opens\" on what isn't open yet, and \"Remind me before it closes\" on what is", async () => {
  const s = firmSite();
  await s.listings(FIRM_LISTINGS);
  const html = await (await s.get("/firms/goldman-sachs")).text();
  const follows = [...html.matchAll(/data-follow="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(follows.sort(), ["trackr:gs1", "workday:gs2"]);
  const button = (key) => html.match(new RegExp(`<a class="follow-toggle"[^>]*data-follow="${key}"[^>]*>[^<]+`))[0];
  assert.match(button("workday:gs2"), /follow=workday%3Ags2" rel="nofollow" data-follow="workday:gs2">Tell me when it opens$/, "the summer analyst role, not open yet");
  assert.match(button("trackr:gs1"), /follow=trackr%3Ags1&amp;closes=1" rel="nofollow" data-follow="trackr:gs1" data-closes>Remind me before it closes$/, "the open spring programme");
  assert.ok(html.includes('href="/signup?from=%2Ffirms%2Fgoldman-sachs&amp;follow=workday%3Ags2"'), "a sign-up link without JavaScript");
});

test("a firm page only offers a reminder that can still be sent: a closing date two days away or more", async () => {
  const { firmBody, firmsOf } = await import("../site/src/firms.js");
  const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  const offered = (listing) => /data-follow=/.test(firmBody(firmsOf([{ key: "k", company: "Goldman Sachs", title: "Spring Week", kind: "Spring week", ...listing }]).firms.get("goldman-sachs")));
  assert.deepEqual([0, 1, 2, 30].map((n) => offered({ deadline: day(n) })), [false, false, true, true], "the last reminder goes at 6pm the evening before");
  assert.equal(offered({}), true, "no closing date yet: reminded if it gets one");
  assert.equal(offered({ details: "Rolling" }), false, "rolling: there won't be one");
  assert.equal(offered({ kind: "Event", eventDate: day(9) }), false, "an event's own date isn't a closing date");
});

test("a firm page's HTML is the same whoever asks: who follows what, and their email setting, come only from /api/me/follows", async () => {
  const s = firmSite();
  await s.listings(FIRM_LISTINGS);
  const ask = (method, path, token, body) => worker.fetch(new Request(`https://ahmadstrackr.me${path}`, { method, headers: { Authorization: `Bearer ${token}`, Cookie: `token=${token}` }, body: body && JSON.stringify(body) }), s.env);
  const { people } = await (await ask("POST", "/api/admin/people", "admin-secret", { people: [{ email: "sam@x.com" }, { email: "kim@x.com" }] })).json();
  const [sam, kim] = people;
  assert.equal((await ask("PUT", "/api/progress/trackr%3Ags1", sam.token, { follow: true })).status, 200);
  assert.equal((await ask("PUT", "/api/me/emails", sam.token, { on: false })).status, 200);
  const visitor = await (await s.get("/firms/goldman-sachs")).text();
  for (const { token } of [sam, kim]) assert.equal(await (await ask("GET", "/firms/goldman-sachs", token)).text(), visitor);
  assert.doesNotMatch(visitor, /emails are off|We’ll remind you|aria-pressed="true"/);
  const mine = await ask("GET", "/api/me/follows", sam.token);
  assert.equal(mine.headers.get("Cache-Control"), "no-store");
  assert.deepEqual(await mine.json(), { follows: ["trackr:gs1"], emailsOff: true });
  assert.deepEqual(await (await ask("GET", "/api/me/follows", kim.token)).json(), { follows: [] });
});

test("a firm page's links to copies of other pages (the list searched for it, sign-up to follow something) are nofollow", async () => {
  const s = firmSite();
  await s.listings(FIRM_LISTINGS);
  const html = await (await s.get("/firms/goldman-sachs")).text();
  const links = [...html.matchAll(/<a [^>]*href="(\/(?:opportunities\?|signup\?)[^"]*)"[^>]*>/g)].map((m) => m[0]);
  assert.ok(links.length >= 2, "the list link and a follow link");
  for (const link of links) assert.match(link, /rel="nofollow"/, link);
});

test("each firm has a page: what's open first under its closing date, its tests and a sign-up", async () => {
  const s = firmSite();
  await s.listings(FIRM_LISTINGS);
  const res = await s.get("/firms/goldman-sachs");
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Content-Security-Policy"), "default-src 'self'", "keeps the security headers");
  const html = await res.text();
  assert.match(html, /<h1 id="page-title">Goldman Sachs spring weeks and internships \d{4}<\/h1>/);
  assert.match(html, /<title>Goldman Sachs spring weeks and internships \d{4}: dates and how to apply: Ahmad's Trackr<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/ahmadstrackr.me\/firms\/goldman-sachs">/);
  const description = /<meta name="description" content="([^"]*)">/.exec(html)[1];
  assert.ok(description.length <= 170, `short enough for search results: ${description.length}`);
  assert.match(html, /2 programmes listed, 1 taking applications now/);
  assert.match(html, /id="taking"[\s\S]*Closes<\/span> <span class="date-big">25 November 2099[\s\S]*2027 Spring Programme[\s\S]*id="later"[\s\S]*No date yet[\s\S]*2027 Summer Analyst/);
  assert.match(html, /What the application involves[\s\S]*HireVue/, "the firm's usual tests");
  assert.match(html, /href="\/signup"/);
  assert.match(html, /<footer class="foot">/, "the site's own footer");
  assert.match(html, /"@type":"BreadcrumbList"/);
});

/** A date `n` days from today. */
const inDays = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

test("a firm's programmes are grouped by where they stand, each once, with a floor each in its tower", async () => {
  const s = firmSite();
  const l = (key, rest) => ({ key: `t:${key}`, company: "Tower Co", title: `Programme ${key}`, kind: "Summer internship", url: `https://example.com/${key}`, ...rest });
  const opened = (n) => ({ opens: null, lastYear: inDays(n - 365) });
  await s.listings([
    l("later-a", { details: "Not open yet · · London, United Kingdom", opening: opened(60) }),
    l("rolling", { details: "Rolling deadline" }),
    l("far", { deadline: inDays(40), apply: { applyWith: "CV · Cover letter", then: "Online test → Interview", credit: "Steps from a site we read." } }),
    l("soon", { deadline: inDays(3) }),
    l("due", { details: "Not open yet", opening: opened(-30) }),
    l("checked", { details: "Not open yet", opening: opened(-30), checkedNotOpen: true }),
    ...Array.from({ length: 9 }, (_, i) => l(`undated-${i}`)),
  ]);
  const html = await (await s.get("/firms/tower-co")).text();
  const order = ["taking", "Programme soon", "Programme far", "Rolling", "Programme rolling", 'id="undated"', "Programme undated-0", 'id="due"', "Programme due", 'id="later"', "Later than last year", "Programme checked", "Likely", "Programme later-a"];
  const main = html.slice(html.indexOf('class="firm-main"'));
  const at = order.map((text) => main.indexOf(text));
  assert.ok(at.every((n, i) => n > (at[i - 1] ?? -1)), `in order: ${order.map((t, i) => `${t} ${at[i]}`).join(", ")}`);

  assert.match(html, /15 programmes listed, 3 taking applications now, 9 dates not confirmed\. Next closing date: /);
  assert.equal([...html.matchAll(/class="firm-row /g)].length, 15, "each programme once");
  assert.match(main, /Send CV, cover letter<\/li><li>Online test<\/li><li>Interview/, "what applying takes, in order");
  assert.match(main, /Steps from a site we read\./, "and where that's from");
  assert.match(main, /Summer internship\u00a0· London<\/p>/, "no empty details, and the country goes without saying");
  assert.match(main, /<summary>Show the other 3<\/summary>/, "a long list with no dates is folded");
  assert.equal([...main.matchAll(/not found a closing date|haven’t found a closing date/g)].length, 1, "said once, not on every line");

  // The tower: a floor each, lit as its line is, and every floor goes to that line.
  const lines = [...main.matchAll(/<li class="firm-row (is-\w+)[^"]*" id="([^"]+)"/g)].map((m) => `${m[2]} ${m[1]}`);
  const floors = [...html.matchAll(/<a class="floor (is-\w+)" href="#([^"]+)"/g)].map((m) => `${m[2]} ${m[1]}`);
  assert.deepEqual(floors.sort(), [...lines].sort());
  assert.deepEqual(lines.map((l) => l.split(" ")[1]), ["is-hot", "is-lit", "is-lit", ...Array(12).fill("is-dim")]);
  assert.doesNotMatch(html, /style=/, "nothing the security policy would block");
});

test("a firm's events are shown under their day, not as having no date", async () => {
  const s = firmSite();
  const event = (key, rest) => ({ key: `t:${key}`, company: "Event Co", title: `Evening ${key}`, kind: "Event", url: "https://example.com/e", ...rest });
  await s.listings([event("b", { eventDate: inDays(40) }), event("a", { eventDate: inDays(9) }), event("c", { eventDate: inDays(50), deadline: inDays(20) })]);
  const html = await (await s.get("/firms/event-co")).text();
  const said = (n) => new Date(`${inDays(n)}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
  const section = html.slice(html.indexOf('id="events"'));
  const at = ["Coming up", said(9), "in 9 days", "Evening a", said(40), "Evening b"].map((t) => section.indexOf(t));
  assert.ok(at.every((n, i) => n > (at[i - 1] ?? -1)), `under its own day, in order: ${at}`);
  assert.match(html, new RegExp(`Event on ${said(50)}`), "one with a closing date says its day too");
  assert.doesNotMatch(html, /not confirmed/);
  assert.equal([...html.matchAll(/<a class="floor /g)].length, 3);
});

test("a spring week with a start day but no closing date has no date to apply by, and isn't an event to turn up to", async () => {
  const s = firmSite();
  const week = (key, rest) => ({ key: `t:${key}`, company: "Week Co", title: `Spring ${key}`, kind: "Spring week", url: "https://example.com/w", eventDate: "2099-04-07", ...rest });
  await s.listings([week("a", { details: "London, 7–9 April 2099" }), week("b", { details: "Leeds" })]);
  const html = await (await s.get("/firms/week-co")).text();
  assert.match(html, /none taking applications yet, 2 dates not confirmed/);
  assert.doesNotMatch(html, /id="events"/);
  const undated = html.slice(html.indexOf('id="undated"'), html.indexOf("<aside"));
  assert.match(undated, /Spring a[\s\S]*?<p class="meta">Spring week\u00a0· London, 7–9 April 2099</, "its day is said once");
  assert.match(undated, /Spring b[\s\S]*?<p class="meta">Spring week on 7 April 2099\u00a0· Leeds</);
});

test("a firm page ends with more firms taking applications, its own kind first and never itself", async () => {
  const s = firmSite();
  const l = (company, tags, rest = {}) => ({ key: `t:${company}`, company, title: "Summer Analyst", kind: "Summer internship", deadline: "2099-01-10", tags, ...rest });
  await s.listings([l("First Bank", ["Bank"]), l("Second Bank", ["Bank"]), l("Third Bank", ["Bank"], { deadline: "2099-01-05" }), l("Shut Bank", ["Bank"], { deadline: undefined }), l("Some Fund", ["Hedge fund"])]);
  const like = async (slug) => {
    const html = await (await s.get(`/firms/${slug}`)).text();
    const part = html.slice(html.indexOf('class="firm-like"'));
    return [/id="like-title">([^<]*)/.exec(part)[1], [...part.matchAll(/<a href="\/firms\/([^"]+)">/g)].map((m) => m[1])];
  };
  assert.deepEqual(await like("first-bank"), ["Banks taking applications now", ["third-bank", "second-bank"]]);
  // The only one of its kind: firms with the same kind of programme.
  assert.deepEqual(await like("some-fund"), ["Other firms with internships open", ["third-bank", "first-bank", "second-bank"]]);
});

test("other spellings of a firm go to its one page; job titles and unknown firms get no page", async () => {
  const s = firmSite();
  await s.listings(FIRM_LISTINGS);
  const jpmc = await s.get("/firms/jpmc?l=x%3Ajpm");
  assert.equal(jpmc.status, 301);
  assert.equal(jpmc.headers.get("Location"), "https://ahmadstrackr.me/firms/jp-morgan?l=x%3Ajpm", "keeps the shared listing");
  assert.match(await (await s.get("/firms/jp-morgan")).text(), /Markets Spring Week/);
  assert.equal((await s.get("/firms/summer-analyst")).status, 404);
  assert.equal((await s.get("/firms/never-listed")).status, 404, "never listed and not a researched firm");
  assert.equal((await s.get("/firms/nobody-at-all")).status, 404);
  // A researched firm with nothing listed still has a page, saying when to look out.
  const quiet = await s.get("/firms/morgan-stanley");
  assert.equal(quiet.status, 200);
  const quietHtml = await quiet.text();
  assert.match(quietHtml, /Nothing from Morgan Stanley is listed right now/);
  assert.match(quietHtml, /<meta name="robots" content="noindex, follow">/, "an empty page isn't put in search results");
  assert.doesNotMatch(await (await s.get("/firms/goldman-sachs")).text(), /noindex/);
});

test("a firm keeps its page after its last listing closes, so a link someone has still works", async () => {
  const s = firmSite();
  await s.listings(FIRM_LISTINGS);
  const gone = await s.get("/firms/gone");
  assert.equal(gone.status, 200, "Gone Ltd's only listing closed in 2020");
  const html = await gone.text();
  assert.match(html, /Nothing from Gone is listed right now/);
  assert.match(html, /<link rel="canonical" href="https:\/\/ahmadstrackr.me\/firms\/gone">/);
  assert.doesNotMatch(html, /Closed/, "the closed listing isn't shown");
  assert.match(html, /<meta name="robots" content="noindex, follow">/, "but not in search results while it's empty");
  assert.doesNotMatch(await (await s.get("/sitemap.xml")).text(), /\/firms\/gone</, "nor in the sitemap");
  assert.match(await (await s.get("/firms")).text(), /href="\/firms\/gone"/, "still in the A to Z");
  const spelled = await s.get("/firms/gone-ltd");
  assert.equal(spelled.status, 301, "the spelling it was listed under still goes to its page");
  assert.equal(spelled.headers.get("Location"), "https://ahmadstrackr.me/firms/gone");
});

test("a share link shows that listing first, and the link preview names it", async () => {
  const s = firmSite();
  await s.listings(FIRM_LISTINGS);
  const html = await (await s.get("/firms/goldman-sachs?l=trackr%3Ags1")).text();
  assert.match(html, /<meta property="og:title" content="Goldman Sachs: 2027 Spring Programme">/);
  assert.match(html, /<meta property="og:description" content="Spring week · Closes 25 Nov 2099\./);
  assert.match(html, /<link rel="canonical" href="https:\/\/ahmadstrackr.me\/firms\/goldman-sachs">/, "one address for search engines");
  assert.ok(html.indexOf("Shared with you") < html.indexOf('id="taking"'), "shown first");
  assert.match(html, /data-share="\/firms\/goldman-sachs\?l=trackr%3Ags1"/);
});

test("/firms lists every firm A to Z, and the sitemap has the pages with something listed", async () => {
  const s = firmSite();
  await s.listings(FIRM_LISTINGS);
  const html = await (await s.get("/firms")).text();
  assert.match(html, /<h1 id="page-title">Every firm, A to Z\.<\/h1>/);
  assert.match(html, /<a href="\/firms\/goldman-sachs">Goldman Sachs<\/a> <span class="az-note is-open">1 open<\/span>/);
  assert.match(html, /<a href="\/firms\/evil-co">Evil &lt;Co&gt;<\/a>/, "names are escaped");
  assert.doesNotMatch(html, /<\/script><b>/);
  assert.doesNotMatch(html, /Summer Analyst<\/a>/);
  const xml = await (await s.get("/sitemap.xml")).text();
  for (const path of ["/firms", "/firms/goldman-sachs", "/firms/jp-morgan"]) assert.match(xml, new RegExp(`<loc>https://ahmadstrackr.me${path}</loc>`));
  assert.doesNotMatch(xml, /\/firms\/jpmc</);
  assert.doesNotMatch(xml, /\/firms\/morgan-stanley</, "nothing listed: not in the sitemap");
  assert.match(html, /href="\/firms\/morgan-stanley"/, "but still in the A to Z");
});

test("/firms: who's taking applications comes first, soonest to close leading, each firm drawn as its tower", async () => {
  const { firmsIndexBody, firmsOf } = await import("../site/src/firms.js");
  const inDays = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  const now = inDays(0);
  const l = (company, n, deadline) => ({ key: `trackr:${company}${n}`, company, title: `Spring Week ${n}`, kind: "Spring week", url: "https://x.example/", deadline });
  const later = (company, n) => ({ ...l(company, n, null), opening: { opens: inDays(20) } });
  const many = Array.from({ length: 12 }, (_, i) => l(`Firm ${String.fromCharCode(65 + i)}`, 1, inDays(60)));
  const { firms } = firmsOf([l("Later Close", 1, inDays(70)), l("Soon Co", 1, inDays(2)), l("Soon Co", 2, inDays(40)), later("Soon Co", 3), later("Shut Co", 1), l("Today Co", 1, now), ...many]);
  const html = firmsIndexBody(firms, { now, year: 2027 });
  const cards = [...html.matchAll(/<li( hidden)?><a href="\/firms\/([^"]+)">.*?<span class="open-when([^"]*)">([^<]*)<\/span><span class="open-n">([^<]*)</g)].map((m) => [m[2], !m[1], m[3].trim(), m[4], m[5]]);
  assert.deepEqual(cards.slice(0, 3), [
    ["today-co", true, "is-soon", "Closes today", "1 open"],
    ["soon-co", true, "is-soon", "Closes in 2 days", "2 open"],
    ["firm-a", true, "", `Closes ${new Date(inDays(60)).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })}`, "1 open"],
  ]);
  assert.equal(cards.length, 15);
  assert.equal(cards.filter((c) => c[1]).length, 12, "the rest wait behind the button");
  assert.match(html, /id="open-more" hidden>Show all 15 firms</);
  assert.ok(!cards.some(([slug]) => slug === "shut-co"));
  // Soon Co: a red floor at the bottom, an amber one, then a dark one on top.
  assert.match(html, /<svg class="floors" width="14" height="11" viewBox="0 0 14 11" aria-hidden="true"><path class="f2" d="M0 8h14v3H0z"\/><path class="f1" d="M0 4h14v3H0z"\/><path class="f0" d="M0 0h14v3H0z"\/><\/svg><a href="\/firms\/soon-co">/);
  assert.match(html, /<a href="\/firms\/shut-co">Shut Co<\/a> <span class="visually-hidden">Opening later<\/span>/, "said to screen readers, drawn for everyone else");
});

test("a job board's number or \"Unknown company\" stays listed but gets no firm page, sitemap entry or link to one", async () => {
  const s = firmSite();
  await s.listings([
    ...FIRM_LISTINGS,
    { key: "targetjobs:job-259671", company: "3173", title: "Payroll & Treasury Placement", kind: "Placement", url: "https://3173.pinpointhq.com/postings/10de0eb1-b9a4-4ca0-bac8-0d7dac53118f", details: "Belfast" },
    { key: "targetjobs:event-1", company: "Unknown company", title: "Insight Evening", kind: "Event", eventDate: "2099-01-01" },
  ]);
  assert.equal((await s.get("/firms/3173")).status, 404);
  assert.equal((await s.get("/firms/unknown-company")).status, 404);
  const az = await (await s.get("/firms")).text();
  assert.match(az, /href="\/firms\/goldman-sachs"/);
  assert.doesNotMatch(az, /href="\/firms\/(3173|unknown-company)"/);
  const xml = await (await s.get("/sitemap.xml")).text();
  assert.match(xml, /<loc>https:\/\/ahmadstrackr.me\/firms\/goldman-sachs<\/loc>/);
  assert.doesNotMatch(xml, /\/firms\/(3173|unknown-company)</);
  // Still in the list, under the name it came with, just not linked to a firm page.
  const list = await (await s.get("/opportunities")).text();
  assert.match(list, /<li><strong>3173<\/strong>: <a href="https:\/\/3173\.pinpointhq\.com\/postings\/10de0eb1-b9a4-4ca0-bac8-0d7dac53118f"/);
  assert.match(list, /<li><a href="\/firms\/goldman-sachs"><strong>Goldman Sachs<\/strong><\/a>/);
  assert.doesNotMatch(list, /href="\/firms\/(3173|unknown-company)"/);
  // The app's cards and share links agree: no link for these, a link for a firm whose name has digits in it.
  assert.equal(firmPath("3173"), null);
  assert.equal(firmPath("Unknown company", "targetjobs:event-1"), null);
  assert.equal(firmPath("10de0eb1-b9a4-4ca0-bac8-0d7dac53118f"), null);
  assert.equal(firmPath("3i Group"), "/firms/3i-group");
});

test("a company name that's really a job title stays listed but gets no link to a firm page, from the app or the plain HTML", async () => {
  const s = firmSite();
  await s.listings(FIRM_LISTINGS);
  assert.equal((await s.get("/firms/summer-analyst")).status, 404);
  for (const path of ["/", "/opportunities"]) {
    const list = await (await s.get(path)).text();
    assert.match(list, /<li><strong>Summer Analyst<\/strong>: Summer Analyst/, `${path}: still listed`);
    assert.match(list, /<li><a href="\/firms\/goldman-sachs"><strong>Goldman Sachs<\/strong><\/a>/, `${path}: a real firm is still linked`);
    assert.doesNotMatch(list, /href="\/firms\/summer-analyst"/, `${path}: no link to a page that isn't there`);
  }
  // The app's firm link and Share button (Card.jsx) and Browse's firm link agree.
  assert.equal(firmPath("Summer Analyst"), null);
  assert.equal(firmPath("Summer Analyst", "x:junk"), null);
  assert.equal(firmPath("Seasonal/Off-cycle Internship"), null);
  assert.equal(firmPath("Goldman Sachs", "trackr:gs1"), "/firms/goldman-sachs?l=trackr%3Ags1");
});

test("every researched firm's name names a firm, so its listings are on its page and the app links to it", () => {
  for (const f of FIRMS) {
    assert.ok(namesAFirm(f.name), `${f.name} looks like a job title or an ID: its listings would get no page`);
    assert.equal(firmPath(f.name), `/firms/${slugOf(f.name)}`);
  }
});

/** Who a faked provider was asked to send to, whichever API's shape. */
const recipient = ({ body }) => body.to?.[0]?.email ?? body.to?.[0] ?? body.Destination.ToAddresses[0];

// The site with all three providers faked (test/helpers/fake-mail.js).
function providerSite(p, extra = {}) {
  const { MAIL_DOMAIN, ...keys } = p.env();
  return signupSite({ url: p.url }, { ...keys, MAIL_DOMAIN, ...extra });
}

test("sign-in emails go Resend, then Brevo, then SES, each only when the one before is full or down", async () => {
  const p = await fakeProviders({ resend: [QUOTA.resend, { status: 500, body: "down" }], brevo: [QUOTA.brevo] });
  try {
    const s = providerSite(p);
    const login = (email) => s.call("POST", "/api/login", { body: { email }, ip: email });
    assert.equal((await login("a@gmail.com")).status, 200);
    assert.equal((await login("b@gmail.com")).status, 200);
    assert.equal((await login("c@gmail.com")).status, 200);
    // a: Resend full → Brevo full → SES. b: Resend down → Brevo. c: Resend.
    assert.deepEqual(p.sent.map((x) => `${x.via}:${recipient(x)}`), [
      "resend:a@gmail.com",
      "brevo:a@gmail.com",
      "ses:a@gmail.com",
      "resend:b@gmail.com",
      "brevo:b@gmail.com",
      "resend:c@gmail.com",
    ]);
    const { requests } = (await s.admin("GET", "/api/admin/link-requests")).data;
    assert.deepEqual(requests.map((r) => r.via), ["resend", "brevo", "ses"]);
    assert.match(requests[2].detail, /^SES id ses_1; Resend failed first: Resend 429: .*daily_quota_exceeded.*; Brevo failed first: Brevo 402/);
  } finally {
    await p.close();
  }
});

test("when every provider fails, the sign-up page gets a clear message, and trying again later works", async () => {
  const p = await fakeProviders({ resend: [QUOTA.resend], brevo: [QUOTA.brevo], ses: [QUOTA.ses] });
  try {
    const s = providerSite(p);
    const r = await s.call("POST", "/api/login", { body: { email: "a@gmail.com" } });
    assert.equal(r.status, 503);
    assert.equal(r.data.error, "We couldn't send your link right now. Try again in a few minutes.");
    const [failed] = (await s.admin("GET", "/api/admin/link-requests")).data.requests;
    assert.equal(failed.outcome, "not sent");
    assert.match(failed.detail, /Resend 429.*; Brevo 402.*; SES 400/);
    // A failed send doesn't count towards the 2-minute limit.
    assert.equal((await s.call("POST", "/api/login", { body: { email: "a@gmail.com" } })).status, 200);
  } finally {
    await p.close();
  }
});

test("an address a provider refuses isn't tried elsewhere, and the person is asked to check it", async () => {
  const p = await fakeProviders({ resend: [{ status: 422, body: '{"name":"validation_error","message":"Invalid `to` field."}' }] });
  try {
    const r = await providerSite(p).call("POST", "/api/login", { body: { email: "a@gmail.con" } });
    assert.equal(r.status, 400);
    assert.match(r.data.error, /couldn't send to that address/);
    assert.equal(p.sent.length, 1, "only Resend was asked");
  } finally {
    await p.close();
  }
});

test("the email test sends through each provider, and the overflow, to the owner, without counting as a sign-up", async () => {
  const p = await fakeProviders();
  try {
    const s = providerSite(p, { SES_ENABLED: "" });
    await s.admin("POST", "/api/admin/people", { people: [{ email: "owner@icloud.com", owner: true }] });
    const test = (body) => s.admin("POST", "/api/admin/test-email", body);
    assert.equal((await s.call("POST", "/api/admin/test-email", { body: { route: "resend" } })).status, 401, "admin only");

    const viaResend = (await test({ route: "resend" })).data;
    assert.deepEqual([viaResend.ok, viaResend.via, viaResend.to, viaResend.detail], [true, "resend", "owner@icloud.com", "Resend id re_1"]);
    assert.equal(p.sent[0].body.subject, "[Test] Your Ahmad's Trackr link (resend)");
    assert.doesNotMatch(p.sent[0].body.html + p.sent[0].body.text, /#t=/, "no one's personal link");
    assert.equal((await test({ route: "brevo" })).data.via, "brevo");
    // SES works for a test before SES_ENABLED is on.
    assert.equal((await test({ route: "ses" })).data.via, "ses");
    const overflow = (await test({ route: "overflow", to: "Me@Exeter.ac.uk" })).data;
    assert.deepEqual([overflow.via, overflow.to], ["brevo", "me@exeter.ac.uk"]);
    assert.match(overflow.detail, /^Brevo id <br_1@brevo>; Resend failed first: Resend 429: daily_quota_exceeded \(pretend/);
    assert.deepEqual(p.sent.map((x) => x.via), ["resend", "brevo", "ses", "brevo"], "Resend isn't asked in the overflow");
    assert.equal((await s.admin("GET", "/api/admin/link-requests")).data.requests.length, 0);
  } finally {
    await p.close();
  }
  // A provider that isn't set up says so rather than erroring.
  const s = signupSite({ url: "http://127.0.0.1:1" });
  const r = (await s.admin("POST", "/api/admin/test-email", { route: "brevo", to: "a@b.com" })).data;
  assert.deepEqual([r.ok, r.error], [false, "Brevo isn't set up"]);
});

test("each sign-in email records how it went, and what Resend says became of it, for tracing one that never arrived", async () => {
  const p = await fakeProviders({}, { lastEvent: "bounced" });
  try {
    const s = providerSite(p);
    await s.call("POST", "/api/login", { body: { email: "a@exeter.ac.uk" } });
    await s.call("POST", "/api/login", { body: { email: "a@exeter.ac.uk" } }); // too soon: not sent again
    assert.equal((await s.call("GET", "/api/admin/link-requests")).status, 401, "admin only");
    const { data } = await s.admin("GET", "/api/admin/link-requests");
    assert.deepEqual(
      data.requests.map(({ email, outcome, via, detail, delivery }) => ({ email, outcome, via, detail, delivery })),
      [
        { email: "a@exeter.ac.uk", outcome: "not sent", via: null, detail: "Not sent again: one went to this address in the last 2 minutes", delivery: null },
        { email: "a@exeter.ac.uk", outcome: "sent", via: "resend", detail: "Resend id re_1", delivery: "bounced" },
      ],
    );
  } finally {
    await p.close();
  }
  // A Resend key that can only send: the list says delivery isn't known, rather than failing.
  const sendOnly = await fakeProviders({}, { readStatus: 401 });
  try {
    const s = providerSite(sendOnly);
    await s.call("POST", "/api/login", { body: { email: "d@gmail.com" } });
    const [r] = (await s.admin("GET", "/api/admin/link-requests")).data.requests;
    assert.equal(r.delivery, "unknown (the Resend key can only send)");
  } finally {
    await sendOnly.close();
  }
});

test("on a busy day, once Resend, Brevo and SES are all full, the iCloud mailbox sends the sign-in link", async () => {
  const p = await fakeProviders({ resend: [QUOTA.resend], brevo: [QUOTA.brevo], ses: [QUOTA.ses] });
  try {
    const smtp = fakeSmtp();
    const s = providerSite(p, { SMTP_HOST: "smtp.mail.me.com", SMTP_PORT: "587", SMTP_USER: "me@icloud.com", SMTP_PASS: "app-pass", SMTP_CONNECT: smtp.connect });
    assert.equal((await s.call("POST", "/api/login", { body: { email: "a@gmail.com" } })).status, 200);
    assert.ok(smtp.log.includes("RCPT TO:<a@gmail.com>"), smtp.log.join("\n"));
    const [r] = (await s.admin("GET", "/api/admin/link-requests")).data.requests;
    assert.equal(r.via, "smtp");
    // The email test can check the mailbox on its own.
    await s.admin("POST", "/api/admin/people", { people: [{ email: "owner@icloud.com", owner: true }] });
    assert.equal((await s.admin("POST", "/api/admin/test-email", { route: "smtp" })).data.via, "smtp");
  } finally {
    await p.close();
  }
});

test("with only Brevo (no Resend), sign-ups still work", async () => {
  const p = await fakeProviders();
  try {
    const { status } = await providerSite(p, { RESEND_API_KEY: "" }).call("POST", "/api/login", { body: { email: "friend@gmail.com" } });
    assert.equal(status, 200);
    assert.deepEqual(p.sent.map((x) => x.via), ["brevo"]);
  } finally {
    await p.close();
  }
});

test("new sign-ups start on weekly emails; signing in again doesn't change anyone's choice", async () => {
  const p = await fakeProviders();
  try {
    const s = providerSite(p);
    await s.admin("POST", "/api/admin/people", { people: [{ email: "me@x.com", owner: true }, { email: "old@x.com" }] });
    // An existing person who chose daily keeps it.
    const old = (await s.admin("GET", "/api/admin/people")).data.people.find((x) => x.email === "old@x.com");
    await s.call("PUT", "/api/me/settings", { token: old.token, body: { frequency: "daily" } });
    for (const email of ["new@gmail.com", "old@x.com"]) await s.call("POST", "/api/login", { body: { email }, ip: email });
    const people = (await s.admin("GET", "/api/admin/people")).data.people;
    const freq = (email) => people.find((x) => x.email === email).frequency;
    assert.deepEqual([freq("me@x.com"), freq("old@x.com"), freq("new@gmail.com")], ["daily", "daily", "weekly"]);
  } finally {
    await p.close();
  }
});

test("the queries every page runs use an index, not a read of every listing ever seen", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const { readdirSync, readFileSync: read } = await import("node:fs");
  const db = new DatabaseSync(":memory:");
  const dir = new URL("../site/migrations/", import.meta.url);
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) db.exec(read(new URL(f, dir), "utf8"));
  const plan = (sql) => {
    const stmt = db.prepare(`EXPLAIN QUERY PLAN ${sql}`);
    return (sql.includes("?") ? stmt.all(1) : stmt.all()).map((r) => r.detail).join(" | ");
  };
  const hot = [
    "SELECT key, data, first_seen, last_seen, active FROM listings WHERE active = 1",
    "SELECT MIN(first_seen) AS at FROM listings",
    "SELECT MAX(last_seen) AS at FROM listings",
  ];
  for (const sql of hot) assert.doesNotMatch(plan(sql), /SCAN listings(?! USING)/, `${sql}\n${plan(sql)}`);
  const worker = read(new URL("../site/src/worker.js", import.meta.url), "utf8");
  // The closed listings you're tracking (the open ones come from the snapshot).
  const closed = /`(SELECT key, data, first_seen, last_seen, active FROM listings\s+WHERE \+active = 0 AND key IN[\s\S]*?)`/.exec(worker)[1];
  assert.match(plan(closed.replace(/\?1/g, "?")), /SEARCH listings USING INDEX \S+ \(key=\?\)/, "each looked up by its key, not every closed listing read");
});

test("no page, and no tracker, reads every listing there is or has been, even from a worker that has just started", async () => {
  // On 23 December 2026 two of these did, and the day's free allowance of rows ran out by 9pm.
  const { env, listings } = firmSite();
  await listings(FIRM_LISTINGS);
  const { people } = await (await worker.fetch(new Request("https://ahmadstrackr.me/api/admin/people", { method: "POST", headers: { Authorization: `Bearer ${env.ADMIN_TOKEN}` }, body: JSON.stringify({ people: [{ email: "sam@example.com" }] }) }), env)).json();
  const { prepare } = env.DB;
  for (const path of ["/", "/opportunities", "/city", "/firms", "/firms/goldman-sachs", "/closing", "/sitemap.xml", "/signup", "/api/demo", "/api/me"]) {
    const asked = [];
    env.DB.prepare = (sql) => (asked.push(sql), prepare.call(env.DB, sql));
    const fresh = await import(`../site/src/worker.js?cold=${Math.random()}`);
    const res = await fresh.default.fetch(new Request(`https://ahmadstrackr.me${path}`, { headers: path === "/api/me" ? { Authorization: `Bearer ${people[0].token}` } : {} }), env);
    env.DB.prepare = prepare;
    assert.equal(res.status, 200, path);
    assert.ok(asked.length, path);
    for (const sql of asked.filter((q) => /\blistings\b/.test(q))) {
      const plan = (await env.DB.prepare(`EXPLAIN QUERY PLAN ${sql}`).bind(...Array(new Set(sql.match(/\?\d+/g)).size).fill(1)).all()).results.map((r) => r.detail).join(" | ");
      // One end of an index (MIN, MAX) is a row; a scan, or everything open or closed, is all of them.
      if (/^SELECT (MIN|MAX)\(\w+\) AS \w+ FROM listings$/.test(sql)) continue;
      assert.doesNotMatch(plan, /SCAN (listings|l)\b|listings_by_active/, `${path}: ${sql}\n${plan}`);
    }
  }
});

test("a firm keeps its page for good, though the list of firms is carried from one snapshot to the next", async () => {
  const { env, get, listings } = firmSite();
  await listings(FIRM_LISTINGS);
  const companies = async () => JSON.parse((await env.DB.prepare("SELECT data FROM snapshot WHERE part = 0").first()).data).companies;
  assert.ok((await companies()).includes("Gone Ltd"), "closed long ago");
  await listings([{ key: "trackr:new", company: "Newcomer", title: "Spring Week", kind: "Spring week", deadline: "2099-01-01" }]);
  await listings([{ key: "trackr:new", company: "Newcomer", title: "Spring Week", kind: "Spring week", deadline: "2020-01-01" }]);
  const now = await companies();
  assert.ok(now.includes("Gone Ltd") && now.includes("Newcomer"));
  assert.equal(new Set(now).size, now.length, "each once");
  assert.equal((await get("/firms/newcomer")).status, 200);
});

test("if the database can't be read, visitors get the last good copy of a page, not an error, and never someone's calendar", async () => {
  const store = new Map();
  globalThis.caches = { default: { match: async (req) => store.get(req.url)?.clone(), put: async (req, res) => void store.set(req.url, res) } };
  try {
    const { env, get, listings } = firmSite();
    env.VERSION = { id: "v1" };
    await listings(FIRM_LISTINGS);
    const good = {};
    for (const path of ["/", "/firms/goldman-sachs", "/closing"]) good[path] = await (await get(path)).text();
    const { prepare } = env.DB;
    env.DB.prepare = () => { const no = () => Promise.reject(new Error("D1 is over its daily limit")); const s = { all: no, first: no, run: no, bind: () => s }; return s; };
    const fresh = await import(`../site/src/worker.js?down=${Math.random()}`);
    const visit = (path) => fresh.default.fetch(new Request(`https://ahmadstrackr.me${path}`), env);
    for (const path of Object.keys(good)) {
      const res = await visit(path);
      assert.equal(res.status, 200, path);
      assert.equal(res.headers.get("Cache-Control"), "no-store", "the next visit asks again");
      assert.equal(await res.text(), good[path], path);
    }
    assert.match(await (await visit("/firms/goldman-sachs?ref=li-post")).text(), /href="\/firms\?ref=li-post"/, "with this visit's own code on its links");
    // A page nobody has opened yet has no copy to give; and another deploy's isn't used, as its scripts are gone.
    await assert.rejects(async () => { const r = await visit("/firms/barclays"); if (r.status >= 500) throw new Error("no copy"); });
    env.VERSION = { id: "v2" };
    await assert.rejects(async () => { const r = await visit("/closing"); if (r.status >= 500) throw new Error("no copy"); });
    // Back again: the page itself.
    env.VERSION = { id: "v1" };
    env.DB.prepare = prepare;
    assert.notEqual((await visit("/closing")).headers.get("Cache-Control"), "no-store");
    assert.ok(![...store.keys()].some((k) => k.includes("/cal/") && k.includes(".last")));
  } finally {
    delete globalThis.caches;
  }
});

test("the open listings are saved ready-made on every upload, and pages, trackers and feeds read that copy", async () => {
  const { call, admin, me, env } = await setUp();
  const rows = async () => (await env.DB.prepare("SELECT COUNT(*) AS n FROM snapshot").first()).n;
  assert.ok((await rows()) >= 1, "written by the upload");
  // Changed behind the snapshot's back: pages keep showing the saved copy...
  await env.DB.prepare("UPDATE listings SET active = 0 WHERE key = 'trackr:a'").run();
  assert.ok((await call("GET", "/api/demo")).data.listings.some((l) => l.key === "trackr:a"), "read from the snapshot");
  assert.ok((await call("GET", "/api/me", { token: me.token })).data.listings.some((l) => l.key === "trackr:a"));
  // ...until the next upload saves a new one.
  await admin("POST", "/api/admin/listings", { listings: [LISTINGS[1]], seenAt: "2026-10-14T06:00:00Z" });
  assert.deepEqual((await call("GET", "/api/demo")).data.listings.map((l) => l.key), ["higherin:b"]);
});

test("a big snapshot is split across rows and read back whole, emoji and all", async () => {
  const { admin, call, env } = await setUp();
  // About 1.3MB of listings: more than one 400,000-character row.
  const many = Array.from({ length: 1300 }, (_, i) => ({ key: `big:${i}`, company: `Firm ${i} 🚀`, title: `Spring Week ${i} ${"x".repeat(900)}`, kind: "Spring week", deadline: "2099-01-01" }));
  // Sent in two halves (an upload is at most 1MB), seen at the same time.
  for (const half of [many.slice(0, 650), many.slice(650)]) {
    const { status } = await admin("POST", "/api/admin/listings", { listings: half, seenAt: "2026-10-13T06:00:00Z" });
    assert.equal(status, 200);
  }
  assert.ok((await env.DB.prepare("SELECT COUNT(*) AS n FROM snapshot").first()).n >= 3);
  const { data } = await call("GET", "/api/demo");
  const big = data.listings.filter((l) => l.key.startsWith("big:"));
  assert.equal(big.length, 1300);
  assert.ok(big.some((l) => l.company === "Firm 1299 🚀"));
  assert.ok(big.every((l) => /^Firm \d+ 🚀$/.test(l.company)), "no emoji split between rows");
});

test("a listing written out as text is the same listing the app got before, field for field", () => {
  const rows = [
    { key: "trackr:a", data: JSON.stringify({ company: "Blackstone", title: "Spring \"Insight\" </script>", kind: "Spring week", apply: { practice: [{ label: "x" }] } }), first_seen: "2026-10-13T06:00:00Z", active: 1 },
    { key: "x:empty", data: "{}", first_seen: "2026-10-14T06:00:00Z", active: 0 },
    // A key or flag inside the data is overridden by the row's own, as before.
    { key: "x:own", data: JSON.stringify({ key: "wrong", active: false, company: "Zürich 🚀" }), first_seen: "2026-10-15T06:00:00Z", active: 1 },
  ];
  for (const row of rows) assert.deepEqual(JSON.parse(listingText(row)), listingRow(row), row.key);
});

test("a snapshot in the older format is made again, not misread", async () => {
  const { env, call } = await setUp();
  await env.DB.batch([env.DB.prepare("DELETE FROM snapshot"), env.DB.prepare("INSERT INTO snapshot (part, data) VALUES (0, ?1)").bind(JSON.stringify({ statuses: [], firstUpload: null, listings: [] }))]);
  // A fresh worker's memory (this one remembers the copy it just made).
  const fresh = await import(`../site/src/worker.js?fresh=${Date.now()}`);
  const res = await fresh.default.fetch(new Request("https://tracker.test/api/demo"), env);
  const data = await res.json();
  assert.deepEqual(data.listings.map((l) => l.key).sort(), ["higherin:b", "trackr:a"]);
  assert.equal(JSON.parse((await env.DB.prepare("SELECT data FROM snapshot WHERE part = 0").first()).data).v, 5);
});

test("every 5 minutes a worker checks the snapshot's stamp: the same listings are kept, changed ones read again", async (t) => {
  const { env, call } = await setUp();
  const asked = [];
  const prepare = env.DB.prepare;
  env.DB.prepare = (sql) => (asked.push(sql), prepare.call(env.DB, sql));
  const keys = async () => (await call("GET", "/api/demo")).data.listings.map((l) => l.key).sort();
  assert.deepEqual(await keys(), ["higherin:b", "trackr:a"]);
  let now = Date.now();
  t.mock.method(Date, "now", () => now);

  // Six minutes on, nothing has changed: one small row is read, not the listings.
  now += 6 * 60_000;
  asked.length = 0;
  assert.deepEqual(await keys(), ["higherin:b", "trackr:a"]);
  assert.deepEqual(asked, ["SELECT data FROM snapshot WHERE part = 0"]);

  // Another worker saves new listings: the next check reads them.
  const other = await import(`../site/src/worker.js?other=${Math.random()}`);
  const upload = await other.default.fetch(
    new Request("https://tracker.test/api/admin/listings", { method: "POST", headers: { Authorization: "Bearer admin-secret" }, body: JSON.stringify({ listings: [{ ...LISTINGS[0], key: "trackr:new" }], seenAt: "2026-10-14T06:00:00Z" }) }),
    env,
  );
  assert.equal(upload.status, 200);
  now += 6 * 60_000;
  asked.length = 0;
  assert.ok((await keys()).includes("trackr:new"));
  assert.ok(asked.some((sql) => /ORDER BY part/.test(sql)), "the listings themselves are read again");
});

test("public pages are kept in Cloudflare's cache: a second visit doesn't run the page, and browsers still revalidate", async () => {
  const store = new Map();
  globalThis.caches = {
    default: {
      match: async (req) => store.get(req.url)?.clone() ?? undefined,
      put: async (req, res) => void store.set(req.url, res),
      delete: async (req) => store.delete(req.url),
    },
  };
  try {
    const { env, get, listings } = firmSite();
    env.VERSION = { id: "v1" };
    await listings(FIRM_LISTINGS);
    const first = await get("/firms/goldman-sachs");
    assert.equal(first.status, 200);
    const html = await first.text();
    // (The last good copy, for when the database is down, is the other one: see its own test.)
    const pages = () => [...store.keys()].filter((k) => !k.endsWith(".last"));
    const kept = pages();
    assert.equal(kept.length, 1);
    // Filed under the deploy, the listings' stamp and the day.
    assert.match(kept[0], /^https:\/\/ahmadstrackr\.me\/firms\/goldman-sachs\?_edge=v1\.[0-9a-f-]{36}\.\d{4}-\d{2}-\d{2}\.\d{4}-\d{2}-\d{2}$/);
    assert.equal(store.get(kept[0]).headers.get("Cache-Control"), "public, max-age=3600");
    // The second visit comes from the cache: the database isn't asked at all.
    const prepare = env.DB.prepare;
    let asked = 0;
    env.DB.prepare = (...a) => (asked++, prepare.apply(env.DB, a));
    const second = await get("/firms/goldman-sachs");
    assert.equal(asked, 0);
    assert.equal(await second.text(), html);
    assert.equal(second.headers.get("Cache-Control"), "public, max-age=0, must-revalidate", "browsers are told what the page says");
    assert.equal(second.headers.get("X-Browser-Cache"), null);
    env.DB.prepare = prepare;

    // New listings: the page is made afresh straight away, not an hour later.
    await listings([...FIRM_LISTINGS, { ...FIRM_LISTINGS[0], key: "trackr:gs-new", title: "Brand New Programme" }]);
    const third = await (await get("/firms/goldman-sachs")).text();
    assert.ok(third.includes("Brand New Programme"));
    assert.equal(pages().length, 2);
    // A new deploy: the same.
    env.VERSION = { id: "v2" };
    await get("/firms/goldman-sachs");
    assert.equal(pages().length, 3);
  } finally {
    delete globalThis.caches;
  }
});

test("a front page made without its listings (the database failing) isn't kept in the cache", async () => {
  const store = new Map();
  globalThis.caches = { default: { match: async (req) => store.get(req.url)?.clone(), put: async (req, res) => void store.set(req.url, res) } };
  try {
    const { env, get, listings } = firmSite();
    await listings(FIRM_LISTINGS);
    const prepare = env.DB.prepare;
    // Row 0 (the stamp) still reads; the listings themselves don't.
    env.DB.prepare = (sql) => (/ORDER BY part/.test(sql) ? { all: () => Promise.reject(new Error("D1 is over its limit")) } : prepare.call(env.DB, sql));
    // A fresh worker, with nothing in memory but the same (failing) database.
    const fresh = await import(`../site/src/worker.js?degraded=${Math.random()}`);
    const res = await fresh.default.fetch(new Request("https://ahmadstrackr.me/"), env);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("Cache-Control"), "no-store");
    assert.ok(![...store.keys()].some((k) => new URL(k).pathname === "/"), "not kept");
  } finally {
    delete globalThis.caches;
  }
});

test("a run's parts don't each save the whole list again: its last step does, once, and moving progress never does", async () => {
  // 52 times a run, with 1,900 listings, was more than Cloudflare allows: it cut one off, and nobody was emailed (29 Dec 2026).
  const { call, admin, me, env } = await setUp();
  const made = async () => JSON.parse((await env.DB.prepare("SELECT data FROM snapshot WHERE part = 0").first()).data).made;
  const before = await made();
  const seenAt = "2026-10-14T06:00:00Z";
  await admin("POST", "/api/admin/listings", { listings: [{ key: "firm-boards:a", company: "Blackstone", title: "Spring Insight" }], seenAt, more: true });
  await call("PUT", "/api/progress/trackr%3Aa", { token: me.token, body: { status: "applied" } });
  assert.equal((await admin("POST", "/api/admin/listings/merge", { pairs: [["trackr:a", "firm-boards:a"]] })).data.moved, 1);
  assert.equal(await made(), before);
  assert.ok(!(await call("GET", "/api/demo")).data.listings.some((l) => l.key === "firm-boards:a"), "not shown half way through");
  await admin("POST", "/api/admin/listings/retire", { seenAt });
  assert.notEqual(await made(), before);
  assert.deepEqual((await call("GET", "/api/demo")).data.listings.map((l) => l.key), ["firm-boards:a"]);
});

test("the morning emails can be claimed once a day, and given back for a retry", async () => {
  const { admin } = site();
  const claim = async (day, action = "claim") => (await admin("POST", "/api/admin/morning-emails", { day, action })).data;
  assert.deepEqual(await claim("2026-12-11"), { claimed: true });
  assert.deepEqual(await claim("2026-12-11"), { claimed: false }, "a second run that day sends nothing");
  assert.deepEqual(await claim("2026-12-12"), { claimed: true });
  assert.deepEqual(await claim("2026-12-11", "release"), { released: true });
  assert.deepEqual(await claim("2026-12-11"), { claimed: true }, "after a run that sent nothing, the next run may");
  // The same run asking again, as its first answer got lost, still has the day. Another run doesn't.
  const ask = async (at) => (await admin("POST", "/api/admin/morning-emails", { day: "2026-12-13", action: "claim", at })).data.claimed;
  const [first, second] = ["2026-12-13T05:52:31.871Z", "2026-12-13T06:22:10.004Z"];
  assert.deepEqual([await ask(first), await ask(first), await ask(second), (await claim("2026-12-13")).claimed], [true, true, false, false]);
  assert.equal((await admin("POST", "/api/admin/morning-emails", { day: "11/12/2026", action: "claim" })).status, 400);
  assert.equal((await admin("POST", "/api/admin/morning-emails", { day: "2026-12-11" })).status, 400);
});

test("the daily run's word on each source is kept per day and shown in the owner's stats", async () => {
  const { runHealth } = await import("../src/pipeline.js");
  const src = (id, name) => ({ id, name });
  const empty = { source: src("higherin", "Higherin"), entries: [] };
  const health = runHealth(
    [
      { source: src("trackr", "The Trackr"), entries: [{ key: "trackr:1" }, { key: "trackr:2", duplicate: true }], warnings: [] },
      { source: src("firm-boards", "Firms' own careers pages"), entries: [{ key: "firm-boards:1" }], partial: ["firm-boards:jpmc"], warnings: ["J.P. Morgan: GET … failed: 302"] },
      empty,
      { source: src("targetjobs", "TargetJobs"), error: new Error("TargetJobs search: 503") },
    ],
    [empty],
  );
  assert.deepEqual(health.map((h) => [h.name, h.status, h.listed]), [
    ["The Trackr", "ok", 1],
    ["Firms' own careers pages", "partial", 1],
    ["Higherin", "empty", 0],
    ["TargetJobs", "failed", null],
  ]);
  assert.equal(health[1].note, "J.P. Morgan: GET … failed: 302");
  assert.equal(health[3].note, "TargetJobs search: 503");

  const s = signupSite({ url: "http://127.0.0.1:1" });
  const owner = (await s.admin("POST", "/api/admin/people", { people: [{ email: "me@x.com", owner: true }] })).data.people[0];
  assert.equal((await s.admin("POST", "/api/admin/run-health", { sources: [{ name: "X", status: "broken" }] })).status, 400);
  assert.equal((await s.call("POST", "/api/admin/run-health", { body: { sources: health } })).status, 401);
  assert.equal((await s.admin("POST", "/api/admin/run-health", { sources: health })).status, 200);
  // A second run the same day replaces the first.
  assert.equal((await s.admin("POST", "/api/admin/run-health", { sources: health.slice(0, 2) })).status, 200);
  const stats = (await s.call("GET", "/api/stats", { token: owner.token })).data;
  assert.deepEqual(stats.health.sources.map((h) => h.status), ["ok", "partial"]);
});

test("at 18:00 London, anyone with a test or interview tomorrow gets one reminder, with the firm's drills", async () => {
  const { isLondonEveningTime } = await import("../site/src/reminders.js");
  assert.equal(isLondonEveningTime(new Date("2026-12-01T18:00:00Z")), true, "GMT");
  assert.equal(isLondonEveningTime(new Date("2026-07-01T17:00:00Z")), true, "BST: 17:00 UTC is 18:00");
  assert.equal(isLondonEveningTime(new Date("2026-12-01T17:00:00Z")), false, "GMT: 17:00");
  const p = await fakeProviders();
  let last;
  const fire = (at, e) => worker.scheduled({ scheduledTime: Date.parse(at) }, e, { waitUntil: (x) => (last = x) }).then(() => last);
  try {
    const s = providerSite(p);
    const people = (await s.admin("POST", "/api/admin/people", { people: [{ email: "me@x.com", owner: true }, { email: "sam@x.com", name: "Sam" }, { email: "kim@x.com" }] })).data.people;
    const token = (email) => people.find((x) => x.email === email).token;
    await s.admin("POST", "/api/admin/listings", {
      seenAt: "2026-12-01T06:00:00Z",
      listings: [
        { key: "trackr:opt", company: "Optiver", title: "FutureFocus: Quants 2027", kind: "Insight programme", url: "https://optiver.com/ff" },
        { key: "trackr:gs", company: "Goldman Sachs", title: "Summer Analyst", kind: "Summer internship", url: "https://gs.com/sa" },
        { key: "trackr:jpm", company: "J.P. Morgan", title: "Spring Week", kind: "Spring week", url: "https://jpm.com/sw", deadline: "2026-12-02" },
      ],
    });
    const put = (email, key, body) => s.call("PUT", `/api/progress/${encodeURIComponent(key)}`, { token: token(email), body });
    await put("sam@x.com", "trackr:opt", { status: "online_test", nextStep: "2026-12-02" });
    await put("sam@x.com", "trackr:gs", { status: "interview", nextStep: "2026-12-02" });
    await put("sam@x.com", "trackr:jpm", { follow: true });
    // Kim's test is the day after: nothing tonight.
    await put("kim@x.com", "trackr:opt", { status: "online_test", nextStep: "2026-12-03" });

    await fire("2026-12-01T18:00:00Z", s.env);
    const sent = p.sent.filter((m) => recipient(m) !== "me@x.com");
    assert.deepEqual(sent.map(recipient), ["sam@x.com"]);
    const body = JSON.stringify(sent[0].body);
    assert.match(body, /Tomorrow: 3 things for your applications/);
    assert.match(body, /Online test due tomorrow/);
    assert.match(body, /Interview tomorrow/);
    assert.match(body, /Closes tomorrow/);
    assert.match(body, /https:\/\/ahmadstrackr\.me\/practice\/mental-maths/, "Optiver's drills");
    assert.match(body, /practice#firm-optiver/);
    // Fired again the same evening: nobody gets a second one.
    await fire("2026-12-01T18:30:00Z", s.env);
    assert.equal(p.sent.filter((m) => recipient(m) === "sam@x.com").length, 1);
    const { runs } = await (await worker.fetch(new Request("https://t.test/api/admin/cron-runs", { headers: { Authorization: "Bearer admin-secret" } }), s.env)).json();
    assert.match(runs[1].reason, /evening reminders: 1 sent \(1 with something tomorrow, or that opened today\)/);
  } finally {
    await p.close();
  }
});

test("when the site can't read its database, twice, the owner is emailed once that day and GitHub's live checks are run", async () => {
  const sent = [];
  const asked = [];
  const api = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      if (/dispatches/.test(req.url)) asked.push(req.url);
      else sent.push(JSON.parse(raw));
      res.writeHead(/dispatches/.test(req.url) ? 204 : 200, { "Content-Type": "application/json" }).end(/dispatches/.test(req.url) ? undefined : '{"messageId":"x"}');
    });
  });
  await new Promise((r) => api.listen(0, r));
  const store = new Map();
  globalThis.caches = { default: { match: async (req) => store.get(req.url)?.clone(), put: async (req, res) => void store.set(req.url, res) } };
  try {
    const { checkSite, onSchedule } = await import("../site/src/worker.js");
    const base = `http://127.0.0.1:${api.address().port}`;
    const good = fakeD1();
    let failures = Infinity;
    const DB = { ...good, prepare: (sql) => (failures-- > 0 ? { first: () => Promise.reject(new Error("Your account has exceeded D1's free tier daily row read limit")) } : good.prepare(sql)) };
    const env = { DB, OWNER_EMAIL: "owner@example.com", MAIL_DOMAIN: "ahmadstrackr.me", BREVO_API_KEY: "x", BREVO_API_URL: base, DISPATCH_TOKEN: "x", GITHUB_REPO: "o/r", GITHUB_API_URL: base };
    const nine = new Date("2026-12-23T21:15:00Z");
    assert.deepEqual(await checkSite(env, nine, { retryMs: 0 }).then(({ told, checks }) => [told, checks]), [true, true]);
    assert.equal(sent.length, 1);
    assert.deepEqual(sent[0].to.map((t) => t.email), ["owner@example.com"]);
    assert.equal(sent[0].subject, "Trackr: the site is down");
    assert.match(sent[0].textContent, /free allowance for the day has run out\. It comes back at midnight UTC/);
    assert.deepEqual(asked, ["/repos/o/r/actions/workflows/smoke.yml/dispatches"]);
    // Still down an hour later: said already. The next day: said again.
    assert.equal((await checkSite(env, new Date("2026-12-23T22:15:00Z"), { retryMs: 0 })).told, false);
    assert.equal(sent.length, 1);
    await checkSite(env, new Date("2026-12-24T08:15:00Z"), { retryMs: 0 });
    assert.equal(sent.length, 2);
    // One bad read, then a good one, isn't down.
    failures = 1;
    assert.equal(await checkSite(env, new Date("2026-12-25T08:15:00Z"), { retryMs: 0 }), null);
    // Up: nothing sent, nothing recorded, one row read.
    failures = 0;
    assert.equal(await onSchedule(env, new Date("2026-12-25T09:15:00Z")), null);
    assert.equal((await good.prepare("SELECT COUNT(*) AS n FROM cron_runs").first()).n, 0);
    assert.equal(sent.length, 2);
  } finally {
    delete globalThis.caches;
    api.close();
  }
});

test("the scheduler's cron lines start each job exactly once a day, in summer and winter time", async () => {
  const { readFileSync } = await import("node:fs");
  const { isLondonRunTime, isLondonRetryTime, isLondonAlarmTime, isRefreshTime, isWatchTime } = await import("../site/src/worker.js");
  const { isLondonEveningTime } = await import("../site/src/reminders.js");
  const script = readFileSync(new URL("../site/deploy.sh", import.meta.url), "utf8");
  const crons = JSON.parse(/\nSCHEDULES='(\[[^\]]*\])'\n/.exec(script)[1]);
  assert.ok(crons.length <= 5, "Cloudflare's free plan allows 5 cron triggers per account");
  // Every UTC time the crons fire ("45 4,5 * * *" is 04:45 and 05:45).
  const times = crons.flatMap((c) => {
    const [minute, hours] = c.split(" ");
    const all = hours.split(",").flatMap((h) => {
      const [from, to = from] = h.split("-").map(Number);
      return Array.from({ length: to - from + 1 }, (_, i) => from + i);
    });
    return all.map((h) => [h, Number(minute)]);
  });
  for (const day of ["2026-07-01", "2026-12-01"]) {
    const firings = times.map(([h, m]) => new Date(`${day}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00Z`));
    // onSchedule only checks the site at a watch time, so no job starts then.
    const count = (is) => firings.filter((at) => !isWatchTime(at) && is(at)).length;
    assert.equal(firings.filter(isWatchTime).length, 13, `${day}: most hours only check the site is up`);
    assert.equal(count(isRefreshTime), 3, `${day}: the listings three times`);
    assert.equal(count(isLondonRunTime), 1, `${day}: the run starts once`);
    assert.equal(count(isLondonRetryTime), 1, `${day}: the retry check once`);
    assert.equal(count(isLondonAlarmTime), 1, `${day}: the alarm once`);
    assert.equal(count(isLondonEveningTime), 1, `${day}: the evening reminders once`);
  }
});

test("a listing with a date that isn't one doesn't take the listings off the visitors' page", async () => {
  const { day } = await import("../site/src/seo.js");
  assert.equal(day("206-11-18"), "");
  assert.equal(day("2027-01-04"), "4 Jan 2027");
});
