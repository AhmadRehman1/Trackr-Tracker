import nodemailer from "nodemailer";

/**
 * Sends an email listing newly-seen Spring Week entries.
 *
 * Reads SMTP config from environment variables:
 *   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS  - transport credentials
 *   NOTIFY_EMAIL_FROM                            - "From" address (defaults to SMTP_USER)
 *   NOTIFY_EMAIL_TO                               - recipient address
 */
export async function notifyNewEntries(newEntries) {
  const [SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, NOTIFY_EMAIL_TO] = [
    "SMTP_HOST",
    "SMTP_PORT",
    "SMTP_USER",
    "SMTP_PASS",
    "NOTIFY_EMAIL_TO",
  ].map(env);

  const missing = ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "NOTIFY_EMAIL_TO"].filter(
    (key) => !env(key),
  );
  if (missing.length > 0) {
    throw new Error(
      `Cannot send notification email, missing environment variables: ${missing.join(", ")}`,
    );
  }

  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;

  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT),
    secure: Number(SMTP_PORT) === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
    // This sandbox's outbound network only goes through a local proxy
    // (see /root/.ccr/README.md); nodemailer tunnels SMTP through an
    // http(s):// proxy via CONNECT when this is set.
    ...(proxy ? { proxy } : {}),
  });

  const listHtml = newEntries.map((entry) => `<li>${escapeHtml(entry)}</li>`).join("\n");
  const listText = newEntries.map((entry) => `- ${entry}`).join("\n");

  await transporter.sendMail({
    from: env("NOTIFY_EMAIL_FROM") || SMTP_USER,
    to: NOTIFY_EMAIL_TO,
    subject: `${newEntries.length} new UK Finance Spring Week listing${newEntries.length === 1 ? "" : "s"}`,
    text: `New Spring Week entries found on The Trackr:\n\n${listText}\n\nhttps://app.the-trackr.com/uk-finance/spring-weeks`,
    html: `<p>New Spring Week entries found on <a href="https://app.the-trackr.com/uk-finance/spring-weeks">The Trackr</a>:</p><ul>${listHtml}</ul>`,
  });
}

// Secrets pasted into GitHub with a trailing newline (as SMTP_HOST was) made
// every scheduled run fail with "getaddrinfo ENOTFOUND <host>\n".
function env(key) {
  return process.env[key]?.trim() || undefined;
}

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
