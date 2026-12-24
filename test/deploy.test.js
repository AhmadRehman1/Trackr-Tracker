import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, writeFileSync, chmodSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { adminTokenFor } from "../src/site.js";

// Runs site/deploy.sh against a fake Cloudflare API, with a stub `wrangler`
// that records its arguments (and what's piped to it), and a fake live site.

const SITE_DIR = new URL("../site/", import.meta.url).pathname;
// The schedules deploy.sh asks for: what Cloudflare holds after a good deploy.
const SCHEDULES = JSON.parse(/\nSCHEDULES='(\[[^\]]*\])'\n/.exec(readFileSync(join(SITE_DIR, "deploy.sh"), "utf8"))[1]);

async function fakeCloudflare({ token = "cf-token", subdomain = "ahmad", databases = [], acceptAdmin = true, zones = [], schedules = SCHEDULES, dns = [], resendDomains = [{ name: "ahmadstrackr.me", status: "verified" }] } = {}) {
  const calls = [];
  const added = [];
  const server = createServer((req, res) => {
    const send = (status, body) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(body));
    };
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      calls.push(`${req.method} ${req.url}`);
      // The live site, for the final check.
      if (req.url === "/") return send(200, {});
      // Resend's API, asked which domains are verified.
      if (req.url === "/resend/domains") {
        if (resendDomains === "restricted") return send(401, { name: "restricted_api_key", message: "This API key is restricted to only send emails" });
        return send(200, { object: "list", data: resendDomains });
      }
      if (req.url === "/api/admin/people") {
        const ok = acceptAdmin && req.headers.authorization === `Bearer ${adminTokenFor(token)}`;
        return send(ok ? 200 : 401, {});
      }
      if (req.headers.authorization !== `Bearer ${token}`) {
        return send(401, { success: false, errors: [{ message: "Invalid API Token" }] });
      }
      const fail = (message) => send(403, { success: false, errors: [{ message }] });
      if (req.url === "/user/tokens/verify") return send(200, { success: true, result: { status: "active" } });
      if (req.url.startsWith("/zones?")) {
        if (zones === "forbidden") return fail("Authentication error");
        const name = new URL(req.url, "http://x").searchParams.get("name");
        return send(200, { success: true, result: zones.filter((z) => z.name === name) });
      }
      if (req.url.startsWith("/zones/zone-1/dns_records")) {
        if (req.method === "POST") {
          added.push(JSON.parse(raw));
          return send(200, { success: true, result: {} });
        }
        const name = new URL(req.url, "http://x").searchParams.get("name");
        return send(200, { success: true, result: dns.filter((r) => r.name === name) });
      }
      if (req.url === "/accounts/acc/workers/scripts/first-year-tracker/schedules") {
        return send(200, { success: true, result: { schedules: schedules.map((cron) => ({ cron })) } });
      }
      if (req.url === "/accounts/acc/workers/subdomain") {
        return send(200, { success: true, result: subdomain ? { subdomain } : {} });
      }
      if (req.url.startsWith("/accounts/acc/d1/database")) {
        if (databases === "forbidden") return fail("Authentication error");
        if (req.method === "POST") {
          const db = { uuid: "new-db-uuid", name: JSON.parse(raw).name };
          databases.push(db);
          return send(200, { success: true, result: db });
        }
        return send(200, { success: true, result: databases });
      }
      fail(`Could not route to ${req.url}`);
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  return { url, calls, added, close: () => new Promise((r) => server.close(r)) };
}

