import { createServer } from "node:http";

// One fake server for all three email APIs (site/src/mail.js), told apart
// by path. `answers` holds, per provider, the replies to give in turn
// ({ status, body }); after those, each one accepts.

const PATHS = { "/emails": "resend", "/v3/smtp/email": "brevo", "/v2/email/outbound-emails": "ses" };
const OK = { resend: '{"id":"re_1"}', brevo: '{"messageId":"<br_1@brevo>"}', ses: '{"MessageId":"ses_1"}' };

export async function fakeProviders(answers = {}, { lastEvent = "delivered", readStatus = 200 } = {}) {
  const sent = [];
  const queues = { resend: [...(answers.resend ?? [])], brevo: [...(answers.brevo ?? [])], ses: [...(answers.ses ?? [])] };
  const server = createServer((req, res) => {
    // GET /emails/<id>: what Resend says became of an email.
    if (req.method === "GET") {
      res.writeHead(readStatus, { "Content-Type": "application/json" });
      return res.end(JSON.stringify(readStatus === 200 ? { last_event: lastEvent } : { message: "restricted" }));
    }
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const via = PATHS[new URL(req.url, "http://x").pathname];
      if (!via) return res.writeHead(404).end("{}");
      sent.push({ via, headers: req.headers, body: JSON.parse(raw) });
      const { status = 200, body = OK[via] } = queues[via].shift() ?? {};
      res.writeHead(status, { "Content-Type": "application/json" }).end(body);
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${server.address().port}`;
  return {
    url,
    sent,
    to: (via) => sent.filter((s) => s.via === via),
    // Settings pointing every provider here, keys set, SES on.
    env: (extra = {}) => ({
      MAIL_DOMAIN: "ahmadstrackr.me",
      RESEND_API_KEY: "re_key",
      RESEND_API_URL: url,
      BREVO_API_KEY: "br_key",
      BREVO_API_URL: url,
      AWS_ACCESS_KEY_ID: "AKIDTEST",
      AWS_SECRET_ACCESS_KEY: "secret",
      AWS_REGION: "eu-west-2",
      SES_API_URL: url,
      SES_ENABLED: "true",
      ...extra,
    }),
    close: () => new Promise((r) => server.close(r)),
  };
}

export const QUOTA = {
  resend: { status: 429, body: '{"statusCode":429,"name":"daily_quota_exceeded","message":"You have exceeded your daily email sending quota."}' },
  brevo: { status: 402, body: '{"code":"not_enough_credits","message":"Not enough credits"}' },
  ses: { status: 400, body: '{"message":"Daily message quota exceeded."}' },
};
