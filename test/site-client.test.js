import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import worker from "../site/src/worker.js";
import { fakeD1 } from "./helpers/fake-d1.js";
import {
  adminTokenFor,
  describeSignIns,
  doneKeys,
  fetchPeople,
  importProgress,
  personLink,
  rotateLink,
  siteConfig,
  siteConfigured,
  syncPeople,
  toListing,
  uploadListings,
} from "../src/site.js";
import { RETRY } from "../src/http.js";

RETRY.delayMs = 1;

// The real worker code, served over HTTP with a fake D1, like `wrangler dev`.
async function localSite() {
  const env = { DB: fakeD1(), ADMIN_TOKEN: "admin" };
  const server = createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const response = await worker.fetch(
      new Request(`http://127.0.0.1${req.url}`, { method: req.method, headers: req.headers, body: raw || undefined }),
      env,
    );
    res.writeHead(response.status, { "Content-Type": "application/json" });
    res.end(await response.text());
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  return { url, cfg: { url, adminToken: "admin" }, close: () => new Promise((r) => server.close(r)) };
}

const ENTRIES = Array.from({ length: 120 }, (_, i) => ({
  key: i === 0 ? "higherin:0" : `trackr:${i}`,
  company: `Firm ${i}`,
  title: "Spring Insight",
  url: `https://x.test/${i}`,
  kind: "Spring week",
  notOnTrackr: i === 0,
  application: { basis: "trackr", materials: [{ name: "CV", optional: false }], stages: ["Online test"], noProcess: false, rolling: null, conversion: null, acceptance: null, note: null, tests: ["SHL"] },
}));

/** A website that notes what it's asked ([path, body]) and answers from `answers`; a number is an error it always gives. */
async function notingSite(t, answers) {
  const calls = [];
  const server = createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    calls.push([req.url.replace("/api/admin/", ""), raw ? JSON.parse(raw) : null]);
    const answer = answers[req.url.replace("/api/admin/", "")] ?? {};
    res.writeHead(typeof answer === "number" ? answer : 200, { "Content-Type": "application/json" }).end(JSON.stringify(answer));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((r) => server.close(r)));
  return { cfg: { url: `http://127.0.0.1:${server.address().port}`, adminToken: "admin" }, calls, asked: (path) => calls.filter(([p]) => p === path).map(([, body]) => body) };
}

test("a run asks the website for as little as it can: one save of the list, and only the copies somebody tracks", async (t) => {
  const merges = Array.from({ length: 556 }, (_, i) => [`targetjobs:${i}`, `trackr:${i}`]);
  const tracked = Object.fromEntries([...merges.slice(100, 112).map(([from]) => [from, {}]), ["trackr:7", {}]]);
  const site = await notingSite(t, { "listings/tracked": tracked, "listings/retire": { retired: 3 } });
  assert.deepEqual(await uploadListings(site.cfg, ENTRIES, {}, ["trackr"], merges), { uploaded: 120, retired: 3 });
  assert.deepEqual(site.asked("listings").map((b) => [b.listings.length, b.more]), [[50, true], [50, true], [20, true]]);
  assert.deepEqual(site.asked("listings/merge").map((b) => b.pairs.length), [10, 2]);
  assert.deepEqual(site.asked("listings/merge").flatMap((b) => b.pairs), merges.slice(100, 112));
  assert.equal(site.calls.at(-1)[0], "listings/retire", "last, as it saves the list");
});