function run(cf, env = {}) {
  const dir = mkdtempSync(join(tmpdir(), "deploy-"));
  cpSync(SITE_DIR, dir, { recursive: true, filter: (src) => !/\.wrangler|node_modules|\/dist(\/|$)/.test(src) });
  const log = join(dir, "wrangler.log");
  const stub = join(dir, "wrangler-stub.sh");
  writeFileSync(
    stub,
    // FAIL_AI_DEPLOY: refuse to deploy while wrangler.toml binds Workers AI, as Cloudflare does for a token without its permission.
    // FAIL_CRON_LIMIT: refuse the scheduler times, as Cloudflare's free plan does past 5 cron triggers.
    `#!/usr/bin/env bash\nif [ "$1" = "deploy" ] && [ -n "$FAIL_CRON_LIMIT" ]; then echo "$* (refused: crons)" >> "${log}"; echo "This account has reached the Workers Free limit of 5 cron triggers per account."; exit 1; fi\nif [ "$1" = "deploy" ] && [ -n "$FAIL_AI_DEPLOY" ] && grep -q '^\\[ai\\]$' wrangler.toml; then echo "$* (refused: AI)" >> "${log}"; exit 1; fi\nif [ "$1 $2" = "secret put" ]; then echo "$* <<< $(cat)" >> "${log}"; else echo "$*" >> "${log}"; fi\n`,
  );
  chmodSync(stub, 0o755);
  return new Promise((resolve) => {
    execFile(
      "bash",
      ["deploy.sh"],
      {
        cwd: dir,
        env: {
          PATH: process.env.PATH,
          CLOUDFLARE_API_TOKEN: "cf-token\n",
          CLOUDFLARE_ACCOUNT_ID: "acc",
          CF_API: cf.url,
          RESEND_API: `${cf.url}/resend`,
          SITE_URL: cf.url,
          WRANGLER: stub,
          SMOKE_TRIES: "1",
          SMOKE_WAIT: "0",
          ...env,
        },
      },
      (err, stdout, stderr) =>
        resolve({
          code: err ? err.code : 0,
          out: stdout + stderr,
          wrangler: existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : [],
          toml: readFileSync(join(dir, "wrangler.toml"), "utf8"),
        }),
    );
  });
}

test("first deploy: creates the database, migrates, deploys, sets the admin token, checks the site", async () => {
  const cf = await fakeCloudflare();
  try {
    const r = await run(cf);
    assert.equal(r.code, 0, r.out);
    assert.ok(cf.calls.includes("POST /accounts/acc/d1/database"), "database created");
    assert.match(r.toml, /^database_id = "new-db-uuid"$/m);
    assert.deepEqual(r.wrangler, [
      "d1 migrations apply first-year-tracker --remote",
      "deploy",
      // The token's trailing newline was trimmed before deriving this.
      `secret put ADMIN_TOKEN <<< ${adminTokenFor("cf-token")}`,
    ]);
    assert.match(r.out, /Live: http:\/\/127\.0\.0\.1/);
  } finally {
    await cf.close();
  }
});

test("re-deploy: uses the existing database", async () => {
  const cf = await fakeCloudflare({ databases: [{ uuid: "old-db", name: "first-year-tracker" }, { uuid: "x", name: "other" }] });
  try {
    const r = await run(cf);
    assert.equal(r.code, 0, r.out);
    assert.ok(!cf.calls.includes("POST /accounts/acc/d1/database"));
    assert.match(r.toml, /^database_id = "old-db"$/m);
  } finally {
    await cf.close();
  }
});

