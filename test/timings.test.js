import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeD1 } from "./helpers/fake-d1.js";
import worker from "../site/src/worker.js";
import { KEEP_DAYS, noteStage, replyTimes } from "../site/src/timings.js";
import { firmBody } from "../site/src/firms.js";
import { replyIn } from "../site/app/src/lib/reply-time.js";

// How long firms take to reply (site/src/timings.js): off unless someone
// turns it on, gone when they turn it off, and nothing shown until enough have.

const at = (days, hours = 0) => new Date(Date.parse("2026-11-01T09:00:00Z") + (days * 24 + hours) * 3_600_000).toISOString();
const reply = (person, days, company = "Barclays", key = "k") => [{ person, key, company, status: "applied", at: at(0) }, { person, key, company, status: "online_test", at: at(days) }];

test("a firm's figure needs five different people, and is their middle one", () => {
  assert.deepEqual(replyTimes([1, 2, 3, 4].flatMap((p) => reply(p, 10))), {});
  // Four people, one of them with many applications: still four voices.
  assert.deepEqual(replyTimes([1, 2, 3, 4].flatMap((p) => reply(p, 10)).concat(reply(4, 3, "Barclays", "k2"), reply(4, 3, "Barclays", "k3"))), {});
  assert.deepEqual(replyTimes([5, 9, 12, 14, 60].flatMap((d, i) => reply(i, d))), { Barclays: 12 });
  assert.deepEqual(replyTimes([5, 9, 12, 14, 60].flatMap((d, i) => reply(i, d, i ? "Barclays" : "Citi"))), {});
});

test("only a real wait counts: not a backlog filled in, no start, or no reply", () => {
  const five = [1, 2, 3, 4, 5].flatMap((p) => reply(p, 10));
  const filledIn = [{ person: 6, key: "k", company: "Barclays", status: "applied", at: at(0) }, { person: 6, key: "k", company: "Barclays", status: "rejected", at: at(0, 0.5) }];
  assert.deepEqual(replyTimes([...five, ...filledIn]), { Barclays: 10 });
  assert.deepEqual(replyTimes(five.filter((r) => r.status === "applied")), {});
  assert.deepEqual(replyTimes(five.filter((r) => r.status !== "applied")), {});
  // The first news is the reply, whatever came after.
  assert.deepEqual(replyTimes([...five, ...[1, 2, 3, 4, 5].map((person) => ({ person, key: "k", company: "Barclays", status: "offer", at: at(40) }))]), { Barclays: 10 });
});

test("how it's said", () => {
  assert.deepEqual([1, 12, 21, 30, 48].map(replyIn), ["a day", "12 days", "21 days", "4 weeks", "7 weeks"]);
  const firm = { name: "Barclays", slug: "barclays", listings: [] };
  assert.match(firmBody(firm, { replies: 12 }), /Usually replies in about 12 days/);
  assert.doesNotMatch(firmBody(firm), /Usually replies in about/);
});

const site = async () => {
  const env = { DB: fakeD1(), ADMIN_TOKEN: "admin" };
  const call = async (method, path, { token = "admin", body } = {}) => {
    const res = await worker.fetch(new Request(`https://x.test${path}`, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: body && JSON.stringify(body) }), env, { waitUntil() {} });
    return { status: res.status, body: await res.json() };
  };
  const L = (key, extra = {}) => ({ key, company: "Barclays", title: `Programme ${key}`, url: `https://x.test/${key}`, deadline: "2099-01-05", kind: "Spring week", ...extra });
  await call("POST", "/api/admin/listings", { body: { listings: [L("trackr:a"), L("trackr:b"), L("trackr:w", { tags: ["Bank", "Women"] })], seenAt: new Date().toISOString() } });
  const { body } = await call("POST", "/api/admin/people", { body: { people: ["o@x.test", "sam@x.test"].map((email, i) => ({ email, name: "T", owner: i === 0 })) } });
  const sam = body.people[1].token;
  return {
    env, call, sam,
    mark: (key, status, more = {}) => call("PUT", `/api/progress/${encodeURIComponent(key)}`, { token: sam, body: { status, ...more } }),
    share: (shareTimings) => call("PUT", "/api/me/settings", { token: sam, body: { shareTimings } }),
    rows: async () => (await env.DB.prepare("SELECT key, status, at FROM stage_dates ORDER BY key, at, status").all()).results,
  };
};

