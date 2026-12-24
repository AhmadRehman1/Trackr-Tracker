import { test } from "node:test";
import assert from "node:assert/strict";
import { BLOCK_REASONS, brevoMisses, describeBrevo, readBrevo } from "../src/brevo-report.js";

// What became of the morning emails after Brevo accepted them
// (src/brevo-report.js): people said the emails "just stop" after a few
// days, while every run logged "Emailed" for them.

const NOW = new Date("2026-12-08T05:50:00Z");
const mask = (a) => a.replace(/^(.).*@/, "$1***@");
const ev = (email, event, date = "2026-12-07T05:47:00Z") => ({ email, event, date, messageId: `<${email}-${event}>` });

test("readBrevo asks for the last day's events (every page), the blocked addresses and our domain", async () => {
  const asked = [];
  const pages = [
    { events: Array.from({ length: 2500 }, (_, i) => ev(`p${i}@x.test`, "delivered")) },
    { events: [ev("late@x.test", "delivered"), ev("old@x.test", "delivered", "2026-12-06T01:00:00Z")] },
  ];
  const get = async (path) => {
    asked.push(path);
    if (path.startsWith("/smtp/statistics/events")) return pages.shift();
    if (path.startsWith("/smtp/blockedContacts")) return { count: 1, contacts: [{ email: "amy@kcl.ac.uk", reason: { code: "contactFlaggedAsSpam" }, blockedAt: "2026-12-05T10:00:00Z" }] };
    if (path === "/senders/domains") return { domains: [{ domain_name: "ahmadstrackr.me", authenticated: false, verified: true }] };
    throw new Error(`unexpected ${path}`);
  };
  const seen = await readBrevo({ domain: "ahmadstrackr.me", now: NOW, get });
  assert.equal(seen.events.length, 2501, "both pages, and nothing from before the last day");
  assert.match(asked[0], /^\/smtp\/statistics\/events\?startDate=2026-12-07&endDate=2026-12-08&limit=2500&offset=0/);
  assert.match(asked[1], /offset=2500/);
  assert.equal(seen.blocked.length, 1);
  assert.deepEqual(seen.domain, { authenticated: false, verified: true });
});

