import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { fakeResend, fakeSmtp, setMailEnv } from "./helpers/fake-mail.js";

// MORNING_EMAIL_VIA=smtp: the morning emails go through SMTP (iCloud+)
// first, over one connection for the whole run, with Resend as the backup.
delete process.env.HTTPS_PROXY;
delete process.env.https_proxy;
const { sendEmail, closeSmtp } = await import("../src/notify.js");

const MESSAGE = { subject: "Hi", text: "t", html: "<p>t</p>" };

let resend, smtp;
before(async () => {
  resend = await fakeResend();
  smtp = await fakeSmtp();
});
after(async () => {
  closeSmtp();
  await smtp.close();
  await resend.close();
});

const settings = (extra = {}) => ({
  MORNING_EMAIL_VIA: "smtp",
  RESEND_API_KEY: "k",
  RESEND_API_URL: resend.url,
  TRACKER_DOMAIN: "ahmadstrackr.me",
  SMTP_HOST: "127.0.0.1",
  SMTP_PORT: String(smtp.port),
  SMTP_USER: "me@icloud.com",
  SMTP_PASS: "p",
  ...extra,
});

test("emails go by SMTP, over one connection, without asking Resend", async () => {
  setMailEnv(settings());
  for (const to of ["a@uni.ac.uk", "b@uni.ac.uk", "c@uni.ac.uk"]) await sendEmail(MESSAGE, { to });
  assert.deepEqual(smtp.delivered, [["a@uni.ac.uk"], ["b@uni.ac.uk"], ["c@uni.ac.uk"]]);
  assert.equal(smtp.connections, 1, "one login for the whole run");
  assert.equal(resend.requests.length, 0);
});

test("if SMTP refuses, Resend sends it instead", async () => {
  // Nothing listens on port 1.
  setMailEnv(settings({ SMTP_PORT: "1" }));
  await sendEmail(MESSAGE, { to: "d@uni.ac.uk" });
  assert.equal(resend.requests.length, 1);
  assert.deepEqual(resend.requests[0].to, ["d@uni.ac.uk"]);
});

test("without SMTP set up, or with the switch off, Resend goes first as before", async () => {
  setMailEnv(settings({ SMTP_HOST: "" }));
  await sendEmail(MESSAGE, { to: "e@uni.ac.uk" });
  setMailEnv(settings({ MORNING_EMAIL_VIA: "" }));
  await sendEmail(MESSAGE, { to: "f@uni.ac.uk" });
  assert.deepEqual(resend.requests.slice(-2).map((r) => r.to[0]), ["e@uni.ac.uk", "f@uni.ac.uk"]);
  assert.equal(smtp.delivered.length, 3, "nothing more by SMTP");
});
