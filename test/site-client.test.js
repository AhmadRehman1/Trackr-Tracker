import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import worker from "../site/src/worker.js";
import { fakeD1 } from "./helpers/fake-d1.js";
import {
  adminTokenFor,
  doneKeys,
  fetchPeople,
  importProgress,
  personLink,
  rotateLink,
  siteConfig,
  siteConfigured,
  syncPeople,
  toListing,
  uploadListings,
} from "../src/site.js";

// The real worker code, served over HTTP with a fake D1, like `wrangler dev`.
async function localSite() {
  const env = { DB: fakeD1(), ADMIN_TOKEN: "admin" };
  const server = createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const response = await worker.fetch(
      new Request(`http://127.0.0.1${req.url}`, { method: req.method, headers: req.headers, body: raw || undefined }),
      env,
    );
    res.writeHead(response.status, { "Content-Type": "application/json" });
    res.end(await response.text());
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  return { url, cfg: { url, adminToken: "admin" }, close: () => new Promise((r) => server.close(r)) };
}

const ENTRIES = Array.from({ length: 120 }, (_, i) => ({
  key: i === 0 ? "higherin:0" : `trackr:${i}`,
  company: `Firm ${i}`,
  title: "Spring Insight",
  url: `https://x.test/${i}`,
  kind: "Spring week",
  notOnTrackr: i === 0,
  application: { basis: "trackr", materials: [{ name: "CV", optional: false }], stages: ["Online test"], noProcess: false, rolling: null, conversion: null, acceptance: null, note: null, tests: ["SHL"] },
}));

test("siteConfig needs either the Cloudflare secrets or an explicit URL and token", async () => {
  assert.equal(siteConfigured({}), false);
  assert.equal(await siteConfig({ CLOUDFLARE_API_TOKEN: "t" }), null);
  assert.deepEqual(await siteConfig({ TRACKER_URL: "http://localhost:8787/", TRACKER_ADMIN_TOKEN: "a" }), {
    url: "http://localhost:8787",
    adminToken: "a",
  });
  // Same derivation as the deploy workflow: printf 'trackr-admin:%s' "$TOKEN" | sha256sum
  assert.equal(adminTokenFor("abc"), "725638d030539a537b0d075300fc934877636a8ea709fb171fc0cfc62fda4029");
});

test("siteConfig uses your own domain when TRACKER_DOMAIN is set", async () => {
  const cfg = await siteConfig({ CLOUDFLARE_API_TOKEN: "cf-token", CLOUDFLARE_ACCOUNT_ID: "acc", TRACKER_DOMAIN: " https://AhmadsTrackr.me/ " });
  assert.deepEqual(cfg, { url: "https://ahmadstrackr.me", adminToken: adminTokenFor("cf-token") });
});

test("siteConfig finds the workers.dev address from the Cloudflare account", async () => {
  const server = createServer((req, res) => {
    assert.equal(req.headers.authorization, "Bearer cf-token");
    assert.equal(req.url, "/accounts/acc/workers/subdomain");
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ success: true, result: { subdomain: "ahmad" } }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const cfg = await siteConfig({
      CLOUDFLARE_API_TOKEN: " cf-token\n",
      CLOUDFLARE_ACCOUNT_ID: "acc",
      CLOUDFLARE_API_URL: `http://127.0.0.1:${server.address().port}`,
    });
    assert.deepEqual(cfg, { url: "https://first-year-tracker.ahmad.workers.dev", adminToken: adminTokenFor("cf-token") });
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test("toListing keeps what the page shows, including practice links", () => {
  const l = toListing(ENTRIES[0], { higherin: "Higherin" });
  assert.equal(l.via, "Higherin");
  assert.equal(l.notOnTrackr, true);
  assert.equal(l.apply.applyWith, "CV");
  assert.deepEqual(l.apply.practice.map((p) => [p.label, p.named]), [["SHL practice tests", true]]);
  assert.equal(toListing(ENTRIES[1]).via, null);
});

test("the watcher uploads listings in chunks, syncs people and reads their progress", async () => {
  const site = await localSite();
  try {
    assert.deepEqual(await uploadListings(site.cfg, ENTRIES), { uploaded: 120, retired: 0 });
    // Next run: one has closed.
    // Next run, Higherin is down: its listing isn't retired.
    assert.deepEqual(await uploadListings(site.cfg, ENTRIES.slice(1), {}, ["trackr"]), { uploaded: 119, retired: 0 });
    // The run after, it loads and that listing has really closed.
    assert.deepEqual(await uploadListings(site.cfg, ENTRIES.slice(1), {}, ["trackr", "higherin"]), { uploaded: 119, retired: 1 });

    const people = await syncPeople(site.cfg, [
      { email: "me@x.com", name: null, owner: true },
      { email: "sam@x.com", name: "Sam", owner: false },
    ]);
    assert.equal(people.length, 2);
    const [me, sam] = people;
    assert.equal(personLink(site.cfg, me), `${site.url}/#t=${me.token}`);

    assert.equal(await importProgress(site.cfg, me, { "trackr:1": "applied", "trackr:2": "applied" }), 2);
    // Sam marks one on the page.
    const res = await fetch(`${site.url}/api/progress/trackr%3A3`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${sam.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ status: "not_interested" }),
    });
    assert.equal(res.status, 200);

    const after = await fetchPeople(site.cfg);
    assert.deepEqual([...doneKeys(after[0])].sort(), ["trackr:1", "trackr:2"]);
    assert.deepEqual([...doneKeys(after[1])], ["trackr:3"]);

    const token = await rotateLink(site.cfg, sam);
    assert.notEqual(token, sam.token);
  } finally {
    await site.close();
  }
});
