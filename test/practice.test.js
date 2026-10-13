import { test } from "node:test";
import assert from "node:assert/strict";
import { detectTests, practiceLinks } from "../src/practice.js";
import { describeApplication, fromText, fromTrackr } from "../src/application.js";

test("detectTests finds named providers, not lookalike words", () => {
  assert.deepEqual(detectTests("Online test via SHL, then a HireVue and a Watson-Glaser test"), ["HireVue", "SHL", "Watson Glaser"]);
  assert.deepEqual(detectTests("Fresh thinking in the shell company space"), []);
  assert.deepEqual(detectTests(null), []);
});

test("a named provider gets its own practice page, instead of general ones", () => {
  const app = fromTrackr({ cv: true, process: ["OA", "HV", "INT"], notes: "OA is Cappfinity" });
  assert.deepEqual(
    describeApplication(app).practice.map((p) => [p.label, p.named]),
    [
      ["Cappfinity practice assessments", true],
      ["HireVue interview tips", false],
    ],
  );
});

test("an online test with no named provider gets general practice", () => {
  const app = fromText("Apply with your CV. You'll then complete a numerical reasoning test.");
  assert.deepEqual(
    practiceLinks(app).map((p) => p.label),
    ["SHL practice tests", "Cappfinity practice assessments"],
  );
  assert.ok(practiceLinks(app).every((p) => p.url.startsWith("https://")));
});

test("no tests, no practice links", () => {
  const app = fromTrackr({ cv: true, process: ["INT"] });
  assert.deepEqual(describeApplication(app).practice, []);
});
