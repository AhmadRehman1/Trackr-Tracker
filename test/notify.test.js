import { test, after } from "node:test";
import assert from "node:assert/strict";
import { friendAddresses, maskAddress, parseRecipients } from "../src/notify.js";

test("friendAddresses accepts commas, semicolons, spaces and new lines", () => {
  assert.deepEqual(friendAddresses("a@x.com, b@y.co.uk;c@z.org\nd@w.io  e@v.net"), [
    "a@x.com",
    "b@y.co.uk",
    "c@z.org",
    "d@w.io",
    "e@v.net",
  ]);
});

test("friendAddresses skips blanks, junk and duplicates", () => {
  assert.deepEqual(friendAddresses(""), []);
  assert.deepEqual(friendAddresses(undefined), []);
  assert.deepEqual(friendAddresses(" a@x.com ,, not-an-email, a@x.com\n"), ["a@x.com"]);
});

test("maskAddress hides most of the address for logs", () => {
  assert.equal(maskAddress("sam.smith@gmail.com"), "s***@gmail.com");
});

test("parseRecipients reads names and keeps bare addresses working", () => {
  assert.deepEqual(parseRecipients('Sam Smith <Sam@Gmail.com>, alex@uni.ac.uk\n"Jo" <jo@x.io>; sam@gmail.com'), [
    { email: "sam@gmail.com", name: "Sam Smith" },
    { email: "alex@uni.ac.uk", name: null },
    { email: "jo@x.io", name: "Jo" },
  ]);
  assert.deepEqual(parseRecipients("<a@x.com>"), [{ email: "a@x.com", name: null }]);
  assert.deepEqual(parseRecipients(undefined), []);
});

// Sending: Resend (from noreply@<domain>) first, SMTP only as the fallback.
import { createServer } from "node:http";
import { sendEmail, unsubscribeHeaders, closeSmtp } from "../src/notify.js";

after(closeSmtp);

async function fakeResend(statuses = []) {
  const sent = [];
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      sent.push({ auth: req.headers.authorization, body: JSON.parse(raw) });
      const status = statuses.shift() ?? 200;
      res.writeHead(status, { "Content-Type": "application/json" }).end(status === 200 ? '{"id":"x"}' : '{"message":"limit"}');
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { url: `http://127.0.0.1:${server.address().port}`, sent, close: () => new Promise((r) => server.close(r)) };
}