test("the report: each address's worst outcome, who Brevo won't deliver to and why, and the domain", () => {
  const events = [
    ev("ok@gmail.com", "requests"),
    ev("ok@gmail.com", "delivered"),
    // Deferred, then delivered: a delivery.
    ev("slow@ucl.ac.uk", "deferred"),
    ev("slow@ucl.ac.uk", "delivered"),
    ev("gone@exeter.ac.uk", "hardBounces"),
    ev("drop@kcl.ac.uk", "blocked"),
    ev("junk@gmail.com", "delivered"),
    ev("junk@gmail.com", "spam"),
    ev("wait@warwick.ac.uk", "deferred"),
  ];
  const blocked = [
    { email: "drop@kcl.ac.uk", reason: { code: "contactFlaggedAsSpam" }, blockedAt: "2026-12-05T10:00:00Z" },
    { email: "bad@ic.ac.uk", reason: { code: "hardBounce" }, blockedAt: "2026-10-01T10:00:00Z" },
  ];
  const { lines, warning } = describeBrevo({ events, blocked, domain: { authenticated: false, verified: true } }, mask, { domainName: "ahmadstrackr.me" });
  assert.equal(lines[0], "Brevo, last day: 6 addresses emailed, 2 delivered, 1 deferred, 0 soft-bounced, 1 bounced, 1 blocked by Brevo, 1 marked as spam, 0 unsubscribed.");
  assert.deepEqual(lines.slice(1, 5).sort(), ["  d***@kcl.ac.uk blocked by Brevo", "  g***@exeter.ac.uk bounced", "  j***@gmail.com marked as spam", "  w***@warwick.ac.uk deferred"]);
  assert.match(lines.join("\n"), /Brevo won't deliver to 2 addresses \(it accepts the emails and drops them\): d\*\*\*@kcl\.ac\.uk \(they marked an email as spam, since 2026-12-05\), b\*\*\*@ic\.ac\.uk \(the address bounced/);
  assert.match(lines.at(-1), /ahmadstrackr\.me is NOT authenticated, verified/);
  // The owner hears about the domain, which they can fix; one person's bounce or spam report is only in the log.
  assert.doesNotMatch(warning, /arrive|stopped delivering|\*\*\*/);
  assert.match(warning, /Brevo isn't authenticated for ahmadstrackr\.me/);
  assert.ok(Object.keys(BLOCK_REASONS).includes("unsubscribedViaEmail"));
});

test("the owner hears when many emails are lost at once, not when a few are", () => {
  const day = (lost, fine) => ({
    events: [...Array.from({ length: lost }, (_, i) => ev(`gone${i}@x.test`, "hardBounces")), ...Array.from({ length: fine }, (_, i) => ev(`ok${i}@x.test`, "delivered"))],
    blocked: [{ email: "drop@kcl.ac.uk", reason: { code: "contactFlaggedAsSpam" }, blockedAt: "2026-12-05T10:00:00Z" }],
    domain: { authenticated: true, verified: true },
  });
  const warned = (...counts) => describeBrevo(day(...counts), mask).warning;
  assert.equal(warned(0, 88), null, "someone blocked for a spam report isn't news every morning");
  assert.equal(warned(1, 88), null);
  assert.equal(warned(3, 2), null, "a handful, however few were sent");
  assert.equal(warned(6, 94), null, "under a tenth of them");
  assert.match(warned(12, 76), /^Morning emails: 12 of the last day's emails didn't arrive/);
});

test("all delivered, nothing blocked and the domain authenticated: nothing for the owner", () => {
  const { lines, warning } = describeBrevo(
    { events: [ev("ok@gmail.com", "delivered")], blocked: [], domain: { authenticated: true, verified: true } },
    mask,
    { domainName: "ahmadstrackr.me" },
  );
  assert.equal(warning, null);
  assert.ok(lines.includes("Brevo isn't blocking any address."));
});

test("readBrevo also reads a week of outcomes (not opens or clicks) and every page of blocked addresses", async () => {
  const asked = [];
  const get = async (path) => {
    asked.push(path);
    if (path.includes("&event=hardBounces")) return { events: [ev("gone@ucl.ac.uk", "hardBounces", "2026-12-03T05:47:00Z")] };
    if (path.startsWith("/smtp/statistics/events")) return { events: [] };
    if (path.startsWith("/smtp/blockedContacts")) {
      const offset = Number(/offset=(\d+)/.exec(path)[1]);
      return { contacts: Array.from({ length: offset === 0 ? 100 : 3 }, (_, i) => ({ email: `b${offset + i}@x.test`, reason: { code: "hardBounce" } })) };
    }
    throw new Error(`unexpected ${path}`);
  };
  const seen = await readBrevo({ now: NOW, get });
  assert.equal(seen.blocked.length, 103, "both pages of blocked addresses");
  assert.deepEqual(seen.history.map((e) => e.email), ["gone@ucl.ac.uk"]);
  const weekly = asked.filter((p) => p.includes("&event="));
  assert.deepEqual(weekly.map((p) => /event=(\w+)/.exec(p)[1]), ["delivered", "hardBounces", "softBounces", "blocked", "deferred", "spam", "unsubscribed"]);
  assert.ok(weekly.every((p) => p.includes("startDate=2026-11-30&endDate=2026-12-08")), weekly[0]);
});

test("who Brevo isn't reaching goes another way; who unsubscribed or reported spam doesn't", () => {
  const history = [
    // Delivered, then bounced at the next email: not reached.
    ev("uni@exeter.ac.uk", "delivered", "2026-12-03T05:47:00Z"),
    ev("uni@exeter.ac.uk", "hardBounces", "2026-12-04T05:47:00Z"),
    // Bounced once, delivered since: fine.
    ev("back@kcl.ac.uk", "softBounces", "2026-12-04T05:47:00Z"),
    ev("back@kcl.ac.uk", "delivered", "2026-12-07T05:47:00Z"),
    // Deferred and never delivered: not reached.
    ev("Slow@Warwick.ac.uk", "deferred", "2026-12-07T05:47:00Z"),
    // Deferred, then delivered the same morning: fine.
    ev("late@gmail.com", "deferred", "2026-12-07T05:47:00Z"),
    ev("late@gmail.com", "delivered", "2026-12-07T06:30:00Z"),
    // Brevo dropping it: blocked, for a reason found in the blocked list.
    ev("bounced@ic.ac.uk", "blocked", "2026-12-07T05:47:00Z"),
    ev("left@gmail.com", "blocked", "2026-12-07T05:47:00Z"),
    // Reported as spam: theirs stay stopped, even with a bounce on record.
    ev("junk@gmail.com", "softBounces", "2026-12-06T05:47:00Z"),
    ev("junk@gmail.com", "spam", "2026-12-06T09:00:00Z"),
    ev("ok@gmail.com", "delivered", "2026-12-07T05:47:00Z"),
  ];
  const blocked = [
    { email: "bounced@ic.ac.uk", reason: { code: "hardBounce" } },
    { email: "left@gmail.com", reason: { code: "unsubscribedViaEmail" } },
    { email: "hand@qmul.ac.uk", reason: { code: "adminBlocked" } },
    { email: "odd@bath.ac.uk", reason: { code: "somethingNew" } },
  ];
  const { missed, optedOut } = brevoMisses({ history, blocked });
  assert.deepEqual([...missed].sort(), ["bounced@ic.ac.uk", "slow@warwick.ac.uk", "uni@exeter.ac.uk"]);
  assert.deepEqual([...optedOut].sort(), ["hand@qmul.ac.uk", "junk@gmail.com", "left@gmail.com", "odd@bath.ac.uk"]);
  assert.deepEqual([...brevoMisses({}).missed], [], "nothing read: nobody goes around Brevo");
});

test("readBrevo: a 429 from Brevo is waited out and asked again, so the report isn't lost (20 Dec)", async () => {
  const { readBrevo } = await import("../src/brevo-report.js");
  let refusals = 2;
  const waits = [];
  const get = async (path) => {
    if (path.startsWith("/smtp/statistics/events") && refusals > 0) {
      refusals--;
      throw Object.assign(new Error("GET failed: 429 "), { status: 429 });
    }
    return path.startsWith("/smtp/blockedContacts") ? { contacts: [] } : { events: [] };
  };
  const report = await readBrevo({ get, wait: async (ms) => waits.push(ms), now: new Date("2026-12-20T06:00:00Z") });
  assert.deepEqual(report.events, []);
  assert.deepEqual(waits, [2_000, 5_000]);
  // Other failures, and a 429 that doesn't stop, still fail the report.
  const always = async () => { throw Object.assign(new Error("429"), { status: 429 }); };
  await assert.rejects(readBrevo({ get: always, wait: async () => {} }));
});