test("nothing is noted until someone turns it on, nor about what they'd already done", async () => {
  const { call, sam, mark, share, rows } = await site();
  await mark("trackr:a", "applied");
  assert.deepEqual(await rows(), []);
  assert.equal((await call("GET", "/api/me", { token: sam })).body.me.shareTimings, false);
  assert.equal((await share("yes")).status, 400);
  assert.equal((await share(true)).body.shareTimings, true);
  assert.deepEqual(await rows(), []);
  await mark("trackr:b", "applied");
  await mark("trackr:b", "applied", { note: "saved again" });
  assert.deepEqual((await rows()).map((r) => [r.key, r.status]), [["trackr:b", "applied"]]);
  // Other settings leave it as it is.
  assert.equal((await call("PUT", "/api/me/settings", { token: sam, body: { name: "Sam" } })).body.shareTimings, true);
});

test("a slip and its Undo leave the first date as it was", async () => {
  const { mark, share, rows } = await site();
  await share(true);
  await mark("trackr:a", "applied");
  const [first] = await rows();
  await mark("trackr:a", "rejected");
  await mark("trackr:a", "applied");
  assert.deepEqual(await rows(), [first]);
  await mark("trackr:a", "not_started");
  assert.deepEqual(await rows(), []);
});

test("programmes for particular groups are never noted", async () => {
  const { mark, share, rows } = await site();
  await share(true);
  assert.equal((await mark("trackr:w", "applied")).status, 200);
  assert.deepEqual(await rows(), []);
});

test("turned off, or the tracker deleted: the dates go", async () => {
  const { env, call, sam, mark, share, rows } = await site();
  await share(true);
  await mark("trackr:a", "applied");
  await share(false);
  assert.deepEqual(await rows(), []);
  await share(true);
  await mark("trackr:b", "applied");
  assert.equal((await rows()).length, 1);
  await env.DB.prepare("UPDATE people SET source = 'signup' WHERE email = 'sam@x.test'").run();
  assert.equal((await call("DELETE", "/api/me", { token: sam })).status, 200);
  assert.deepEqual(await rows(), []);
});

test("old dates go with the morning run, and follow a listing that's merged", async () => {
  const { env, call, mark, share, rows } = await site();
  await share(true);
  await mark("trackr:a", "applied");
  await call("POST", "/api/admin/listings/merge", { body: { pairs: [["trackr:a", "trackr:b"]] } });
  assert.deepEqual((await rows()).map((r) => r.key), ["trackr:b"]);
  await env.DB.prepare("UPDATE stage_dates SET at = ?1").bind(new Date(Date.now() - (KEEP_DAYS + 1) * 86_400_000).toISOString()).run();
  await call("GET", "/api/admin/people");
  assert.deepEqual(await rows(), []);
});

test("noteStage does nothing for someone who hasn't said yes", () => {
  assert.deepEqual(noteStage(null, { id: 1, share_timings: 0 }, "k", { before: "not_started", status: "applied" }), []);
});

test("five people's shared dates reach the firm's page and their trackers, as one figure", async () => {
  const { env, call, sam } = await site();
  const five = Array.from({ length: 5 }, (_, i) => ({ email: `p${i}@x.test`, name: "T" }));
  await call("POST", "/api/admin/people", { body: { people: [{ email: "o@x.test", owner: true }, { email: "sam@x.test" }, ...five] } });
  const { results } = await env.DB.prepare("SELECT id FROM people WHERE email LIKE 'p%'").all();
  await env.DB.prepare("UPDATE people SET share_timings = 1 WHERE email LIKE 'p%'").run();
  for (const [i, { id }] of results.entries()) for (const [s, d] of [["applied", 0], ["interview", 8 + i]]) await env.DB.prepare("INSERT INTO stage_dates VALUES (?1, 'trackr:a', ?2, ?3)").bind(id, s, at(d)).run();
  assert.deepEqual((await call("GET", "/api/me", { token: sam })).body.replies, { Barclays: 10 });
});
