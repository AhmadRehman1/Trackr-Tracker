// Every email the site sends goes through send() here, from the Worker and
// from the daily run (src/notify.js). Each type has its providers in order;
// the next is tried only when one is at its limit or down.

import { AwsClient } from "aws4fetch";
import { sendSmtp } from "./smtp.js";

export const ROUTES = {
  // Sign-up and sign-in links.
  auth: ["resend", "brevo", "ses", "smtp"],
  // The morning emails. Never Resend, so they can't use up the sign-up allowance.
  digest: ["brevo", "ses", "smtp"],
  // Feedback and alerts to the owner: same as digests.
  owner: ["brevo", "ses", "smtp"],
};

const NAME = "Ahmad's Trackr";
const TIMEOUT_MS = 15_000;
// Words providers use when an allowance or rate is used up.
const LIMIT = /quota|rate.?limit|daily.?limit|sending limit|credits|throttl|TooManyRequests|LimitExceeded|Maximum sending rate/i;

class SendError extends Error {
  constructor(message, fallback) {
    super(message);
    this.fallback = fallback;
  }
}

const from = (env) => `noreply@${env.MAIL_DOMAIN}`;
const replyTo = (env, message) => message.reply_to || env.REPLY_TO || `info@${env.MAIL_DOMAIN}`;
const sesOn = (env) => /^(1|true|yes|on)$/i.test(String(env.SES_ENABLED ?? "").trim());

