import nodemailer from "nodemailer";

/**
 * Sends an already-rendered email ({ subject, text, html }, see email.js) to
 * `to`, by default NOTIFY_EMAIL_TO.
 *
 * Through Resend, from "Ahmad's Trackr <noreply@TRACKER_DOMAIN>" (the same
 * sender as the website's sign-in emails), when RESEND_API_KEY and
 * TRACKER_DOMAIN are set. Replies go to info@TRACKER_DOMAIN (or REPLY_TO). If Resend refuses
 * (e.g. its daily limit) and SMTP is set up, it falls back to SMTP so the
 * email still goes, and says so in the log. Once Resend says its daily or
 * monthly allowance is used up, the rest of the run's emails go straight to
 * SMTP rather than asking Resend again for each one.
 *
 * With MORNING_EMAIL_VIA=smtp it's the other way round: SMTP (iCloud+)
 * first, and Resend only if SMTP refuses. That leaves Resend's monthly
 * allowance for the website's sign-up emails, which can only use Resend.
 *
 * Environment variables:
 *   RESEND_API_KEY, TRACKER_DOMAIN               - Resend (preferred)
 *   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS  - SMTP (fallback, or without Resend)
 *   NOTIFY_EMAIL_FROM                            - SMTP "From" (defaults to SMTP_USER)
 *   REPLY_TO                                     - optional, where replies go (default info@TRACKER_DOMAIN)
 *   MORNING_EMAIL_VIA                            - "smtp": SMTP first, Resend as the backup
 *   FORCE_SMTP                                   - test runs only: SMTP only, to check it works
 *   NOTIFY_EMAIL_TO                              - your address
 *   FRIENDS_EMAILS                               - optional, see parseRecipients()
 */
export async function sendEmail(message, { to = env("NOTIFY_EMAIL_TO") } = {}) {
  if (!to) throw new Error("Cannot send notification email, missing environment variables: NOTIFY_EMAIL_TO");
  const domain = mailDomain();
  const resendReady = env("RESEND_API_KEY") && domain && !env("FORCE_SMTP");
  if (env("MORNING_EMAIL_VIA")?.toLowerCase() === "smtp" && smtpConfigured()) {
    try {
      return await sendWithSmtp(message, to);
    } catch (err) {
      if (!resendReady) throw err;
      console.warn(`SMTP couldn't send to ${maskAddress(to)} (${err.message}), so sending it by Resend instead.`);
      return sendWithResend(message, to, domain);
    }
  }
  if (resendReady && !(resendQuotaUsed && smtpConfigured())) {
    try {
      return await sendWithResend(message, to, domain);
    } catch (err) {
      if (!smtpConfigured()) throw err;
      console.warn(`Resend couldn't send to ${maskAddress(to)} (${err.message}), so sending it by SMTP instead.`);
    }
  }
  return sendWithSmtp(message, to);
}

/**
 * The headers that make Gmail, Outlook and Apple Mail show their own
 * "Unsubscribe" button, which stops the emails in one click (RFC 8058).
 * `url` is the site's /api/unsubscribe/<key> address.
 */
export function unsubscribeHeaders(url) {
  return { "List-Unsubscribe": `<${url}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
}

// Set when Resend answers that its daily or monthly allowance is used up.
let resendQuotaUsed = false;

/**
 * Resend allows a few requests a second: a 429 is retried after a short
 * wait (`waits`, in ms) before giving up. A 429 for its daily or monthly
 * allowance ("daily_quota_exceeded") isn't: waiting won't help.
 */
export async function sendWithResend({ subject, text, html, headers }, to, domain, waits = [1_000, 2_000, 4_000]) {
  const replyTo = replyAddress();
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${env("RESEND_API_URL") || "https://api.resend.com"}/emails`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json", "User-Agent": "ahmads-trackr" },
      body: JSON.stringify({ from: `Ahmad's Trackr <noreply@${domain}>`, to: [to], ...(replyTo ? { reply_to: replyTo } : {}), subject, text, html, ...(headers ? { headers } : {}) }),
      signal: AbortSignal.timeout(30_000),
    });
    if (res.ok) return;
    const body = await res.text();
    const detail = `Resend ${res.status}: ${body.slice(0, 200)}`;
    if (res.status === 429 && /quota/i.test(body)) {
      resendQuotaUsed = true;
      throw new Error(detail);
    }
    if (res.status !== 429 || attempt >= waits.length) throw new Error(detail);
    await new Promise((resolve) => setTimeout(resolve, waits[attempt]));
  }
}

async function sendWithSmtp({ subject, text, html, headers }, to) {
  const missing = ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS"].filter((key) => !env(key));
  if (missing.length > 0) {
    throw new Error(
      `Cannot send notification email, missing environment variables: ${missing.join(", ")} (or RESEND_API_KEY and TRACKER_DOMAIN)`,
    );
  }

  await smtpTransport().sendMail({
    // A custom From is used as given (it may already be "Name <address>").
    from: env("NOTIFY_EMAIL_FROM") || { name: "Ahmad's Trackr", address: env("SMTP_USER") },
    ...(replyAddress() ? { replyTo: replyAddress() } : {}),
    to,
    subject,
    text,
    html,
    ...(headers ? { headers } : {}),
  });
}

// One SMTP connection for the whole run, rather than logging in again for
// every email (a morning run sends one per person).
let smtp = null;

function smtpTransport() {
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const port = Number(env("SMTP_PORT"));
  const key = [env("SMTP_HOST"), port, env("SMTP_USER"), env("SMTP_PASS"), proxy].join("\n");
  if (smtp?.key !== key) {
    smtp?.transporter.close();
    const transporter = nodemailer.createTransport({
      host: env("SMTP_HOST"),
      port,
      secure: port === 465,
      auth: { user: env("SMTP_USER"), pass: env("SMTP_PASS") },
      pool: true,
      maxConnections: 1,
      // The Claude Code sandbox's outbound network only goes through a local
      // proxy (see /root/.ccr/README.md); nodemailer tunnels SMTP through an
      // http(s):// proxy via CONNECT when this is set.
      ...(proxy ? { proxy } : {}),
    });
    smtp = { key, transporter };
  }
  return smtp.transporter;
}

/** Closes the SMTP connection kept open between emails, so the run can finish. */
export function closeSmtp() {
  smtp?.transporter.close();
  smtp = null;
}

const smtpConfigured = () => ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS"].every((key) => env(key));

/** Where replies go: REPLY_TO, else info@ the site's domain (questions and replies land there). */
function replyAddress() {
  return env("REPLY_TO") || (mailDomain() ? `info@${mailDomain()}` : undefined);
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

// Secrets pasted into GitHub with a trailing newline (as SMTP_HOST was) made
// every scheduled run fail with "getaddrinfo ENOTFOUND <host>\n".
function env(key) {
  return process.env[key]?.trim() || undefined;
}
