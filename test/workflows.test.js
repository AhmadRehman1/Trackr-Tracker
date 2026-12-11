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
