import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeD1 } from "./helpers/fake-d1.js";
import worker from "../site/src/worker.js";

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
  return { call, admin };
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
