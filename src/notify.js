import nodemailer from "nodemailer";

/**
 * Sends an already-rendered email ({ subject, text, html }, see email.js) to
 * `to`, by default NOTIFY_EMAIL_TO.
 *
 * Reads SMTP config from environment variables:
 *   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS  - transport credentials
 *   NOTIFY_EMAIL_FROM                            - "From" address (defaults to SMTP_USER)
 *   NOTIFY_EMAIL_TO                              - your address
 *   FRIENDS_EMAILS                               - optional, see parseRecipients()
 */
export async function sendEmail({ subject, text, html }, { to = env("NOTIFY_EMAIL_TO") } = {}) {
  const missing = ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS"].filter((key) => !env(key));
  if (!to) missing.push("NOTIFY_EMAIL_TO");
  if (missing.length > 0) {
    throw new Error(
      `Cannot send notification email, missing environment variables: ${missing.join(", ")}`,
    );
  }

  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const port = Number(env("SMTP_PORT"));

  const transporter = nodemailer.createTransport({
    host: env("SMTP_HOST"),
    port,
    secure: port === 465,
    auth: { user: env("SMTP_USER"), pass: env("SMTP_PASS") },
    // The Claude Code sandbox's outbound network only goes through a local
    // proxy (see /root/.ccr/README.md); nodemailer tunnels SMTP through an
    // http(s):// proxy via CONNECT when this is set.
    ...(proxy ? { proxy } : {}),
  });

  await transporter.sendMail({
    // A custom From is used as given (it may already be "Name <address>").
    from: env("NOTIFY_EMAIL_FROM") || { name: "Ahmad's Trackr", address: env("SMTP_USER") },
    to,
    subject,
    text,
    html,
  });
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
