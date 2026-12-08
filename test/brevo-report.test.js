import { test } from "node:test";
import assert from "node:assert/strict";
import { BLOCK_REASONS, describeBrevo, readBrevo } from "../src/brevo-report.js";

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
  const { lines, warning } = describeBrevo({ events, blocked, domain: { authenticated: false, verified: true } }, mask, { domainName: "ahmadstrackr.me", now: NOW });
  assert.equal(lines[0], "Brevo, last day: 6 addresses emailed, 2 delivered, 1 deferred, 0 soft-bounced, 1 bounced, 1 blocked by Brevo, 1 marked as spam, 0 unsubscribed.");
  assert.deepEqual(lines.slice(1, 5).sort(), ["  d***@kcl.ac.uk blocked by Brevo", "  g***@exeter.ac.uk bounced", "  j***@gmail.com marked as spam", "  w***@warwick.ac.uk deferred"]);
  assert.match(lines.join("\n"), /Brevo won't deliver to 2 addresses \(it accepts the emails and drops them\): d\*\*\*@kcl\.ac\.uk \(they marked an email as spam, since 2026-12-05\), b\*\*\*@ic\.ac\.uk \(the address bounced/);
  assert.match(lines.at(-1), /ahmadstrackr\.me is NOT authenticated, verified/);
  // The owner hears about it: lost emails, recent blocks (not ones older than 30 days), and the domain.
  assert.match(warning, /^Morning emails: 3 of the last day's emails didn't arrive/);
  assert.match(warning, /Brevo has stopped delivering to 1 address in the last 30 days, though the daily run still "emails" them: d\*\*\*@kcl\.ac\.uk/);
  assert.match(warning, /Brevo isn't authenticated for ahmadstrackr\.me/);
  assert.ok(Object.keys(BLOCK_REASONS).includes("unsubscribedViaEmail"));
});

test("all delivered, nothing blocked and the domain authenticated: nothing for the owner", () => {
  const { lines, warning } = describeBrevo(
    { events: [ev("ok@gmail.com", "delivered")], blocked: [], domain: { authenticated: true, verified: true } },
    mask,
    { domainName: "ahmadstrackr.me", now: NOW },
  );
  assert.equal(warning, null);
  assert.ok(lines.includes("Brevo isn't blocking any address."));
});
