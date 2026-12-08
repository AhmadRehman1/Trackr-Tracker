import { test } from "node:test";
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

// Sending: through site/src/mail.js, Brevo first for digests, Resend for links.
import { closeSmtp, sendEmail, unsubscribeHeaders } from "../src/notify.js";
import { fakeProviders, fakeSmtpServer, QUOTA } from "./helpers/fake-mail.js";

const KEYS = ["RESEND_API_KEY", "RESEND_API_URL", "BREVO_API_KEY", "BREVO_API_URL", "AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_REGION", "SES_ENABLED", "SES_API_URL", "TRACKER_DOMAIN", "NOTIFY_EMAIL_TO", "REPLY_TO", "MAIL_ONLY", "MORNING_EMAIL_VIA", "SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "HTTPS_PROXY", "https_proxy"];

async function withEnv(vars, fn) {
  const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
  for (const k of KEYS) delete process.env[k];
  for (const [k, v] of Object.entries(vars)) if (v !== undefined) process.env[k] = v;
  const log = console.log;
  console.log = () => {};
  try {
    return await fn();
  } finally {
    console.log = log;
    for (const k of KEYS) saved[k] === undefined ? delete process.env[k] : (process.env[k] = saved[k]);
  }
}

/** The fake providers' settings as the daily run reads them (TRACKER_DOMAIN may be a URL, keys may have stray spaces). */
const runEnv = (p, extra = {}) => {
  const { MAIL_DOMAIN, ...rest } = p.env();
  return { ...rest, TRACKER_DOMAIN: "https://AhmadsTrackr.me/", NOTIFY_EMAIL_TO: "me@icloud.com", BREVO_API_KEY: "br_key\n", ...extra };
};

const MESSAGE = { subject: "Hi", text: "t", html: "<p>t</p>" };

test("morning emails go through Brevo, never Resend, from noreply@ the site's domain", async () => {
  const p = await fakeProviders({ brevo: [QUOTA.brevo] });
  try {
    await withEnv(runEnv(p), () => sendEmail(MESSAGE, { to: "sam@uni.ac.uk" }));
    // Brevo full: SES sent it; Resend wasn't asked.
    assert.deepEqual(p.sent.map((s) => s.via), ["brevo", "ses"]);
    assert.equal(p.sent[0].headers["api-key"], "br_key");
    assert.deepEqual(p.sent[0].body.sender, { name: "Ahmad's Trackr", email: "noreply@ahmadstrackr.me" });
    assert.deepEqual(p.sent[0].body.to, [{ email: "sam@uni.ac.uk" }]);
  } finally {
    await p.close();
  }
});

test("a new link (type auth) goes through Resend first", async () => {
  const p = await fakeProviders();
  try {
    await withEnv(runEnv(p), () => sendEmail(MESSAGE, { to: "sam@uni.ac.uk", type: "auth" }));
    assert.deepEqual(p.sent.map((s) => s.via), ["resend"]);
  } finally {
    await p.close();
  }
});

test("the one-click unsubscribe headers go with the email", async () => {
  const p = await fakeProviders();
  try {
    const headers = unsubscribeHeaders("https://ahmadstrackr.me/api/unsubscribe/abc");
    assert.deepEqual(headers, { "List-Unsubscribe": "<https://ahmadstrackr.me/api/unsubscribe/abc>", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" });
    await withEnv(runEnv(p), () => sendEmail({ ...MESSAGE, headers }));
    assert.deepEqual(p.sent[0].body.headers, headers);
  } finally {
    await p.close();
  }
});

test("REPLY_TO overrides where replies go", async () => {
  const p = await fakeProviders();
  try {
    await withEnv(runEnv(p, { REPLY_TO: "help@ahmadstrackr.me" }), () => sendEmail(MESSAGE));
    assert.deepEqual(p.sent[0].body.replyTo, { email: "help@ahmadstrackr.me" });
  } finally {
    await p.close();
  }
});

test("MAIL_ONLY sends a test through one provider, SES included before it's switched on", async () => {
  const p = await fakeProviders();
  try {
    await withEnv(runEnv(p, { SES_ENABLED: "", MAIL_ONLY: "ses" }), () => sendEmail(MESSAGE));
    assert.deepEqual(p.sent.map((s) => s.via), ["ses"]);
  } finally {
    await p.close();
  }
});

test("without a domain or any provider, it says what's missing", async () => {
  await withEnv({ NOTIFY_EMAIL_TO: "me@x.com", BREVO_API_KEY: "k" }, () => assert.rejects(sendEmail(MESSAGE), /TRACKER_DOMAIN/));
  await withEnv({ NOTIFY_EMAIL_TO: "me@x.com", TRACKER_DOMAIN: "x.com", RESEND_API_KEY: "k" }, () => assert.rejects(sendEmail(MESSAGE), /No email provider is set up for digest emails/));
});

test("once Brevo is full and SES is off, the morning emails go by SMTP, over one connection for the run", async () => {
  const p = await fakeProviders({ brevo: [QUOTA.brevo, QUOTA.brevo, QUOTA.brevo] });
  const smtp = await fakeSmtpServer();
  try {
    const env = runEnv(p, { SES_ENABLED: "", SMTP_HOST: "127.0.0.1", SMTP_PORT: String(smtp.port), SMTP_USER: "me@icloud.com", SMTP_PASS: "p" });
    await withEnv(env, async () => {
      for (const to of ["a@uni.ac.uk", "b@uni.ac.uk", "c@uni.ac.uk"]) await sendEmail(MESSAGE, { to });
    });
    assert.deepEqual(smtp.delivered, [["a@uni.ac.uk"], ["b@uni.ac.uk"], ["c@uni.ac.uk"]]);
    assert.equal(smtp.connections, 1, "one login for the whole run");
    assert.deepEqual(p.sent.map((s) => s.via), ["brevo", "brevo", "brevo"], "never Resend");
  } finally {
    closeSmtp();
    await smtp.close();
    await p.close();
  }
});

test("MORNING_EMAIL_VIA puts the iCloud mailbox first for morning emails only; avoid goes around Brevo for one person", async () => {
  const p = await fakeProviders();
  const smtp = await fakeSmtpServer();
  try {
    const env = runEnv(p, { SMTP_HOST: "127.0.0.1", SMTP_PORT: String(smtp.port), SMTP_USER: "me@icloud.com", SMTP_PASS: "p" });
    await withEnv({ ...env, MORNING_EMAIL_VIA: " iCloud " }, async () => {
      await sendEmail(MESSAGE, { to: "a@uni.ac.uk" });
      await sendEmail(MESSAGE, { to: "b@gmail.com", type: "auth" });
    });
    assert.deepEqual(smtp.delivered, [["a@uni.ac.uk"]], "the morning email went by the mailbox");
    assert.deepEqual(p.sent.map((s) => s.via), ["resend"], "a sign-in link still goes through Resend");
    await withEnv({ ...env, SES_ENABLED: "" }, () => sendEmail(MESSAGE, { to: "c@kcl.ac.uk", avoid: ["brevo"] }));
    assert.deepEqual(smtp.delivered.at(-1), ["c@kcl.ac.uk"]);
    assert.equal(p.to("brevo").length, 0, "Brevo wasn't asked");
  } finally {
    closeSmtp();
    await smtp.close();
    await p.close();
  }
});
