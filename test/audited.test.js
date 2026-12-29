import { test } from "node:test";
import assert from "node:assert/strict";
import { applyAudit, applyAuditedCopies, auditedClosed, auditedSectors } from "../src/audited.js";
import { AUDITED } from "../src/audited-dec-26.js";
import { dropClosed } from "../src/pipeline.js";
import { SECTOR_IDS } from "../site/app/src/lib/sectors.js";

const now = new Date("2026-12-27T06:00:00Z");
const E = (key, title, extra = {}) => ({ key, company: "Acme", title, url: `https://acme.test/${key}-12345`, kind: "Placement", deadline: null, opening: null, details: null, ...extra });
const audited = {
  "trackr:a": { firm: "Acme", title: "Lab Placement", open: true, deadline: "2027-01-04", newUrl: "https://acme.test/lab" },
  "trackr:b": { firm: "Acme", title: "Old Scheme 2027", closed: true },
  "trackr:c": { firm: "Acme", title: "Chemist Placement", duplicateOf: "trackr:a", sectors: ["engineering", "finance"] },
};

test("the audit's date, link and 'open' replace what a site said", () => {
  const r = [{ entries: [E("trackr:a", "Lab Placement", { opening: { lastYear: "2025-11-01" }, details: "Not open yet here" })] }];
  applyAudit(r, { audited, now });
  const [e] = r[0].entries;
  assert.deepEqual([e.deadline, e.url, e.opening, e.checkedOpen], ["2027-01-04", "https://acme.test/lab", null, true]);
});

test("a closed one goes, and so does another site's copy of it", () => {
  const r = [{ entries: [E("trackr:b", "Old Scheme 2027")] }, { entries: [E("targetjobs:b2", "Old Scheme 2027")] }];
  applyAudit(r, { audited, now });
  dropClosed(r, now);
  assert.deepEqual(r.map((x) => x.entries.length), [0, 0]);
  const late = [{ entries: [E("trackr:b", "Old Scheme 2027")] }];
  assert.equal(applyAudit(late, { audited, now, last: true }).length, 1);
});

test("a different programme under the same key, and next season, are left alone", () => {
  const other = [{ entries: [E("trackr:b", "Marketing Placement")] }];
  assert.equal(applyAudit(other, { audited, now, last: true }).length, 0);
  const next = [{ entries: [E("trackr:b", "Old Scheme 2027")] }];
  assert.equal(applyAudit(next, { audited, now: new Date("2027-09-01T06:00:00Z"), last: true }).length, 0);
});

test("one found closed comes off by its key, even when its page is never read again", () => {
  // Bosch's adverts, 26 to 29 Dec 2026: no run had them, so the site kept showing two that had closed.
  assert.deepEqual(auditedClosed([{ entries: [E("trackr:a", "Lab Placement")] }, { error: new Error("down") }], { audited, now }), ["trackr:b"]);
  // Not a new programme that has the same key, nor next season.
  assert.deepEqual(auditedClosed([{ entries: [E("trackr:b", "Marketing Placement")] }], { audited, now }), []);
  assert.deepEqual(auditedClosed([], { audited, now: new Date("2027-09-01T06:00:00Z") }), []);
  const bosch = ["firm-boards:smartrecruiters-BoschGroup-743999836682599", "firm-boards:smartrecruiters-BoschGroup-744000165047429"];
  assert.ok(bosch.every((key) => auditedClosed([], { now }).includes(key)));
});

test("repeats become copies, and lists are set", () => {
  const r = [{ entries: [E("trackr:a", "Lab Placement"), E("trackr:c", "Chemist Placement", { sectors: ["tech"] })] }];
  applyAuditedCopies(r, { audited, now });
  const [a, c] = r[0].entries;
  assert.equal(c.duplicateOf, a);
  auditedSectors(c, { audited, now });
  assert.deepEqual(c.sectors, ["finance", "engineering"]);
});

test("every audited entry is one the run can use", () => {
  for (const [key, a] of Object.entries(AUDITED)) {
    assert.match(key, /^[a-z]+(?:-[a-z]+)*:.+/);
    assert.ok(a.firm && a.title && a.why, key);
    for (const d of [a.deadline, a.opens]) if (d) assert.match(d, /^202[67]-\d\d-\d\d$/, key);
    if (a.newUrl) assert.ok(new URL(a.newUrl).protocol === "https:", key);
    if (a.sectors) assert.ok(a.sectors.length && a.sectors.every((s) => SECTOR_IDS.includes(s)), key);
    if (a.duplicateOf) assert.notEqual(a.duplicateOf, key);
  }
});
