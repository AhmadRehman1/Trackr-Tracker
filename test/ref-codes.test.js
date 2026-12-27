// Campaign links (trackr_ref_codes.json): a sign-up's ?ref= is looked up and
// stored with it, and GET /api/admin/ref-codes counts sign-ups per code.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { fakeD1 } from "./helpers/fake-d1.js";
import worker from "../site/src/worker.js";
import { CODES, refFor, refReport, shortLinkTo } from "../site/src/refs.js";

test("an ignored code isn't listed for its visits, but is once someone signs up with it", () => {
  const visits = [{ code: "wfonzew", created_at: "2026-12-20T10:00:00Z" }];
  const now = new Date("2026-12-27T12:00:00Z");
  const quiet = refReport({ visits, now });
  assert.deepEqual([quiet.unknown, quiet.total.visits], [[], 0]);
  const joined = refReport({ visits, signups: [{ ref_code: "wfonzew", created_at: "2026-12-21T10:00:00Z", signup_from: null, confirmed_at: null }], now });
  assert.deepEqual(joined.unknown.map((u) => [u.code, u.visits, u.signups]), [["wfonzew", 1, 1]]);
});

test("a short link goes to the page its code is for, only ever one of ours", () => {
  const codes = { refs: { a: { to: "/closing" }, b: {}, c: { to: "https://evil.test/" }, d: { to: "//evil.test" } } };
  assert.deepEqual(["a", "b", "c", "d", "nope"].map((c) => shortLinkTo(c, codes).to), ["/closing", "/", "/", "/", "/"]);
  for (const [code, ref] of Object.entries(CODES.refs)) if (ref.to) assert.equal(shortLinkTo(code).to, ref.to, code);
});

test("the codes file parses, and every code has a label and a channel", () => {
  const file = JSON.parse(readFileSync(new URL("../trackr_ref_codes.json", import.meta.url), "utf8"));
  assert.deepEqual(CODES, file);
  for (const [code, ref] of Object.entries(CODES.refs)) {
    assert.match(code, /^[a-z]+$/, code);
    assert.ok(ref.label && ref.channel, code);
    if (ref.boost) assert.match(`${ref.boost.start} ${ref.boost.end}`, /^\d{4}-\d\d-\d\d \d{4}-\d\d-\d\d$/, code);
  }
});

test("a known code gets its label and channel; an unknown one is kept, lowercased, as Unknown (code)", () => {
  assert.deepEqual(refFor("swxduqk"), { code: "swxduqk", label: "Launch post (774 programmes, 650 firms)", channel: "linkedin_profile" });
  assert.deepEqual(refFor("  SWXDUQK "), refFor("swxduqk"), "trimmed, any case");
  assert.deepEqual(refFor(" Mystery-1"), { code: "mystery-1", label: "Unknown (mystery-1)", channel: "unknown" });
  assert.deepEqual(refFor("toString"), { code: "tostring", label: "Unknown (tostring)", channel: "unknown" }, "not fooled by Object's own names");
  assert.deepEqual(refFor("usbxrav"), { code: "usbxrav", label: "TODO: check Messages and Links doc", channel: "unknown" });
  assert.equal(refFor(""), null);
  assert.equal(refFor(undefined), null);
  assert.equal(refFor("share"), null, "a share link isn't a campaign code");
});