const PROVIDERS = {
  resend: {
    name: "Resend",
    ready: (env) => !!(env.RESEND_API_KEY && env.MAIL_DOMAIN),
    async send(env, m) {
      const res = await post("Resend", `${env.RESEND_API_URL || "https://api.resend.com"}/emails`, {
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}` },
        body: { from: `${NAME} <${from(env)}>`, to: [m.to], reply_to: replyTo(env, m), subject: m.subject, text: m.text, ...(m.html ? { html: m.html } : {}), ...(m.headers ? { headers: m.headers } : {}) },
      });
      return res.id;
    },
  },
  brevo: {
    name: "Brevo",
    ready: (env) => !!(env.BREVO_API_KEY && env.MAIL_DOMAIN),
    async send(env, m) {
      const res = await post("Brevo", `${env.BREVO_API_URL || "https://api.brevo.com"}/v3/smtp/email`, {
        headers: { "api-key": env.BREVO_API_KEY },
        body: {
          sender: { name: NAME, email: from(env) },
          to: [{ email: m.to }],
          replyTo: { email: replyTo(env, m) },
          subject: m.subject,
          textContent: m.text,
          ...(m.html ? { htmlContent: m.html } : {}),
          ...(m.headers ? { headers: m.headers } : {}),
        },
      });
      return res.messageId;
    },
  },
  ses: {
    name: "SES",
    // Off until SES_ENABLED is set; a test of SES alone (`only`) skips the flag.
    ready: (env, forced) => !!((forced || sesOn(env)) && env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY && env.AWS_REGION && env.MAIL_DOMAIN),
    async send(env, m) {
      const aws = new AwsClient({ accessKeyId: env.AWS_ACCESS_KEY_ID, secretAccessKey: env.AWS_SECRET_ACCESS_KEY, region: env.AWS_REGION, service: "ses" });
      const data = (Data) => ({ Data, Charset: "UTF-8" });
      const res = await post("SES", `${env.SES_API_URL || `https://email.${env.AWS_REGION}.amazonaws.com`}/v2/email/outbound-emails`, {
        fetch: aws.fetch.bind(aws),
        body: {
          FromEmailAddress: `${NAME} <${from(env)}>`,
          Destination: { ToAddresses: [m.to] },
          ReplyToAddresses: [replyTo(env, m)],
          Content: {
            Simple: {
              Subject: data(m.subject),
              Body: { Text: data(m.text), ...(m.html ? { Html: data(m.html) } : {}) },
              ...(m.headers ? { Headers: Object.entries(m.headers).map(([Name, Value]) => ({ Name, Value })) } : {}),
            },
          },
        },
      });
      return res.MessageId;
    },
  },
  // The iCloud+ mailbox (about 1,000 a day), the overflow until SES is on.
  smtp: {
    name: "SMTP",
    ready: (env) => !!(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS && env.MAIL_DOMAIN),
    async send(env, m) {
      const settings = {
        host: env.SMTP_HOST,
        port: env.SMTP_PORT || 587,
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
        from: `${NAME} <${from(env)}>`,
        replyTo: replyTo(env, m),
        domain: env.MAIL_DOMAIN,
      };
      try {
        // The daily run passes its own sender (one login for the whole run).
        if (env.SMTP_SEND) return await env.SMTP_SEND(m, settings);
        const connect = env.SMTP_CONNECT ?? (await import("cloudflare:sockets")).connect;
        return await sendSmtp(m, settings, connect);
      } catch (err) {
        const message = err.message.startsWith("SMTP") ? err.message : `SMTP: ${err.message}`;
        // A refused recipient (550-553) is the address; anything else is the mailbox being full or down.
        const badAddress = (/RCPT TO.* got 55[0-3]/.test(message) || (err.command === "RCPT TO" && err.responseCode >= 550 && err.responseCode <= 553)) && !LIMIT.test(message);
        throw new SendError(message, !badAddress);
      }
    },
  },
};

/**
 * POSTs JSON and returns the reply's JSON. A failure is a SendError whose
 * `fallback` says whether the next provider should try: a limit (429 or
 * quota words) or an outage (5xx, no answer). A short per-second 429 is
 * retried once first.
 */
async function post(name, url, { headers = {}, body, fetch: doFetch = fetch }, retried = false) {
  let res;
  try {
    res = await doFetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": "ahmads-trackr", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    throw new SendError(`${name}: ${err.message}`, true);
  }
  if (res.ok) return res.json().catch(() => ({}));
  const text = (await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 300);
  if (res.status === 429 && !retried && !/quota|credit|daily|monthly/i.test(text)) {
    await new Promise((r) => setTimeout(r, 1000));
    return post(name, url, { headers, body, fetch: doFetch }, true);
  }
  throw new SendError(`${name} ${res.status}: ${text}`, res.status === 429 || res.status >= 500 || LIMIT.test(text));
}

/** Whether any provider for this type is set up. */
export const canSend = (env, type) => (ROUTES[type] ?? []).some((via) => PROVIDERS[via].ready(env));

/** "a***@gmail.com", for logs. */
export const mask = (address) => String(address).replace(/^(.)[^@]*/, "$1***");

/**
 * Sends `message` ({ to, subject, text, html?, reply_to?, headers? }) as
 * `type` ("auth", "digest" or "owner"). Resolves to { via, detail }; throws
 * if nothing sent it. A thrown error has `rejected` set when a provider
 * refused the email itself (e.g. a bad address) rather than being full or down.
 * `first` puts one of the type's providers first; `avoid` leaves providers
 * out (for someone one of them isn't reaching), unless no other is set up.
 * Test options: `only` one provider; `pretendFull` makes one act full.
 */
export async function send(env, type, message, { only = null, pretendFull = null, first = null, avoid = [] } = {}) {
  const route = ROUTES[type];
  if (!route || (only && !PROVIDERS[only])) throw new Error(`Unknown email type or provider: ${only ?? type}`);
  const reordered = route.includes(first) ? [first, ...route.filter((via) => via !== first)] : route;
  const others = reordered.filter((via) => !avoid.includes(via));
  const order = only ? [only] : others.some((via) => PROVIDERS[via].ready(env)) ? others : reordered;
  const tag = `mail type=${type} to=${mask(message.to)}`;
  const failures = [];
  for (const via of order) {
    const provider = PROVIDERS[via];
    if (!provider.ready(env, !!only)) {
      if (only) throw new Error(`${provider.name} isn't set up`);
      continue;
    }
    try {
      if (pretendFull === via) throw new SendError(`${provider.name} 429: daily_quota_exceeded (pretend, for the test)`, true);
      const id = await provider.send(env, message);
      console.log(`${tag} via=${via}${failures.length ? ` after=${failures.map((f) => f.via).join(",")}` : ""}`);
      return { via, detail: [`${provider.name} ${via === "smtp" ? "said" : "id"} ${id ?? "unknown"}`, ...failures.map((f) => `${f.name} failed first: ${f.message}`)].join("; ") };
    } catch (err) {
      failures.push({ via, name: provider.name, message: err.message, fallback: err.fallback !== false });
      if (err.fallback === false) {
        console.error(`${tag} via=${via} refused, not trying another: ${err.message}`);
        break;
      }
      console.warn(`${tag} via=${via} full or down, trying the next: ${err.message}`);
    }
  }
  if (failures.length === 0) throw new Error(`No email provider is set up for ${type} emails`);
  const error = new Error(failures.map((f) => f.message).join("; "));
  error.rejected = !failures.at(-1).fallback;
  console.error(`${tag} not sent: ${error.message}`);
  throw error;
}
