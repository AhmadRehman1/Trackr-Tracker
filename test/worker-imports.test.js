// The website's Worker runs on Cloudflare, not Node: anything it imports
// (site/src, and the shared rules it borrows from src/) must not reach Node's
// HTTP client (undici, through src/http.js), or the Worker fails to start
// ("Dynamic require of node:assert is not supported"). The build passes
// either way, so this walks the import graph to catch it before the browser
// tests or a deploy do.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const FORBIDDEN = new Set(["undici", "node:http", "node:https", "node:net", "node:dns"]);
const IMPORT = /(?:^|\n)\s*(?:import|export)\s[^;]*?\sfrom\s+["']([^"']+)["']|(?:^|\n)\s*import\s+["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']\s*\)/g;

/** Every file the Worker reaches from site/src/worker.js, and the path to each bare package it imports. */
function walk(entry) {
  const seen = new Map([[entry, null]]);
  const packages = [];
  const queue = [entry];
  while (queue.length) {
    const file = queue.shift();
    const code = readFileSync(file, "utf8");
    for (const m of code.matchAll(IMPORT)) {
      const spec = m[1] ?? m[2] ?? m[3];
      if (spec.startsWith(".")) {
        const target = resolve(dirname(file), spec);
        if (!existsSync(target) || seen.has(target)) continue;
        seen.set(target, file);
        if (/\.m?js$/.test(target)) queue.push(target);
      } else {
        packages.push({ spec, file });
      }
    }
  }
  return { seen, packages };
}

function chain(seen, file) {
  const path = [];
  for (let f = file; f; f = seen.get(f)) path.unshift(relative(root, f));
  return path.join(" → ");
}

test("the Worker imports nothing that only runs on Node", () => {
  const { seen, packages } = walk(resolve(root, "site/src/worker.js"));
  assert.ok(seen.size > 5, "the walk should find the Worker's own modules");
  const bad = packages
    .filter((p) => FORBIDDEN.has(p.spec))
    .map((p) => `${p.spec} via ${chain(seen, p.file)}`);
  const http = [...seen.keys()].filter((f) => f === resolve(root, "src/http.js")).map((f) => chain(seen, f));
  assert.deepEqual([...bad, ...http], []);
});