test("the report: visits, sign-ups, rate and paid/organic per code; test left out; invites and unknown codes after", () => {
  const s = (ref_code, created_at, confirmed_at = null) => ({ ref_code, created_at, confirmed_at });
  const v = (code, created_at) => ({ code, created_at });
  const report = refReport({
    signups: [
      s("swxduqk", "2026-12-05T10:00:00Z", "2026-12-05T10:05:00Z"),
      s("swxduqk", "2026-12-07T00:30:00Z"), // 00:30 on 7 Dec in London: the first day of Boost 1
      s("swxduqk", "2026-12-11T23:59:00Z"), // the last minute of it
      s("swxduqk", "2026-12-12T00:01:00Z"),
      s("swxduqk", "2026-12-06T23:30:00Z"), // 23:30 UTC on 6 Dec is still 6 Dec in London (GMT): organic
      s("dxawqvy", "2027-01-04T12:00:00Z"),
      s("dxawqvy", "2027-01-06T12:00:00Z"),
      s("hpuyabm", "2026-12-06T09:00:00Z"),
      s("test", "2026-12-08T09:00:00Z"),
      s("mystery-1", "2026-12-08T09:00:00Z"),
      s("frnd2345", "2026-12-09T09:00:00Z"),
    ],
    visits: [
      v("swxduqk", "2026-12-05T09:00:00Z"),
      ...Array.from({ length: 9 }, () => v("swxduqk", "2026-12-08T09:00:00Z")),
      v("hpuyabm", "2026-12-06T08:00:00Z"),
      v("htgnnhw", "2026-12-09T08:00:00Z"),
      v("test", "2026-12-08T09:00:00Z"),
      v("mystery-1", "2026-12-08T08:00:00Z"),
      v("mystery-1", "2026-12-08T08:30:00Z"),
      v("ghost", "2026-12-10T08:00:00Z"),
    ],
    invites: new Map([["frnd2345", "Sam"]]),
    now: new Date("2026-12-15T12:00:00Z"),
  });
  assert.deepEqual(report.total, { visits: 15, signups: 10, confirmed: 1, rate: 10 / 15, paid: 3, organic: 7 }, "test left out");
  assert.ok(!report.codes.some((c) => c.code === "test"));
  assert.deepEqual(report.codes.slice(0, 4).map((c) => [c.code, c.visits, c.signups]), [["swxduqk", 10, 5], ["dxawqvy", 0, 2], ["hpuyabm", 1, 1], ["htgnnhw", 1, 0]], "most sign-ups, then visits");
  const launch = report.codes[0];
  assert.deepEqual({ rate: launch.rate, paid: launch.paid, organic: launch.organic, confirmed: launch.confirmed, boost: launch.boost }, { rate: 0.5, paid: 2, organic: 3, confirmed: 1, boost: { name: "Boost 1", start: "2026-12-07", end: "2026-12-11" } });
  const boost2 = report.codes[1];
  assert.deepEqual([boost2.paid, boost2.organic, boost2.rate], [1, 1, null], "no visits: no rate");
  assert.equal(report.codes.find((c) => c.code === "qzjzfvn").signups, 0, "codes with nothing yet are listed");
  assert.ok(report.codes.some((c) => c.code === "usbxrav"));
  assert.deepEqual(report.invites.map((c) => [c.code, c.label, c.signups]), [["frnd2345", "Sam’s link", 1]]);
  assert.deepEqual(report.unknown.map((c) => [c.code, c.label, c.channel, c.visits, c.signups]), [
    ["mystery-1", "Unknown (mystery-1)", "unknown", 2, 1],
    ["ghost", "Unknown (ghost)", "unknown", 1, 0],
  ]);

  // Weeks: Monday 7 Dec and Monday 14 Dec (this week); 5 and 6 Dec are before the first.
  assert.equal(report.weeksFrom, "2026-12-07");
  assert.deepEqual(report.weeks.map((w) => [w.start, w.end]), [["2026-12-07", "2026-12-13"], ["2026-12-14", "2026-12-20"]]);
  const first = report.weeks[0];
  assert.deepEqual([first.visits, first.signups, first.paid, first.organic], [13, 5, 2, 3]);
  assert.deepEqual(first.codes.find((c) => c.code === "swxduqk"), { code: "swxduqk", label: launch.label, visits: 9, signups: 3, confirmed: 0, rate: 3 / 9, paid: 2, organic: 1 });
  assert.ok(!first.codes.some((c) => c.code === "test"));
  assert.deepEqual(report.weeks[1].codes, []);
  assert.deepEqual(refReport({ now: new Date("2026-12-06T12:00:00Z") }).weeks, [], "nothing before the first Monday");
});

test("sign-ups store their code, label and channel; signing in again doesn't change them; admin only", async () => {
  // A stand-in for Resend, so the sign-in email "sends".
  const resend = createServer((req, res) => {
    req.resume();
    req.on("end", () => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ id: "email_1" }));
    });
  });
  await new Promise((r) => resend.listen(0, "127.0.0.1", r));
  after(() => resend.close());
  const env = { DB: fakeD1(), ADMIN_TOKEN: "admin-secret", RESEND_API_KEY: "re_test", MAIL_DOMAIN: "ahmadstrackr.me", RESEND_API_URL: `http://127.0.0.1:${resend.address().port}` };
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
  const join = (email, ref) => call("POST", "/api/login", { body: { email, from: ref ? { ref, page: "/signup" } : undefined }, ip: email });
  await join("a@gmail.com", "swxduqk");
  // An unknown code, in capitals with spaces: the sign-up still goes through, and keeps it (lowercased).
  const unknownJoin = await join("b@gmail.com", " NoPe123 ");
  assert.deepEqual([unknownJoin.status, unknownJoin.data.ok], [200, true]);
  await join("c@gmail.com", "test");
  await join("d@gmail.com");
  const stored = async (email) => env.DB.prepare("SELECT ref_code, ref_label, ref_channel FROM people WHERE email = ?1").bind(email).first();
  assert.deepEqual({ ...(await stored("a@gmail.com")) }, { ref_code: "swxduqk", ref_label: "Launch post (774 programmes, 650 firms)", ref_channel: "linkedin_profile" });
  assert.deepEqual({ ...(await stored("b@gmail.com")) }, { ref_code: "nope123", ref_label: "Unknown (nope123)", ref_channel: "unknown" });
  assert.deepEqual({ ...(await stored("d@gmail.com")) }, { ref_code: null, ref_label: null, ref_channel: null });
  // Signing in again later, from another post, keeps where they first came from
  // (the earlier request is cleared so this one isn't held back as a repeat).
  await env.DB.prepare("DELETE FROM link_requests").run();
  await call("POST", "/api/login", { body: { email: "a@gmail.com", from: { ref: "htgnnhw" } }, ip: "again" });
  assert.equal((await stored("a@gmail.com")).ref_code, "swxduqk");

  assert.equal((await call("GET", "/api/admin/ref-codes")).status, 401);
  const { status, data } = await call("GET", "/api/admin/ref-codes", { token: "admin-secret" });
  assert.equal(status, 200);
  assert.equal(data.total.signups, 2, "test is left out");
  assert.equal(data.codes.find((c) => c.code === "swxduqk").signups, 1);
  assert.deepEqual(data.unknown.map((u) => u.code), ["nope123"]);
});

