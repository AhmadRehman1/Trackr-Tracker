import { test } from "node:test";
import assert from "node:assert/strict";
import { canSend, send } from "../site/src/mail.js";
import { fakeProviders, QUOTA } from "./helpers/fake-mail.js";
import { fakeSmtp } from "./helpers/fake-smtp.js";

// The one send() every email goes through (site/src/mail.js).

const MESSAGE = { to: "sam@uni.ac.uk", subject: "Hi", text: "t", html: "<p>t</p>" };

/** Runs fn with console output captured, so tests can check the log lines. */
async function quietly(fn) {
  const lines = [];
  const saved = { log: console.log, warn: console.warn, error: console.error };
  console.log = console.warn = console.error = (...a) => lines.push(a.join(" "));
  try {
    return { result: await fn(), lines };
  } finally {
    Object.assign(console, saved);
  }
}

async function withProviders(answers, fn) {
  const p = await fakeProviders(answers);
  try {
    return await fn(p);
  } finally {
    await p.close();
  }
}

test("auth emails go through Resend, from noreply@ the domain with replies to info@", () =>
  withProviders({}, async (p) => {
    const { result, lines } = await quietly(() => send(p.env(), "auth", MESSAGE));
    assert.deepEqual(result, { via: "resend", detail: "Resend id re_1" });
    assert.equal(p.sent.length, 1);
    assert.equal(p.sent[0].headers.authorization, "Bearer re_key");
    assert.deepEqual(p.sent[0].body, { from: "Ahmad's Trackr <noreply@ahmadstrackr.me>", to: ["sam@uni.ac.uk"], reply_to: "info@ahmadstrackr.me", subject: "Hi", text: "t", html: "<p>t</p>" });
    assert.deepEqual(lines, ["mail type=auth to=s***@uni.ac.uk via=resend"], "the provider is logged, the address masked");
  }));

