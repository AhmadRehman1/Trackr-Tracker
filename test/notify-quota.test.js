import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer as createHttpServer } from "node:http";
import { createServer as createTcpServer } from "node:net";

// When Resend's daily or monthly allowance runs out partway through a run,
// the rest of that run's emails go straight to SMTP (iCloud+). In a file of
// its own: once set, that holds for the rest of the process.
delete process.env.HTTPS_PROXY;
delete process.env.https_proxy;
const { sendEmail } = await import("../src/notify.js");

/** Resend answering each request with the next of `answers` ({ status, body }), then 200. */
async function fakeResend(answers) {
  const requests = [];
  const server = createHttpServer((req, res) => {
    req.resume();
    req.on("end", () => {
      requests.push(Date.now());
      const { status = 200, body = '{"id":"x"}' } = answers.shift() ?? {};
      res.writeHead(status, { "Content-Type": "application/json" }).end(body);
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { url: `http://127.0.0.1:${server.address().port}`, requests, close: () => new Promise((r) => server.close(r)) };
}

/** Just enough of an SMTP server to take a message; records who each was for. */
async function fakeSmtp() {
  const delivered = [];
  const server = createTcpServer((socket) => {
    let data = false;
    let to = [];
    let buffer = "";
    const say = (line) => socket.write(`${line}\r\n`);
    say("220 fake ESMTP");
    socket.on("data", (chunk) => {
      buffer += chunk;
      let end;
      while ((end = buffer.indexOf("\r\n")) >= 0) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (data) {
          if (line === ".") {
            data = false;
            delivered.push(to);
            to = [];
            say("250 queued");
          }
          continue;
        }
        const verb = line.slice(0, 4).toUpperCase();
        if (verb === "EHLO") say("250-fake\r\n250 AUTH PLAIN LOGIN");
        else if (verb === "AUTH") say("235 ok");
        else if (verb === "MAIL") say("250 ok");
        else if (verb === "RCPT") (to.push(/<(.+)>/.exec(line)[1]), say("250 ok"));
        else if (verb === "DATA") ((data = true), say("354 go ahead"));
        else if (verb === "QUIT") (say("221 bye"), socket.end());
        else say("250 ok");
      }
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { port: server.address().port, delivered, close: () => new Promise((r) => server.close(r)) };
}

const QUOTA = { status: 429, body: '{"statusCode":429,"name":"daily_quota_exceeded","message":"You have exceeded your daily email sending quota."}' };
const MESSAGE = { subject: "Hi", text: "t", html: "<p>t</p>" };

let resend, smtp;
before(async () => {
  smtp = await fakeSmtp();
});
after(async () => {
  await smtp.close();
  await resend?.close();
});

const setEnv = (vars) => {
  for (const k of ["RESEND_API_KEY", "RESEND_API_URL", "TRACKER_DOMAIN", "NOTIFY_EMAIL_TO", "FORCE_SMTP", "SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "NOTIFY_EMAIL_FROM"]) delete process.env[k];
  Object.assign(process.env, vars);
};

test("a used-up allowance isn't retried, and the rest of the run goes straight to SMTP", async () => {
  resend = await fakeResend([QUOTA]);
  setEnv({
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
  setEnv({ RESEND_API_KEY: "k", RESEND_API_URL: resend.url, TRACKER_DOMAIN: "ahmadstrackr.me" });

  const started = Date.now();
  await assert.rejects(sendEmail(MESSAGE, { to: "a@uni.ac.uk" }), /Resend 429: .*daily_quota_exceeded/);
  assert.equal(resend.requests.length, 1);
  assert.ok(Date.now() - started < 1_000);
});