test("one report for everyone: older sign-ups' codes, sites' own tags merged with the site, and no-code sign-ups by source", () => {
  const p = (from, created_at = "2026-12-08T09:00:00Z", ref_code = null) => ({ ref_code, signup_from: from && JSON.stringify(from), created_at, confirmed_at: null });
  const siteLabel = (json) => {
    const from = JSON.parse(json ?? "null");
    if (!from) return "Before this was recorded";
    if (from.ref === "share") return "A shared link";
    return from.site === "chatgpt.com" ? "ChatGPT" : from.site ? "Google" : "Direct";
  };
  const report = refReport({
    signups: [
      p({ ref: "SWXDUQK", page: "/" }, "2026-12-05T12:00:00Z"), // before codes were stored: read from where they came from
      p({ ref: "swxduqk" }, "2026-12-08T12:00:00Z", "swxduqk"),
      p({ ref: "chatgpt.com" }), // ChatGPT's own tag on its links
      p({ site: "chatgpt.com" }), // ChatGPT as the referrer
      p({ site: "google.com" }),
      p({ page: "/" }),
      p({ ref: "share" }),
      p(null, "2026-11-01T09:00:00Z"),
      p({ ref: "test" }),
    ],
    visits: [{ code: "chatgpt.com", created_at: "2026-12-08T08:00:00Z" }],
    siteLabel,
    now: new Date("2026-12-09T12:00:00Z"),
  });
  assert.equal(report.everyone, 8, "everyone but test");
  assert.equal(report.codes[0].code, "swxduqk");
  assert.equal(report.codes[0].signups, 2, "the sign-up from before codes were stored counts too");
  assert.deepEqual(report.unknown, [], "a site's own tag isn't an unknown code");
  assert.deepEqual(
    report.other.map((o) => [o.label, o.signups, o.visits]),
    [["ChatGPT", 2, 1], ["A shared link", 1, 0], ["Direct", 1, 0], ["Google", 1, 0], ["Before this was recorded", 1, 0]],
    "busiest first, before-records last",
  );
  const week = report.weeks[0];
  assert.deepEqual([week.everyone, week.fromLinks, week.paid], [6, 1, 1], "6 signed up that week, 1 through a link, in Boost 1");
  assert.deepEqual(week.other.map((o) => o.label), ["ChatGPT", "A shared link", "Direct", "Google"]);
});

test("visits are stored with their label and channel; the owner's Stats tab and the admin API get the report", async () => {
  const env = { DB: fakeD1(), ADMIN_TOKEN: "admin-secret" };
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
  for (const body of [{ code: "SWXDUQK", page: "/" }, { code: "swxduqk", page: "/signup" }, { code: "newpost9", page: "https://evil.example/" }, { code: "test" }, { code: "<script>" }, { code: 42 }, {}]) {
    const { status, data } = await call("POST", "/api/ref-visit", { body });
    assert.deepEqual([status, data], [200, { ok: true }], JSON.stringify(body));
  }
  const { results } = await env.DB.prepare("SELECT code, label, channel, page FROM ref_visits ORDER BY id").all();
  assert.deepEqual(
    results.map((r) => ({ ...r })),
    [
      { code: "swxduqk", label: "Launch post (774 programmes, 650 firms)", channel: "linkedin_profile", page: "/" },
      { code: "swxduqk", label: "Launch post (774 programmes, 650 firms)", channel: "linkedin_profile", page: "/signup" },
      { code: "newpost9", label: "Unknown (newpost9)", channel: "unknown", page: null },
      { code: "test", label: "Ref-tracking test, exclude from reports", channel: "internal_test", page: null },
    ],
    "lowercased; bad codes and other sites' pages left out",
  );

  // The owner, and someone else.
  await call("POST", "/api/admin/people", { token: "admin-secret", body: { people: [{ email: "me@example.com", owner: true }, { email: "sam@example.com" }] } });
  const token = async (email) => (await env.DB.prepare("SELECT token FROM people WHERE email = ?1").bind(email).first()).token;
  assert.equal((await call("GET", "/api/stats/refs", { token: await token("sam@example.com") })).status, 403);
  const { status, data } = await call("GET", "/api/stats/refs", { token: await token("me@example.com") });
  assert.equal(status, 200);
  assert.equal(data.total.visits, 3, "test left out");
  assert.equal(data.codes.find((c) => c.code === "swxduqk").visits, 2);
  assert.deepEqual(data.unknown.map((c) => [c.code, c.label, c.visits]), [["newpost9", "Unknown (newpost9)", 1]]);
  assert.deepEqual((await call("GET", "/api/admin/ref-codes", { token: "admin-secret" })).data, data);
});
