import { test } from "node:test";
import assert from "node:assert/strict";
import { sendSmtp } from "../site/src/smtp.js";
import { fakeSmtp } from "./helpers/fake-smtp.js";

const SMTP = { host: "smtp.mail.me.com", port: "587", user: "me@icloud.com", pass: "abcd-efgh", from: "Ahmad's Trackr <hello@ahmadstrackr.me>", replyTo: "info@ahmadstrackr.me", domain: "ahmadstrackr.me" };
const MESSAGE = { to: "friend@gmail.com", subject: "Your Ahmad's Trackr link", text: "Hi Sam, here's your link: https://ahmadstrackr.me/#t=abc", html: "<p>Hi Sam</p>" };
const decode = (part) => Buffer.from(part.replace(/\r\n/g, ""), "base64").toString();

test("SMTP: switches to TLS, signs in, and sends the email in the order a mail server expects", async () => {
  const server = fakeSmtp();
  assert.equal(await sendSmtp(MESSAGE, SMTP, server.connect), "250 2.0.0 queued", "resolves to what the server said");
  assert.deepEqual(server.log, [
    "connect smtp.mail.me.com:587 starttls",
    "EHLO ahmadstrackr.me",
    "STARTTLS",
    "<tls>",
    "EHLO ahmadstrackr.me",
    "AUTH PLAIN |me@icloud.com|abcd-efgh",
    "MAIL FROM:<hello@ahmadstrackr.me>",
    "RCPT TO:<friend@gmail.com>",
    "DATA",
    "QUIT",
  ]);
  const [email] = server.messages;
  assert.match(email, /^From: Ahmad's Trackr <hello@ahmadstrackr\.me>\r\n/);
  assert.match(email, /\r\nTo: <friend@gmail\.com>\r\n/);
  assert.match(email, /\r\nReply-To: <info@ahmadstrackr\.me>\r\n/);
  assert.match(email, /\r\nSubject: Your Ahmad's Trackr link\r\n/);
  assert.match(email, /\r\nMessage-ID: <[0-9a-f-]+@ahmadstrackr\.me>\r\n/);
  const parts = email.split(/--b[0-9a-f]+(?:--)?\r\n/).slice(1);
  assert.equal(decode(parts[0].split("\r\n\r\n")[1]), MESSAGE.text);
  assert.equal(decode(parts[1].split("\r\n\r\n")[1]), MESSAGE.html);
});

test("SMTP: port 465 is TLS from the start, and a text-only email has no HTML part", async () => {
  const server = fakeSmtp();
  await sendSmtp({ to: "a@b.com", subject: "Trackr feedback", text: "Great site", reply_to: "sam@x.com" }, { ...SMTP, port: 465 }, server.connect);
  assert.equal(server.log[0], "connect smtp.mail.me.com:465 on");
  assert.ok(!server.log.includes("STARTTLS"));
  assert.match(server.messages[0], /\r\nReply-To: <sam@x\.com>\r\n/, "the email's own reply address wins");
  assert.match(server.messages[0], /\r\nContent-Type: text\/plain; charset=utf-8\r\n/);
  assert.doesNotMatch(server.messages[0], /text\/html/);
});

test("SMTP: a refusal is an error that says what the server said", async () => {
  await assert.rejects(sendSmtp(MESSAGE, SMTP, fakeSmtp({ reject: { AUTH: "535 5.7.8 authentication failed" } }).connect), /535 5\.7\.8 authentication failed/);
  await assert.rejects(sendSmtp(MESSAGE, SMTP, fakeSmtp({ reject: { RCPT: "550 5.1.1 no such user" } }).connect), /550 5\.1\.1 no such user/);
  await assert.rejects(sendSmtp(MESSAGE, SMTP, fakeSmtp({ greeting: "554 go away" }).connect), /554 go away/);
});

test("SMTP: a server that never answers is given up on, so Resend can take over", async () => {
  const started = Date.now();
  await assert.rejects(sendSmtp(MESSAGE, SMTP, fakeSmtp({ silent: true }).connect, 80), /no answer from smtp\.mail\.me\.com within 0\.08s/);
  assert.ok(Date.now() - started < 2000);
});
