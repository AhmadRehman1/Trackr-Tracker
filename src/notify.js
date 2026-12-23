import nodemailer from "nodemailer";
import { send } from "../site/src/mail.js";

/**
 * Sends an already-rendered email ({ subject, text, html, headers? }, see
 * email.js) to `to` (by default NOTIFY_EMAIL_TO) through the shared send()
 * in site/src/mail.js, from "Ahmad's Trackr <noreply@TRACKER_DOMAIN>".
 * `type` is "digest" (Brevo, SES, then SMTP) or "auth" (Resend first).
 *
 * Environment variables:
 *   TRACKER_DOMAIN                      - the sending domain (required)
 *   BREVO_API_KEY                       - Brevo, first for digests
 *   RESEND_API_KEY                      - Resend, for sign-in links only
 *   AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_REGION, SES_ENABLED - SES
 *   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS - the iCloud+ mailbox, the last fallback
 *   MAIL_ONLY                           - test runs only: one provider (e.g. "ses")
 *   MORNING_EMAIL_VIA                   - optional: the provider to try first for
 *                                         morning emails ("smtp" for the iCloud mailbox)
 *   REPLY_TO                            - optional (default info@TRACKER_DOMAIN)
 *   NOTIFY_EMAIL_TO                     - your address
 *   FRIENDS_EMAILS                      - optional, see parseRecipients()
 *
 * `avoid` leaves providers out for this one email (e.g. ["brevo"] for
 * someone Brevo hasn't been delivering to), unless no other is set up.
 */
export async function sendEmail(message, { to = env("NOTIFY_EMAIL_TO"), type = "digest", avoid = [] } = {}) {
  if (!to) throw new Error("Cannot send notification email, missing environment variables: NOTIFY_EMAIL_TO");
  if (!mailDomain()) throw new Error("Cannot send email, missing environment variables: TRACKER_DOMAIN");
  const first = type === "digest" ? env("MORNING_EMAIL_VIA")?.toLowerCase().replace(/^icloud$/, "smtp") || null : null;
  return send(mailEnv(), type, { ...message, to }, { only: env("MAIL_ONLY")?.toLowerCase() || null, first, avoid });
}

/**
 * Sends one email, trying twice more (after 5s, then 20s) if every provider
 * was full or down. `avoid`: providers not to use for this person.
 */
export async function sendWithRetry(email, to, avoid = [], waits = [5_000, 20_000]) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await sendEmail(email, { to, avoid });
    } catch (err) {
      // A refused email (e.g. a bad address) won't go on a retry either.
      if (err.rejected || attempt >= waits.length) throw err;
      console.warn(`Retrying ${maskAddress(to)} (${err.message})`);
      await new Promise((resolve) => setTimeout(resolve, waits[attempt]));
    }
  }
}

/** The settings send() reads, trimmed (secrets pasted with a newline broke runs before). */
function mailEnv() {
  const keys = ["RESEND_API_KEY", "RESEND_API_URL", "BREVO_API_KEY", "BREVO_API_URL", "AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_REGION", "SES_ENABLED", "SES_API_URL", "SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "REPLY_TO"];
  return { ...Object.fromEntries(keys.map((k) => [k, env(k)])), MAIL_DOMAIN: mailDomain(), SMTP_SEND: sendWithSmtp };
}

/** SMTP for send(): nodemailer, over one connection for the whole run. */
async function sendWithSmtp({ to, subject, text, html, headers }, settings) {
  const info = await smtpTransport(settings).sendMail({ from: settings.from, replyTo: settings.replyTo, to, subject, text, html, ...(headers ? { headers } : {}) });
  return info.response;
}

let smtp = null;

function smtpTransport({ host, port, user, pass }) {
  // The Claude Code sandbox only reaches out through a local proxy; nodemailer tunnels SMTP through it.
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const key = [host, port, user, pass, proxy].join("\n");
  if (smtp?.key !== key) {
    smtp?.transporter.close();
    const transporter = nodemailer.createTransport({ host, port: Number(port), secure: Number(port) === 465, auth: { user, pass }, pool: true, maxConnections: 1, ...(proxy ? { proxy } : {}) });
    smtp = { key, transporter };
  }
  return smtp.transporter;
}

/** Closes the SMTP connection kept open between emails, so the run can finish. */
export function closeSmtp() {
  smtp?.transporter.close();
  smtp = null;
}

/**
 * The headers that make Gmail, Outlook and Apple Mail show their own
 * "Unsubscribe" button, which stops the emails in one click (RFC 8058).
 * `url` is the site's /api/unsubscribe/<key> address.
 */
export function unsubscribeHeaders(url) {
  return { "List-Unsubscribe": `<${url}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
}

/** "ahmadstrackr.me" from TRACKER_DOMAIN (which may be written as a URL). */
function mailDomain() {
  return env("TRACKER_DOMAIN")?.toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "") || undefined;
}

/** Friends' addresses from FRIENDS_EMAILS (see parseRecipients). */
export function friendAddresses(value = process.env.FRIENDS_EMAILS) {
  return parseRecipients(value).map((r) => r.email);
}

/**
 * [{ email, name }] from a list like "Sam <sam@gmail.com>, alex@uni.ac.uk":
 * entries separated by commas, semicolons or new lines (or spaces, between
 * bare addresses), each an address or "Name <address>". Addresses are
 * lower-cased; blanks, junk and repeats are skipped.
 */
export function parseRecipients(value) {
  const out = new Map();
  for (const item of (value ?? "").split(/[,;\n]+/)) {
    const named = /^\s*"?([^"<]*?)"?\s*<\s*([^>\s]+)\s*>\s*$/.exec(item);
    const found = named ? [{ email: named[2], name: named[1].trim() || null }] : item.split(/\s+/).map((email) => ({ email, name: null }));
    for (const { email, name } of found) {
      const address = email.toLowerCase();
      if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address) && !out.has(address)) out.set(address, { email: address, name });
    }
  }
  return [...out.values()];
}

/** "a***@gmail.com", for logs (the run logs are visible to anyone with access to the repo). */
export function maskAddress(address) {
  const [name, domain] = address.split("@");
  return `${name.slice(0, 1)}***@${domain}`;
}

// Secrets pasted into GitHub with a trailing newline broke every run once.
function env(key) {
  return process.env[key]?.trim() || undefined;
}
