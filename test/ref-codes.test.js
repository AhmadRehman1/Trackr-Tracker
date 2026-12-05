// Campaign links (trackr_ref_codes.json): a sign-up's ?ref= is looked up and
// stored with it, and GET /api/admin/ref-codes counts sign-ups per code.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { fakeD1 } from "./helpers/fake-d1.js";
import worker from "../site/src/worker.js";
import { CODES, refFor, refReport } from "../site/src/refs.js";

test("the codes file parses, and every code has a label and a channel", () => {
  const file = JSON.parse(readFileSync(new URL("../trackr_ref_codes.json", import.meta.url), "utf8"));
  assert.deepEqual(CODES, file);
  for (const [code, ref] of Object.entries(CODES.refs)) {
    assert.match(code, /^[a-z]+$/, code);
    assert.ok(ref.label && ref.channel, code);
    if (ref.boost) assert.match(`${ref.boost.start} ${ref.boost.end}`, /^\d{4}-\d\d-\d\d \d{4}-\d\d-\d\d$/, code);
  }
});

test("a known code gets its label and channel; an unknown one is kept as it came", () => {
  assert.deepEqual(refFor("swxduqk"), { code: "swxduqk", label: "Launch post (774 programmes, 650 firms)", channel: "linkedin_profile" });
  assert.deepEqual(refFor("  SWXDUQK "), refFor("swxduqk"), "trimmed, any case");
  assert.deepEqual(refFor("Mystery-1"), { code: "Mystery-1", label: "unknown", channel: "unknown" });
  assert.deepEqual(refFor("toString"), { code: "toString", label: "unknown", channel: "unknown" }, "not fooled by Object's own names");
  assert.equal(refFor(""), null);
  assert.equal(refFor(undefined), null);
});

test("the report counts per code, leaves out test, and splits boosted posts by date", () => {
  const row = (ref_code, created_at, confirmed_at = null) => ({ ref_code, created_at, confirmed_at });
  const report = refReport([
    row("swxduqk", "2026-12-05T10:00:00Z", "2026-12-05T10:05:00Z"),
    row("swxduqk", "2026-12-08T00:30:00Z"), // first minute of Boost 1 in London
    row("swxduqk", "2026-12-11T23:59:00Z"), // last minute of it
    row("swxduqk", "2026-12-12T00:01:00Z"),
    row("dxawqvy", "2027-01-04T12:00:00Z"),
    row("dxawqvy", "2027-01-06T12:00:00Z"),
    row("hpuyabm", "2026-12-06T09:00:00Z"),
    row("test", "2026-12-06T09:00:00Z"),
    row("Mystery-1", "2026-12-06T09:00:00Z"),
  ]);
  assert.equal(report.total, 8, "test is left out");
  assert.equal(report.fromCampaign, 7);
  assert.ok(!report.codes.some((c) => c.code === "test"));
  assert.deepEqual(report.codes.slice(0, 3).map((c) => [c.code, c.signups]), [["swxduqk", 4], ["dxawqvy", 2], ["hpuyabm", 1]], "most sign-ups first");
  assert.equal(report.codes.find((c) => c.code === "qzjzfvn").signups, 0, "codes with none yet are listed");
  const launch = report.codes[0];
  assert.equal(launch.confirmed, 1);
  assert.deepEqual(launch.split.map((s) => [s.name, s.signups]), [["Boost 1", 2], ["organic", 2]]);
  assert.deepEqual(report.codes[1].split.map((s) => [s.name, s.signups]), [["Boost 2", 1], ["organic", 1]]);
  assert.equal(report.codes[2].split, undefined, "only boosted posts are split");
  assert.deepEqual(report.unknown, [{ code: "Mystery-1", label: "unknown", channel: "unknown", signups: 1, confirmed: 0 }]);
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
  await join("b@gmail.com", "nope123");
  await join("c@gmail.com", "test");
  await join("d@gmail.com");
  const stored = async (email) => env.DB.prepare("SELECT ref_code, ref_label, ref_channel FROM people WHERE email = ?1").bind(email).first();
  assert.deepEqual({ ...(await stored("a@gmail.com")) }, { ref_code: "swxduqk", ref_label: "Launch post (774 programmes, 650 firms)", ref_channel: "linkedin_profile" });
  assert.deepEqual({ ...(await stored("b@gmail.com")) }, { ref_code: "nope123", ref_label: "unknown", ref_channel: "unknown" });
  assert.deepEqual({ ...(await stored("d@gmail.com")) }, { ref_code: null, ref_label: null, ref_channel: null });
  // Signing in again later, from another post, keeps where they first came from
  // (the earlier request is cleared so this one isn't held back as a repeat).
  await env.DB.prepare("DELETE FROM link_requests").run();
  await call("POST", "/api/login", { body: { email: "a@gmail.com", from: { ref: "htgnnhw" } }, ip: "again" });
  assert.equal((await stored("a@gmail.com")).ref_code, "swxduqk");

  assert.equal((await call("GET", "/api/admin/ref-codes")).status, 401);
  const { status, data } = await call("GET", "/api/admin/ref-codes", { token: "admin-secret" });
  assert.equal(status, 200);
  assert.equal(data.total, 2, "test is left out");
  assert.equal(data.codes.find((c) => c.code === "swxduqk").signups, 1);
  assert.deepEqual(data.unknown.map((u) => u.code), ["nope123"]);
});