test("tidying up that fails is tried four times, then left for the next run: it never stops the emails", async (t) => {
  const merges = [["targetjobs:1", "trackr:1"]];
  const stuck = await notingSite(t, { "listings/tracked": { "targetjobs:1": {} }, "listings/merge": 503, "listings/retire": { retired: 1 } });
  const { retired, problems } = await uploadListings(stuck.cfg, ENTRIES.slice(0, 3), {}, ["trackr"], merges);
  assert.equal(stuck.asked("listings/merge").length, 4);
  assert.equal(retired, 1, "what's closed still comes off");
  assert.match(problems.join(), /people's progress .*merge failed: 503/);
  const shut = await notingSite(t, { "listings/retire": 503 });
  assert.match((await uploadListings(shut.cfg, ENTRIES.slice(0, 3))).problems.join(), /closed listings .*retire failed: 503/);
  // Without the listings themselves the website is as good as down.
  const down = await notingSite(t, { listings: 503 });
  await assert.rejects(uploadListings(down.cfg, ENTRIES.slice(0, 3)), /listings failed: 503/);
});

test("siteConfig needs either the Cloudflare secrets or an explicit URL and token", async () => {
  assert.equal(siteConfigured({}), false);
  assert.equal(await siteConfig({ CLOUDFLARE_API_TOKEN: "t" }), null);
  assert.deepEqual(await siteConfig({ TRACKER_URL: "http://localhost:8787/", TRACKER_ADMIN_TOKEN: "a" }), {
    url: "http://localhost:8787",
    adminToken: "a",
  });
  // Same derivation as the deploy workflow: printf 'trackr-admin:%s' "$TOKEN" | sha256sum
  assert.equal(adminTokenFor("abc"), "725638d030539a537b0d075300fc934877636a8ea709fb171fc0cfc62fda4029");
});

test("siteConfig uses your own domain when TRACKER_DOMAIN is set", async () => {
  const cfg = await siteConfig({ CLOUDFLARE_API_TOKEN: "cf-token", CLOUDFLARE_ACCOUNT_ID: "acc", TRACKER_DOMAIN: " https://AhmadsTrackr.me/ " });
  assert.deepEqual(cfg, { url: "https://ahmadstrackr.me", adminToken: adminTokenFor("cf-token") });
});

test("siteConfig finds the workers.dev address from the Cloudflare account", async () => {
  const server = createServer((req, res) => {
    assert.equal(req.headers.authorization, "Bearer cf-token");
    assert.equal(req.url, "/accounts/acc/workers/subdomain");
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ success: true, result: { subdomain: "ahmad" } }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const cfg = await siteConfig({
      CLOUDFLARE_API_TOKEN: " cf-token\n",
      CLOUDFLARE_ACCOUNT_ID: "acc",
      CLOUDFLARE_API_URL: `http://127.0.0.1:${server.address().port}`,
    });
    assert.deepEqual(cfg, { url: "https://first-year-tracker.ahmad.workers.dev", adminToken: adminTokenFor("cf-token") });
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test("toListing keeps what the page shows, including practice links", () => {
  const l = toListing(ENTRIES[0], { higherin: "Higherin" });
  assert.equal(l.via, "Higherin");
  assert.equal(l.notOnTrackr, true);
  assert.equal(l.apply.applyWith, "CV");
  assert.deepEqual(l.apply.practice.map((p) => [p.label, p.named]), [["SHL practice tests", true]]);
  assert.equal(toListing(ENTRIES[1]).via, null);
  // Tags, and for internships and placements whether first years can apply; nothing extra for the rest.
  assert.equal("tags" in l, false);
  assert.equal("firstYears" in l, false);
  const internship = toListing({ ...ENTRIES[1], kind: "Summer internship", tags: ["Investment banking"], firstYears: "yes", firstYearsWhy: "The listing says: “Any year.”" });
  assert.deepEqual([internship.tags, internship.firstYears, internship.firstYearsWhy], [["Investment banking"], "yes", "The listing says: “Any year.”"]);
});

test("toListing carries a date checked on the firm's page: when it opened, may close early, and who checked it", () => {
  const l = toListing({ ...ENTRIES[1], deadline: "2026-12-20", opened: "2026-11-27", mayCloseEarly: true, verified: { on: "2026-12-07", by: "firm" } });
  assert.deepEqual([l.deadline, l.opened, l.mayCloseEarly, l.verified], ["2026-12-20", "2026-11-27", true, { on: "2026-12-07", by: "firm" }]);
  const plain = toListing(ENTRIES[1]);
  assert.equal("opened" in plain || "mayCloseEarly" in plain || "verified" in plain, false);
});

test("the watcher uploads listings in chunks, syncs people and reads their progress", async () => {
  const site = await localSite();
  try {
    assert.deepEqual(await uploadListings(site.cfg, ENTRIES), { uploaded: 120, retired: 0 });
    // Next run: one has closed.
    // Next run, Higherin is down: its listing isn't retired.
    assert.deepEqual(await uploadListings(site.cfg, ENTRIES.slice(1), {}, ["trackr"]), { uploaded: 119, retired: 0 });
    // The run after, it loads and that listing has really closed.
    assert.deepEqual(await uploadListings(site.cfg, ENTRIES.slice(1), {}, ["trackr", "higherin"]), { uploaded: 119, retired: 1 });

    const people = await syncPeople(site.cfg, [
      { email: "me@x.com", name: null, owner: true },
      { email: "sam@x.com", name: "Sam", owner: false },
    ]);
    assert.equal(people.length, 2);
    const [me, sam] = people;
    assert.equal(personLink(site.cfg, me), `${site.url}/#t=${me.token}`);

    assert.equal(await importProgress(site.cfg, me, { "trackr:1": "applied", "trackr:2": "applied" }), 2);
    // Sam marks one on the page.
    const res = await fetch(`${site.url}/api/progress/trackr%3A3`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${sam.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ status: "not_interested" }),
    });
    assert.equal(res.status, 200);

    const after = await fetchPeople(site.cfg);
    assert.deepEqual([...doneKeys(after[0])].sort(), ["trackr:1", "trackr:2"]);
    assert.deepEqual([...doneKeys(after[1])], ["trackr:3"]);

    const token = await rotateLink(site.cfg, sam);
    assert.notEqual(token, sam.token);
  } finally {
    await site.close();
  }
});

test("the day's sign-in emails are summed up for the run log, with a warning for the owner only when some didn't go the usual way", () => {
  const now = new Date("2026-11-21T20:00:00Z");
  const mask = (a) => `${a[0]}***@${a.split("@")[1]}`;
  const fine = describeSignIns([{ at: "2026-11-21T19:00:00Z", email: "amy@gmail.com", outcome: "sent", via: "resend", detail: "Resend id e0", delivery: "delivered" }], mask, now);
  assert.deepEqual(fine.lines, [
    "Sign-in emails, last 24 hours: 1 sent through Resend, 0 through Brevo, 0 through SES, 0 through the iCloud mailbox, 0 couldn't be sent.",
    "  19:00 a***@gmail.com: sent by resend, delivered (Resend id e0)",
  ]);
  assert.equal(fine.warning, null);

  const bad = describeSignIns(
    [
      { at: "2026-11-21T19:59:30Z", email: "new@gmail.com", outcome: "pending", via: null, detail: null }, // still going
      { at: "2026-11-21T19:40:00Z", email: "uni@exeter.ac.uk", outcome: "sent", via: "resend", detail: "Resend id e2", delivery: "bounced" },
      { at: "2026-11-21T19:30:00Z", email: "ben@gmail.com", outcome: "pending", via: null, detail: null },
      { at: "2026-11-21T19:20:00Z", email: "cat@gmail.com", outcome: "not sent", via: null, detail: "Resend 500: nope; Brevo 400: invalid email cat@gmail.com" },
      { at: "2026-11-21T19:10:00Z", email: "dan@gmail.com", outcome: "not sent", via: null, detail: "Not sent again: one went to this address in the last 2 minutes" },
      { at: "2026-11-21T19:00:00Z", email: "eve@gmail.com", outcome: "sent", via: "brevo", detail: "Brevo id <b1>; Resend failed first: Resend 429: daily quota" },
      { at: "2026-11-20T10:00:00Z", email: "old@gmail.com", outcome: "sent", via: "brevo", detail: "Brevo id <b0>" }, // over a day ago
    ],
    mask,
    now,
  );
  assert.equal(bad.lines[0], "Sign-in emails, last 24 hours: 1 sent through Resend, 1 through Brevo, 0 through SES, 0 through the iCloud mailbox, 1 couldn't be sent, 1 stopped part way.");
  assert.equal(bad.lines.length, 7);
  assert.equal(bad.lines[2], "  19:40 u***@exeter.ac.uk: sent by resend, bounced (Resend id e2)");
  assert.ok(!bad.lines.join("\n").includes("cat@gmail.com"), "addresses in what the server said are masked too");
  assert.equal(
    bad.warning,
    "Sign-in emails in the last day: Resend says 1 was not delivered (u***@exeter.ac.uk: bounced); Resend's dashboard (Emails) has the receiving server's reason. Resend was full or down for 1, so Brevo sent it instead: Resend 429: daily quota. 1 couldn't be sent at all: Resend 500: nope; Brevo 400: invalid email c***@gmail.com. 1 stopped part way, before sending (Cloudflare may have cut the request off). Details are in the run log.",
  );
});

test("sign-in requests caught as bots are counted on their own, so a real person caught by mistake shows up", () => {
  const mask = (a) => `${a[0]}***@${a.split("@")[1]}`;
  const { lines, warning } = describeSignIns(
    [{ at: "2026-11-21T19:00:00Z", email: "ahmad@icloud.com", outcome: "not sent", via: null, detail: "Treated as a bot (the hidden field was filled in): not sent" }],
    mask,
    new Date("2026-11-21T20:00:00Z"),
  );
  assert.equal(lines[0], "Sign-in emails, last 24 hours: 0 sent through Resend, 0 through Brevo, 0 through SES, 0 through the iCloud mailbox, 0 couldn't be sent, 1 treated as bots.");
  assert.match(warning, /1 treated as bots and not sent \(the hidden field was filled in: a\*\*\*@icloud\.com\)/);
});
