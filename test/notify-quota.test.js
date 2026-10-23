import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { fakeResend, fakeSmtp, setMailEnv } from "./helpers/fake-mail.js";

// When Resend's daily or monthly allowance runs out partway through a run,
// the rest of that run's emails go straight to SMTP (iCloud+). In a file of
// its own: once set, that holds for the rest of the process.
delete process.env.HTTPS_PROXY;
delete process.env.https_proxy;
const { sendEmail, closeSmtp } = await import("../src/notify.js");

const QUOTA = { status: 429, body: '{"statusCode":429,"name":"daily_quota_exceeded","message":"You have exceeded your daily email sending quota."}' };
const MESSAGE = { subject: "Hi", text: "t", html: "<p>t</p>" };

let resend, smtp;
before(async () => {
  smtp = await fakeSmtp();
});
after(async () => {
  closeSmtp();
  await smtp.close();
  await resend?.close();
});

test("a used-up allowance isn't retried, and the rest of the run goes straight to SMTP", async () => {
  resend = await fakeResend([QUOTA]);
  setMailEnv({
    RESEND_API_KEY: "k",
    RESEND_API_URL: resend.url,
    TRACKER_DOMAIN: "ahmadstrackr.me",
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: String(smtp.port),
    SMTP_USER: "me@icloud.com",
    SMTP_PASS: "p",
  });

  const started = Date.now();
  await sendEmail(MESSAGE, { to: "a@uni.ac.uk" });
  // Asked Resend once, didn't wait to ask again, and sent it by SMTP.
  assert.equal(resend.requests.length, 1);
  assert.ok(Date.now() - started < 1_000, "no waiting on a used-up allowance");
  assert.deepEqual(smtp.delivered, [["a@uni.ac.uk"]]);

  await sendEmail(MESSAGE, { to: "b@uni.ac.uk" });
  await sendEmail(MESSAGE, { to: "c@uni.ac.uk" });
  assert.equal(resend.requests.length, 1, "Resend isn't asked again this run");
  assert.deepEqual(smtp.delivered, [["a@uni.ac.uk"], ["b@uni.ac.uk"], ["c@uni.ac.uk"]]);
});

test("without SMTP, a used-up allowance fails at once rather than after the retries", async () => {
  await resend.close();
  resend = await fakeResend([QUOTA]);
  setMailEnv({ RESEND_API_KEY: "k", RESEND_API_URL: resend.url, TRACKER_DOMAIN: "ahmadstrackr.me" });

  const started = Date.now();
  await assert.rejects(sendEmail(MESSAGE, { to: "a@uni.ac.uk" }), /Resend 429: .*daily_quota_exceeded/);
  assert.equal(resend.requests.length, 1);
  assert.ok(Date.now() - started < 1_000);
});