// The proxy variables are cleared too: with one set (as in the Claude Code
// sandbox), SMTP to the dead local port goes through the proxy and takes 30s
// to time out, instead of being refused at once.
async function withEnv(vars, fn) {
  const keys = ["RESEND_API_KEY", "RESEND_API_URL", "TRACKER_DOMAIN", "NOTIFY_EMAIL_TO", "REPLY_TO", "FORCE_SMTP", "SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "HTTPS_PROXY", "https_proxy"];
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  for (const k of keys) delete process.env[k];
  Object.assign(process.env, vars);
  try {
    return await fn();
  } finally {
    for (const k of keys) saved[k] === undefined ? delete process.env[k] : (process.env[k] = saved[k]);
  }
}

const MESSAGE = { subject: "Hi", text: "t", html: "<p>t</p>" };

test("emails go through Resend from noreply@ the site's domain, with replies to info@", async () => {
  const resend = await fakeResend();
  try {
    await withEnv({ RESEND_API_KEY: "re_key\n", RESEND_API_URL: resend.url, TRACKER_DOMAIN: "https://AhmadsTrackr.me/", NOTIFY_EMAIL_TO: "me@icloud.com" }, () => sendEmail(MESSAGE, { to: "sam@uni.ac.uk" }));
    assert.equal(resend.sent.length, 1);
    assert.equal(resend.sent[0].auth, "Bearer re_key");
    assert.deepEqual(resend.sent[0].body, { from: "Ahmad's Trackr <noreply@ahmadstrackr.me>", to: ["sam@uni.ac.uk"], reply_to: "info@ahmadstrackr.me", subject: "Hi", text: "t", html: "<p>t</p>" });
  } finally {
    await resend.close();
  }
});

test("the one-click unsubscribe headers go to Resend with the email", async () => {
  const resend = await fakeResend();
  try {
    const headers = unsubscribeHeaders("https://ahmadstrackr.me/api/unsubscribe/abc");
    assert.deepEqual(headers, { "List-Unsubscribe": "<https://ahmadstrackr.me/api/unsubscribe/abc>", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" });
    await withEnv({ RESEND_API_KEY: "k", RESEND_API_URL: resend.url, TRACKER_DOMAIN: "ahmadstrackr.me", NOTIFY_EMAIL_TO: "me@x.com" }, () => sendEmail({ ...MESSAGE, headers }));
    assert.deepEqual(resend.sent[0].body.headers, headers);
  } finally {
    await resend.close();
  }
});

test("Resend's per-second limit is waited out, not treated as a failure", async () => {
  const resend = await fakeResend([429, 429]);
  try {
    await withEnv({ RESEND_API_KEY: "k", RESEND_API_URL: resend.url, TRACKER_DOMAIN: "ahmadstrackr.me", NOTIFY_EMAIL_TO: "me@x.com" }, () => sendEmail(MESSAGE));
    assert.equal(resend.sent.length, 3);
  } finally {
    await resend.close();
  }
});

test("if Resend keeps refusing, the email falls back to SMTP, or fails clearly without it", async () => {
  const resend = await fakeResend([500, 500]);
  try {
    // No SMTP: Resend's error comes through.
    await withEnv({ RESEND_API_KEY: "k", RESEND_API_URL: resend.url, TRACKER_DOMAIN: "ahmadstrackr.me", NOTIFY_EMAIL_TO: "me@x.com" }, () =>
      assert.rejects(sendEmail(MESSAGE), /Resend 500/),
    );
    // SMTP set up (pointing at a closed port): it's tried after Resend, so its refusal is the error seen.
    await withEnv({ RESEND_API_KEY: "k", RESEND_API_URL: resend.url, TRACKER_DOMAIN: "ahmadstrackr.me", NOTIFY_EMAIL_TO: "me@x.com", SMTP_HOST: "127.0.0.1", SMTP_PORT: "1", SMTP_USER: "u", SMTP_PASS: "p" }, () =>
      assert.rejects(sendEmail(MESSAGE), /ECONNREFUSED 127\.0\.0\.1:1/),
    );
    assert.equal(resend.sent.length, 2);
  } finally {
    await resend.close();
  }
});

test("with neither Resend nor SMTP set up, it says what's missing", async () => {
  await withEnv({ NOTIFY_EMAIL_TO: "me@x.com" }, () => assert.rejects(sendEmail(MESSAGE), /SMTP_HOST.*RESEND_API_KEY/));
});

test("REPLY_TO overrides where replies go", async () => {
  const resend = await fakeResend();
  try {
    await withEnv({ RESEND_API_KEY: "k", RESEND_API_URL: resend.url, TRACKER_DOMAIN: "ahmadstrackr.me", NOTIFY_EMAIL_TO: "me@x.com", REPLY_TO: "help@ahmadstrackr.me" }, () => sendEmail(MESSAGE));
    assert.equal(resend.sent[0].body.reply_to, "help@ahmadstrackr.me");
  } finally {
    await resend.close();
  }
});

test("FORCE_SMTP skips Resend, to check the backup sender", async () => {
  const resend = await fakeResend();
  try {
    await withEnv({ RESEND_API_KEY: "k", RESEND_API_URL: resend.url, TRACKER_DOMAIN: "ahmadstrackr.me", NOTIFY_EMAIL_TO: "me@x.com", FORCE_SMTP: "1", SMTP_HOST: "127.0.0.1", SMTP_PORT: "1", SMTP_USER: "u", SMTP_PASS: "p" }, () =>
      assert.rejects(sendEmail(MESSAGE), /ECONNREFUSED 127\.0\.0\.1:1/),
    );
    assert.equal(resend.sent.length, 0, "Resend not used");
  } finally {
    await resend.close();
  }
});