test("digest emails go through Brevo, with the same sender and the unsubscribe headers", () =>
  withProviders({}, async (p) => {
    const headers = { "List-Unsubscribe": "<https://x/u>", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
    const { result } = await quietly(() => send(p.env(), "digest", { ...MESSAGE, headers }));
    assert.equal(result.via, "brevo");
    assert.equal(p.sent[0].headers["api-key"], "br_key");
    assert.deepEqual(p.sent[0].body, {
      sender: { name: "Ahmad's Trackr", email: "noreply@ahmadstrackr.me" },
      to: [{ email: "sam@uni.ac.uk" }],
      replyTo: { email: "info@ahmadstrackr.me" },
      subject: "Hi",
      textContent: "t",
      htmlContent: "<p>t</p>",
      headers,
    });
  }));

test("SES gets a signed SESv2 request with the same sender", () =>
  withProviders({ brevo: [QUOTA.brevo] }, async (p) => {
    const { result } = await quietly(() => send(p.env(), "digest", { ...MESSAGE, reply_to: "me@x.com", headers: { "X-A": "1" } }));
    assert.equal(result.via, "ses");
    assert.match(result.detail, /^SES id ses_1; Brevo failed first: Brevo 402: .*not_enough_credits/);
    const ses = p.to("ses")[0];
    assert.match(ses.headers.authorization, /^AWS4-HMAC-SHA256 Credential=AKIDTEST\/\d{8}\/eu-west-2\/ses\/aws4_request, SignedHeaders=.*, Signature=[0-9a-f]{64}$/);
    assert.deepEqual(ses.body, {
      FromEmailAddress: "Ahmad's Trackr <noreply@ahmadstrackr.me>",
      Destination: { ToAddresses: ["sam@uni.ac.uk"] },
      ReplyToAddresses: ["me@x.com"],
      Content: {
        Simple: {
          Subject: { Data: "Hi", Charset: "UTF-8" },
          Body: { Text: { Data: "t", Charset: "UTF-8" }, Html: { Data: "<p>t</p>", Charset: "UTF-8" } },
          Headers: [{ Name: "X-A", Value: "1" }],
        },
      },
    });
  }));

test("auth falls back Resend → Brevo → SES on quota errors, and logs each step", () =>
  withProviders({ resend: [QUOTA.resend], brevo: [QUOTA.brevo] }, async (p) => {
    const { result, lines } = await quietly(() => send(p.env(), "auth", MESSAGE));
    assert.equal(result.via, "ses");
    assert.deepEqual(p.sent.map((s) => s.via), ["resend", "brevo", "ses"]);
    assert.match(lines.at(-1), /^mail type=auth to=s\*\*\*@uni\.ac\.uk via=ses after=resend,brevo$/);
    assert.equal(lines.filter((l) => /full or down/.test(l)).length, 2);
  }));

test("an outage (5xx, or no answer at all) also falls back", async () => {
  await withProviders({ resend: [{ status: 503, body: "unavailable" }] }, async (p) => {
    const { result } = await quietly(() => send(p.env(), "auth", MESSAGE));
    assert.equal(result.via, "brevo");
  });
  await withProviders({}, async (p) => {
    // Nothing listens on port 1.
    const { result } = await quietly(() => send(p.env({ RESEND_API_URL: "http://127.0.0.1:1" }), "auth", MESSAGE));
    assert.equal(result.via, "brevo");
    assert.match(result.detail, /Resend failed first: Resend: fetch failed/);
  });
});

test("a refused email (e.g. a bad address) isn't sent elsewhere, and says it was refused", () =>
  withProviders({ resend: [{ status: 422, body: '{"name":"validation_error","message":"Invalid `to` field."}' }] }, async (p) => {
    const { result, lines } = await quietly(() => send(p.env(), "auth", MESSAGE).catch((e) => e));
    assert.match(result.message, /^Resend 422: .*Invalid `to` field/);
    assert.equal(result.rejected, true);
    assert.equal(p.sent.length, 1, "Brevo isn't asked");
    assert.ok(lines.some((l) => /via=resend refused, not trying another/.test(l)));
  }));

test("digests never fall back to Resend", () =>
  withProviders({ brevo: [QUOTA.brevo], ses: [QUOTA.ses] }, async (p) => {
    const { result } = await quietly(() => send(p.env(), "digest", MESSAGE).catch((e) => e));
    assert.match(result.message, /Brevo 402.*; SES 400: .*quota/);
    assert.equal(result.rejected, false, "full, not refused");
    assert.deepEqual(p.sent.map((s) => s.via), ["brevo", "ses"]);
  }));

test("SES is off unless SES_ENABLED, but a test of SES alone works before it's on", () =>
  withProviders({ brevo: [QUOTA.brevo] }, async (p) => {
    const env = p.env({ SES_ENABLED: undefined });
    await assert.rejects(quietly(() => send(env, "digest", MESSAGE)).then((r) => r.result), /Brevo 402/);
    assert.equal(p.to("ses").length, 0);
    const { result } = await quietly(() => send(env, "digest", MESSAGE, { only: "ses" }));
    assert.equal(result.via, "ses");
    assert.equal(canSend({ MAIL_DOMAIN: "x.com", AWS_ACCESS_KEY_ID: "a", AWS_SECRET_ACCESS_KEY: "b", AWS_REGION: "c" }, "digest"), false);
    assert.equal(canSend({ MAIL_DOMAIN: "x.com", AWS_ACCESS_KEY_ID: "a", AWS_SECRET_ACCESS_KEY: "b", AWS_REGION: "c", SES_ENABLED: "true" }, "digest"), true);
  }));

test("providers without keys are skipped; with none at all it says so", () =>
  withProviders({}, async (p) => {
    const { result } = await quietly(() => send(p.env({ RESEND_API_KEY: "" }), "auth", MESSAGE));
    assert.equal(result.via, "brevo");
    await assert.rejects(send({ MAIL_DOMAIN: "x.com" }, "digest", MESSAGE), /No email provider is set up for digest emails/);
    assert.equal(canSend({ MAIL_DOMAIN: "x.com", RESEND_API_KEY: "k" }, "digest"), false, "Resend alone can't send digests");
    assert.equal(canSend({ MAIL_DOMAIN: "x.com", RESEND_API_KEY: "k" }, "auth"), true);
  }));

test("a per-second 429 is retried once on the same provider before moving on", () =>
  withProviders({ brevo: [{ status: 429, body: '{"message":"Too many requests"}' }] }, async (p) => {
    const { result } = await quietly(() => send(p.env(), "digest", MESSAGE));
    assert.equal(result.via, "brevo");
    assert.equal(p.to("brevo").length, 2);
  }));

// The iCloud+ mailbox over SMTP: the last fallback, after SES.
const SMTP = { SMTP_HOST: "smtp.mail.me.com", SMTP_PORT: "587", SMTP_USER: "me@icloud.com", SMTP_PASS: "app-pass" };

test("when Brevo and SES are both full, the iCloud mailbox sends it, from the same address", () =>
  withProviders({ resend: [QUOTA.resend], brevo: [QUOTA.brevo], ses: [QUOTA.ses] }, async (p) => {
    const server = fakeSmtp();
    const headers = { "List-Unsubscribe": "<https://x/u>" };
    const { result, lines } = await quietly(() => send(p.env({ ...SMTP, SMTP_CONNECT: server.connect }), "auth", { ...MESSAGE, headers }));
    assert.equal(result.via, "smtp");
    assert.match(result.detail, /^SMTP said 250 2\.0\.0 queued; Resend failed first: .*; Brevo failed first: .*; SES failed first: /);
    assert.ok(server.log.includes("MAIL FROM:<noreply@ahmadstrackr.me>"), server.log.join("\n"));
    assert.match(server.messages[0], /^From: Ahmad's Trackr <noreply@ahmadstrackr\.me>\r\n/);
    assert.match(server.messages[0], /\r\nReply-To: <info@ahmadstrackr\.me>\r\n/);
    assert.match(server.messages[0], /\r\nList-Unsubscribe: <https:\/\/x\/u>\r\n/);
    assert.match(lines.at(-1), /via=smtp after=resend,brevo,ses$/);
  }));

test("SMTP comes after SES, and digests never reach Resend on the way", () =>
  withProviders({ brevo: [QUOTA.brevo] }, async (p) => {
    const server = fakeSmtp();
    const { result } = await quietly(() => send(p.env({ ...SMTP, SMTP_CONNECT: server.connect, SES_ENABLED: "" }), "digest", MESSAGE));
    assert.equal(result.via, "smtp");
    assert.deepEqual(p.sent.map((s) => s.via), ["brevo"], "SES off, Resend never");
  }));

test("an address the mailbox refuses is a refusal; a mailbox that's down or over its limit isn't", async () => {
  const env = (server) => ({ MAIL_DOMAIN: "ahmadstrackr.me", ...SMTP, SMTP_CONNECT: server.connect });
  const refused = await quietly(() => send(env(fakeSmtp({ reject: { RCPT: "550 5.1.1 no such user" } })), "digest", MESSAGE).catch((e) => e));
  assert.equal(refused.result.rejected, true);
  const limit = await quietly(() => send(env(fakeSmtp({ reject: { MAIL: "554 5.7.1 daily sending limit exceeded" } })), "digest", MESSAGE).catch((e) => e));
  assert.equal(limit.result.rejected, false);
  const auth = await quietly(() => send(env(fakeSmtp({ reject: { AUTH: "535 5.7.8 authentication failed" } })), "digest", MESSAGE).catch((e) => e));
  assert.equal(auth.result.rejected, false);
});

// Someone Brevo isn't reaching (their last email bounced or was blocked)
// gets theirs another way; the owner can also put another provider first.
test("avoid leaves a provider out for one email, unless nothing else is set up", () =>
  withProviders({}, async (p) => {
    const server = fakeSmtp();
    const around = await quietly(() => send(p.env({ ...SMTP, SMTP_CONNECT: server.connect }), "digest", MESSAGE, { avoid: ["brevo"] }));
    assert.equal(around.result.via, "ses");
    assert.deepEqual(p.sent.map((s) => s.via), ["ses"], "Brevo wasn't asked");
    const noSes = await quietly(() => send(p.env({ ...SMTP, SMTP_CONNECT: server.connect, SES_ENABLED: "" }), "digest", MESSAGE, { avoid: ["brevo"] }));
    assert.equal(noSes.result.via, "smtp", "SES off: the iCloud mailbox");
    // Only Brevo set up: it still goes, rather than not at all.
    const onlyBrevo = await quietly(() => send({ MAIL_DOMAIN: "ahmadstrackr.me", BREVO_API_KEY: "br_key", BREVO_API_URL: p.url }, "digest", MESSAGE, { avoid: ["brevo"] }));
    assert.equal(onlyBrevo.result.via, "brevo");
  }));

test("first puts one of the type's providers first, and the rest follow in order", () =>
  withProviders({}, async (p) => {
    const down = fakeSmtp({ reject: { MAIL: "421 4.7.0 try again later" } });
    const env = p.env({ ...SMTP, SMTP_CONNECT: down.connect });
    const { result, lines } = await quietly(() => send(env, "digest", MESSAGE, { first: "smtp" }));
    assert.equal(result.via, "brevo", "the mailbox was down, so Brevo sent it");
    assert.match(lines[0], /via=smtp full or down/);
    // A provider the type doesn't use is ignored: digests never go through Resend.
    const resend = await quietly(() => send(env, "digest", MESSAGE, { first: "resend" }));
    assert.equal(resend.result.via, "brevo");
    assert.ok(!p.sent.some((s) => s.via === "resend"));
  }));
