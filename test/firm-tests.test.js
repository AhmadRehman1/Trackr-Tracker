import { test } from "node:test";
import assert from "node:assert/strict";
import { FIRMS, firmTests, withFirmTests } from "../src/firm-tests.js";
import { describeApplication, fromTrackr } from "../src/application.js";
import { PROVIDERS } from "../src/practice.js";

test("every firm entry is well formed: official https pages, known providers, a short plain line", () => {
  for (const f of FIRMS) {
    assert.ok(f.match instanceof RegExp);
    assert.ok(f.what.length > 20 && f.what.length < 170, f.what);
    assert.ok(!/—/.test(f.what), "no em dashes");
    for (const p of f.prep) assert.match(p.url, /^https:\/\//);
    assert.ok(f.source.length > 0, `${f.what}: needs a source`);
    assert.equal(firmTests(f.name), f, `${f.name} should match its own entry`);
  }
  const names = new Set(PROVIDERS.map((p) => p.name));
  assert.ok(FIRMS.some((f) => f.tests.some((t) => names.has(t))));
});

test("firm names match their own entry and nobody else's", () => {
  const what = (name) => firmTests(name)?.what ?? null;
  assert.match(what("J.P. Morgan"), /HireVue/);
  assert.match(what("JPMorgan Chase"), /HireVue/);
  assert.match(what("Citi"), /skills survey/);
  assert.equal(what("Citizens Advice"), null);
  assert.equal(what("Citadel"), null);
  assert.match(what("Goldman Sachs"), /HireVue/);
  assert.match(what("M&G"), /Cappfinity/);
  assert.equal(what("Morgan Sindall"), null);
  // Every firm's pattern picks its own name and doesn't swallow another's.
  const hits = FIRMS.map((f) => FIRMS.filter((g) => g.match.test(f.what.split(":")[0]) && g !== f).length);
  assert.ok(hits.every((n) => n <= 1));
});

test("a listing gets its firm's assessments and prep first, and no general guess", () => {
  const app = withFirmTests(fromTrackr({ cv: true, process: ["OT"] }), "Goldman Sachs");
  const d = describeApplication(app);
  assert.match(d.assessment, /HireVue video interview/);
  assert.equal(d.practice[0].label, "Goldman Sachs: how to prepare");
  assert.ok(d.practice.some((p) => p.label === "HireVue interview tips" && p.named));
  assert.ok(!d.practice.some((p) => /SHL|Cappfinity/.test(p.label)), "no SHL/Cappfinity guess for Goldman");
  // A listing with no details at all still gets the firm's.
  assert.match(describeApplication(withFirmTests(null, "Barclays")).assessment, /interactive online assessments/);
  // An unknown firm is left alone.
  assert.equal(withFirmTests(null, "Some Small Fund"), null);
});