test("clear errors, before deploying anything", async () => {
  const cases = [
    [{ subdomain: null }, {}, /No workers\.dev subdomain yet\. In the Cloudflare dashboard, open Workers & Pages once/],
    [{}, { CLOUDFLARE_API_TOKEN: "wrong" }, /The API token isn't valid \(Invalid API Token\)/],
    [{}, { CLOUDFLARE_ACCOUNT_ID: "nope" }, /Check CLOUDFLARE_ACCOUNT_ID is the Account ID/],
    [{ databases: "forbidden" }, {}, /add the permission Account → D1 → Edit/],
  ];
  for (const [setup, env, message] of cases) {
    const cf = await fakeCloudflare(setup);
    try {
      const r = await run(cf, env);
      assert.equal(r.code, 1, r.out);
      assert.match(r.out, message);
      assert.deepEqual(r.wrangler, [], "nothing deployed");
    } finally {
      await cf.close();
    }
  }
});

test("a site that rejects the admin token fails the deploy", async () => {
  const cf = await fakeCloudflare({ acceptAdmin: false });
  try {
    const r = await run(cf);
    assert.equal(r.code, 1);
    assert.match(r.out, /rejected the admin token \(HTTP 401\)/);
  } finally {
    await cf.close();
  }
});

test("own domain: an active one is attached to the site", async () => {
  const cf = await fakeCloudflare({ zones: [{ name: "ahmadstrackr.me", status: "active" }] });
  try {
    const r = await run(cf, { TRACKER_DOMAIN: " https://AhmadsTrackr.me/ " });
    assert.equal(r.code, 0, r.out);
    assert.ok(cf.calls.includes("GET /zones?name=ahmadstrackr.me&account.id=acc"));
    // At the top level, before any [table], so wrangler reads it as a route.
    // The whole domain, plus www (browsers often add it).
    assert.match(
      r.toml,
      /^workers_dev = true\nroutes = \[ \{ pattern = "ahmadstrackr\.me", custom_domain = true \}, \{ pattern = "www\.ahmadstrackr\.me", custom_domain = true \} \]\n/m,
    );
    assert.ok(r.toml.indexOf("routes =") < r.toml.indexOf("[assets]"));
    assert.equal(r.wrangler[1], "deploy");
  } finally {
    await cf.close();
  }
});

test("own domain: clear errors when it isn't ready, before deploying anything", async () => {
  const cases = [
    [[], /ahmadstrackr\.me isn't on this Cloudflare account yet\. In Cloudflare: Add a domain/],
    [
      [{ name: "ahmadstrackr.me", status: "pending", name_servers: ["ana.ns.cloudflare.com", "bob.ns.cloudflare.com"] }],
      /not active yet \(status: pending\)\. At Namecheap, set the domain's nameservers \(Custom DNS\) to ana\.ns\.cloudflare\.com and bob\.ns\.cloudflare\.com/,
    ],
    ["forbidden", /add Zone → Zone → Read and Zone → DNS → Edit/],
  ];
  for (const [zones, message] of cases) {
    const cf = await fakeCloudflare({ zones });
    try {
      const r = await run(cf, { TRACKER_DOMAIN: "ahmadstrackr.me" });
      assert.equal(r.code, 1, r.out);
      assert.match(r.out, message);
      assert.deepEqual(r.wrangler, []);
    } finally {
      await cf.close();
    }
  }
});

test("sign-up emails: a DMARC record is added for the domain if it has none, and left alone if it has", async () => {
  const zones = [{ id: "zone-1", name: "ahmadstrackr.me", status: "active" }];
  const cf = await fakeCloudflare({ zones });
  try {
    const r = await run(cf, { TRACKER_DOMAIN: "ahmadstrackr.me", RESEND_API_KEY: "re_abc" });
    assert.equal(r.code, 0, r.out);
    assert.equal(cf.added.length, 1);
    assert.deepEqual({ ...cf.added[0], comment: undefined }, { type: "TXT", name: "_dmarc.ahmadstrackr.me", content: "v=DMARC1; p=none;", ttl: 1, comment: undefined });
    assert.match(r.out, /Added a DMARC record for ahmadstrackr\.me/);
  } finally {
    await cf.close();
  }
  const has = await fakeCloudflare({ zones, dns: [{ name: "_dmarc.ahmadstrackr.me", content: "v=DMARC1; p=quarantine;" }] });
  try {
    const r = await run(has, { TRACKER_DOMAIN: "ahmadstrackr.me", RESEND_API_KEY: "re_abc" });
    assert.equal(r.code, 0, r.out);
    assert.equal(has.added.length, 0);
    assert.match(r.out, /DMARC record: v=DMARC1; p=quarantine;/);
  } finally {
    await has.close();
  }
});

test("sign-up emails: the Resend key and sending domain are set when both are given", async () => {
  const cf = await fakeCloudflare({ zones: [{ name: "ahmadstrackr.me", status: "active" }] });
  try {
    const r = await run(cf, { TRACKER_DOMAIN: "ahmadstrackr.me", RESEND_API_KEY: " re_abc\n" });
    assert.equal(r.code, 0, r.out);
    assert.ok(r.wrangler.includes("secret put RESEND_API_KEY <<< re_abc"), r.wrangler.join("\n"));
    assert.match(r.toml, /\n\[vars\]\nMAIL_DOMAIN = "ahmadstrackr\.me"\nSES_ENABLED = "false"\n\n\[ai\]\nbinding = "AI"\n$/);
    // Without a domain, the key alone doesn't switch sign-ups on.
    const noDomain = await run(cf, { RESEND_API_KEY: "re_abc" });
    assert.equal(noDomain.code, 0);
    assert.ok(!noDomain.wrangler.some((l) => l.includes("RESEND_API_KEY")));
    assert.match(noDomain.out, /sign-up emails stay off/);
  } finally {
    await cf.close();
  }
});


test("6am emails: with a dispatch token, the scheduler and repo are set up", async () => {
  const cf = await fakeCloudflare({ zones: [{ name: "ahmadstrackr.me", status: "active" }] });
  try {
    const r = await run(cf, { TRACKER_DOMAIN: "ahmadstrackr.me", DISPATCH_TOKEN: "github_pat_x\n", GITHUB_REPOSITORY: "o/r" });
    assert.equal(r.code, 0, r.out);
    assert.ok(r.wrangler.includes("secret put DISPATCH_TOKEN <<< github_pat_x"), r.wrangler.join("\n"));
    assert.match(r.toml, /\n\[triggers\]\ncrons = \["45 4,5 \* \* \*", "15 5-23 \* \* \*", "0 17,18 \* \* \*"\]\n/);
    assert.match(r.toml, /\n\[vars\]\nMAIL_DOMAIN = "ahmadstrackr\.me"\nSES_ENABLED = "false"\nGITHUB_REPO = "o\/r"\n/);
    const off = await run(cf, { GITHUB_REPOSITORY: "o/r" });
    assert.ok(!off.toml.includes("[triggers]"));
    assert.match(off.out, /6am scheduler is off/);
  } finally {
    await cf.close();
  }
});

test("where to say the site is down is kept outside the database: the first address the morning run is given", async () => {
  const cf = await fakeCloudflare();
  try {
    const r = await run(cf, { NOTIFY_EMAIL_TO: " owner@example.com , second@example.com\n" });
    assert.equal(r.code, 0, r.out);
    assert.ok(r.wrangler.includes("secret put OWNER_EMAIL <<< owner@example.com"), r.wrangler.join("\n"));
    assert.doesNotMatch(r.out, /owner@example/, "not in the log");
    const without = await run(cf, {});
    assert.ok(!without.wrangler.some((w) => w.includes("OWNER_EMAIL")));
  } finally {
    await cf.close();
  }
});

test("6am emails: a deploy that leaves a schedule missing fails, saying so", async () => {
  const cf = await fakeCloudflare({ schedules: ["45 4,5 * * *"] });
  try {
    const r = await run(cf, { DISPATCH_TOKEN: "github_pat_x", GITHUB_REPOSITORY: "o/r" });
    assert.notEqual(r.code, 0);
    assert.match(r.out, /doesn't have the "15 5-23 \* \* \*" schedule \(it has: 45 4,5 \* \* \*\)/);
  } finally {
    await cf.close();
  }
  const cf2 = await fakeCloudflare();
  try {
    const good = await run(cf2, { DISPATCH_TOKEN: "github_pat_x", GITHUB_REPOSITORY: "o/r" });
    assert.equal(good.code, 0, good.out);
    // Checked against the schedules it deployed, not an old list (the
    // 19 Dec deploy went live with the right ones and still failed here).
    assert.match(good.out, /Scheduler: 45 4,5 \* \* \*, 15 5-23 \* \* \*, 0 17,18 \* \* \*\n/);
    assert.deepEqual(JSON.parse(/\ncrons = (\[.*\])\n/.exec(good.toml)[1]), SCHEDULES);
  } finally {
    await cf2.close();
  }
});

test("suggestions: Cloudflare's free Workers AI is bound to the Worker, and another model can be chosen", async () => {
  const cf = await fakeCloudflare();
  try {
    const r = await run(cf, { AI_MODEL: " @cf/meta/llama-3.1-8b-instruct-fp8\n" });
    assert.equal(r.code, 0, r.out);
    assert.match(r.toml, /\n\[vars\]\nSES_ENABLED = "false"\nAI_MODEL = "@cf\/meta\/llama-3\.1-8b-instruct-fp8"\n/);
    assert.match(r.toml, /\n\[ai\]\nbinding = "AI"\n$/);
    assert.ok(!r.wrangler.some((l) => /OPENAI/.test(l)), "no keys: Workers AI needs none");

    const plain = await run(cf);
    assert.match(plain.toml, /\n\[ai\]\nbinding = "AI"\n$/);
    assert.ok(!plain.toml.includes("AI_MODEL"));

    const bad = await run(cf, { AI_MODEL: 'gpt"\n[x]' });
    assert.notEqual(bad.code, 0);
    assert.match(bad.out, /AI_MODEL should be a Workers AI model/);
  } finally {
    await cf.close();
  }
});

test("over Cloudflare's cron limit, the deploy fails and says so, without dropping Workers AI; the times fit in the free plan's 5", async () => {
  const cf = await fakeCloudflare();
  try {
    const r = await run(cf, { FAIL_CRON_LIMIT: "1", DISPATCH_TOKEN: "x", GITHUB_REPOSITORY: "o/r" });
    assert.notEqual(r.code, 0);
    assert.deepEqual(r.wrangler.filter((l) => l.startsWith("deploy")), ["deploy (refused: crons)"], "not retried without the AI");
    assert.match(r.out, /free plan allows 5 cron triggers per account/);
    assert.ok(r.toml.includes("[ai]"));
    // The scheduler's own times: well under the free plan's 5 cron triggers.
    const ok = await run(cf, { DISPATCH_TOKEN: "x", GITHUB_REPOSITORY: "o/r" });
    const crons = JSON.parse(/\ncrons = (\[.*\])\n/.exec(ok.toml)[1]);
    assert.ok(crons.length <= 3, `${crons.length} cron triggers`);
  } finally {
    await cf.close();
  }
});

test("suggestions: if Cloudflare won't deploy with Workers AI, the site deploys without it and says how to fix it", async () => {
  const cf = await fakeCloudflare();
  try {
    const r = await run(cf, { FAIL_AI_DEPLOY: "1" });
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(r.wrangler.filter((l) => l.startsWith("deploy")), ["deploy (refused: AI)", "deploy"]);
    assert.ok(!r.toml.includes("[ai]"));
    assert.match(r.out, /Deploying with Workers AI failed, so deploying without it/);
    assert.match(r.out, /Account → Workers AI → Read/);
  } finally {
    await cf.close();
  }
});

test("sign-in emails: Resend's verdict on the sending domain is shown, loudly if it isn't verified", async () => {
  const env = { TRACKER_DOMAIN: "ahmadstrackr.me", RESEND_API_KEY: "re_abc" };
  const zones = [{ id: "zone-1", name: "ahmadstrackr.me", status: "active" }];
  for (const [resendDomains, expected] of [
    [[{ name: "ahmadstrackr.me", status: "verified" }], /Resend: ahmadstrackr\.me is verified\./],
    [[{ name: "ahmadstrackr.me", status: "failed" }], /::warning::Resend says ahmadstrackr\.me is "failed", so emails sent through Resend may never arrive/],
    [[{ name: "other.com", status: "verified" }], /::warning::ahmadstrackr\.me isn't one of your Resend domains/],
    ["restricted", /::notice::Couldn't check ahmadstrackr\.me with Resend \(This API key is restricted to only send emails\)/],
  ]) {
    const cf = await fakeCloudflare({ zones, resendDomains, dns: [{ name: "_dmarc.ahmadstrackr.me", content: "v=DMARC1; p=none;" }] });
    try {
      const r = await run(cf, env);
      assert.equal(r.code, 0, r.out);
      assert.match(r.out, expected);
    } finally {
      await cf.close();
    }
  }
});

test("email providers: the Brevo and AWS keys become Worker secrets, trimmed, and SES stays off unless SES_ENABLED", async () => {
  const cf = await fakeCloudflare({ zones: [{ id: "zone-1", name: "ahmadstrackr.me", status: "active" }], dns: [{ name: "_dmarc.ahmadstrackr.me", content: "v=DMARC1; p=none;" }] });
  try {
    const keys = { TRACKER_DOMAIN: "ahmadstrackr.me", RESEND_API_KEY: "re_abc", BREVO_API_KEY: " xkeysib-1\n", AWS_ACCESS_KEY_ID: "AKID\n", AWS_SECRET_ACCESS_KEY: " s3cret", AWS_REGION: "eu-west-2\n" };
    const r = await run(cf, keys);
    assert.equal(r.code, 0, r.out);
    for (const line of [
      "secret put BREVO_API_KEY <<< xkeysib-1",
      "secret put AWS_ACCESS_KEY_ID <<< AKID",
      "secret put AWS_SECRET_ACCESS_KEY <<< s3cret",
      "secret put AWS_REGION <<< eu-west-2",
    ]) assert.ok(r.wrangler.includes(line), `${line}\n${r.wrangler.join("\n")}`);
    assert.match(r.toml, /^SES_ENABLED = "false"$/m);
    assert.match(r.out, /Sign-in emails: Resend, then Brevo\. Morning emails: the same without Resend\./);
    // Switched on.
    const on = await run(cf, { ...keys, SES_ENABLED: " True\n" });
    assert.match(on.toml, /^SES_ENABLED = "true"$/m);
    assert.match(on.out, /Sign-in emails: Resend, then Brevo, then SES\./);
    // The iCloud+ mailbox, trimmed, as the last fallback; and the daily sign-up cap.
    const smtp = await run(cf, { ...keys, SMTP_HOST: "smtp.mail.me.com\n", SMTP_PORT: "587", SMTP_USER: " me@icloud.com", SMTP_PASS: "abcd-efgh\n", LOGIN_DAILY_LIMIT: " 1500\n" });
    for (const line of ["secret put SMTP_HOST <<< smtp.mail.me.com", "secret put SMTP_USER <<< me@icloud.com", "secret put SMTP_PASS <<< abcd-efgh", "secret put SMTP_PORT <<< 587"]) {
      assert.ok(smtp.wrangler.includes(line), `${line}\n${smtp.wrangler.join("\n")}`);
    }
    assert.match(smtp.out, /Sign-in emails: Resend, then Brevo, then SMTP\./);
    assert.match(smtp.toml, /^LOGIN_DAILY_LIMIT = "1500"$/m);
    assert.equal((await run(cf, { LOGIN_DAILY_LIMIT: "lots" })).code, 1, "a limit that isn't a number stops the deploy");
    // Only some of the AWS keys: none are set, and it says why.
    const partial = await run(cf, { AWS_ACCESS_KEY_ID: "AKID" });
    assert.ok(!partial.wrangler.some((l) => l.includes("AWS_")), partial.wrangler.join("\n"));
    assert.match(partial.out, /SES needs all three/);
  } finally {
    await cf.close();
  }
});
