import nodemailer from "nodemailer";

/**
 * Sends an already-rendered email ({ subject, text, html }, see email.js) to
 * `to`, by default NOTIFY_EMAIL_TO.
 *
 * Reads SMTP config from environment variables:
 *   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS  - transport credentials
 *   NOTIFY_EMAIL_FROM                            - "From" address (defaults to SMTP_USER)
 *   NOTIFY_EMAIL_TO                              - your address
 *   FRIENDS_EMAILS                               - optional, see friendAddresses()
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
    from: env("NOTIFY_EMAIL_FROM") || { name: "Spring week watcher", address: env("SMTP_USER") },
    to,
    subject,
    text,
    html,
  });
}

/** Friends' addresses from FRIENDS_EMAILS: separated by commas, semicolons, spaces or new lines. */
export function friendAddresses(value = process.env.FRIENDS_EMAILS) {
  return [...new Set((value ?? "").split(/[\s,;]+/).filter((a) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a)))];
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
