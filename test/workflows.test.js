// Checks on the GitHub Actions workflows that tests elsewhere can't catch.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dir = resolve(root, ".github/workflows");
const workflows = readdirSync(dir)
  .filter((f) => f.endsWith(".yml"))
  .map((f) => ({ name: f, text: readFileSync(resolve(dir, f), "utf8") }));

// The browser jobs run in Playwright's image, whose browsers belong to one
// Playwright version: an image older or newer than the installed package
// can't find them, and every browser test fails. Bump both together.
test("the Playwright image matches the installed Playwright", () => {
  const lock = JSON.parse(readFileSync(resolve(root, "package-lock.json"), "utf8"));
  const installed = lock.packages["node_modules/playwright"].version;
  const images = workflows.flatMap(({ name, text }) =>
    [...text.matchAll(/mcr\.microsoft\.com\/playwright:v([\d.]+)-/g)].map((m) => ({ name, version: m[1] })),
  );
  assert.ok(images.length >= 3, "test.yml and smoke.yml run in the image");
  for (const { name, version } of images) {
    assert.equal(version, installed, `${name} uses playwright:v${version}, package-lock.json has ${installed}`);
  }
});

// npm ci installs exactly what package-lock.json says; npm install can pick
// up a newer version on a scheduled run that nobody is watching.
test("workflows install packages with npm ci", () => {
  const loose = workflows.filter(({ text }) => /\bnpm install\b(?!-)/.test(text)).map((w) => w.name);
  assert.deepEqual(loose, []);
});

// The live-site checks run after a deploy only if its "Deploy" step ran
// (smoke.yml asks GitHub), so renaming that step would quietly stop them.
test("the deploy step keeps the name the live-site checks look for", () => {
  const deploy = workflows.find((w) => w.name === "deploy-site.yml").text;
  const smoke = workflows.find((w) => w.name === "smoke.yml").text;
  assert.match(deploy, /\n      - name: Deploy\n/);
  assert.match(smoke, /select\(\.name == "Deploy"/);
});

// A scheduled job that fails opens an issue (scripts/report-run.sh); the
// watcher's 6am run mustn't be held up by the test suite.
test("the morning watcher reports failures and doesn't run the tests", () => {
  const watcher = workflows.find((w) => w.name === "spring-week-check.yml").text;
  assert.match(watcher, /scripts\/report-run\.sh failed/);
  assert.match(watcher, /scripts\/report-run\.sh passed/);
  assert.doesNotMatch(watcher, /run: npm test/);
});

// The browser and speed jobs use most of the Actions minutes; a merged commit
// already passed them on its pull request, so main doesn't run them again.
test("the browser and speed jobs run on pull requests only", () => {
  const tests = workflows.find((w) => w.name === "test.yml").text;
  for (const job of ["browser", "speed"]) {
    const body = tests.split(new RegExp(`\\n  ${job}:\\n`))[1]?.split(/\n  [a-z-]+:\n/)[0] ?? "";
    assert.match(body, /(^|\n)    if: github\.event_name == 'pull_request'\n/, `${job} job`);
  }
});

// The daytime refresh must never email anyone or hold up the morning run.
test("the daytime refresh has no email keys, its own queue, and only refreshes", () => {
  const refresh = workflows.find((w) => w.name === "refresh-listings.yml").text;
  const watcher = workflows.find((w) => w.name === "spring-week-check.yml").text;
  assert.match(refresh, /run: npm run check -- --refresh-listings\n/);
  assert.doesNotMatch(refresh, /BREVO|RESEND|SMTP|AWS_|FRIENDS_EMAILS/);
  const group = (text) => /\n  group: (.+)\n/.exec(text)[1];
  assert.notEqual(group(refresh), group(watcher));
  assert.match(refresh, /scripts\/report-run\.sh failed "The daytime refresh is failing"/);
});
