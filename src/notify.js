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
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, NOTIFY_EMAIL_TO } =
    process.env;

  const missing = ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "NOTIFY_EMAIL_TO"].filter(
    (key) => !process.env[key],
  );
  if (missing.length > 0) {
    throw new Error(
      `Cannot send notification email, missing environment variables: ${missing.join(", ")}`,
    );
  }

  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT),
    secure: Number(SMTP_PORT) === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });

  const listHtml = newEntries.map((entry) => `<li>${escapeHtml(entry)}</li>`).join("\n");
  const listText = newEntries.map((entry) => `- ${entry}`).join("\n");

  await transporter.sendMail({
    from: process.env.NOTIFY_EMAIL_FROM || SMTP_USER,
    to: NOTIFY_EMAIL_TO,
    subject: `${newEntries.length} new UK Finance Spring Week listing${newEntries.length === 1 ? "" : "s"}`,
    text: `New Spring Week entries found on The Trackr:\n\n${listText}\n\nhttps://app.the-trackr.com/uk-finance/spring-weeks`,
    html: `<p>New Spring Week entries found on <a href="https://app.the-trackr.com/uk-finance/spring-weeks">The Trackr</a>:</p><ul>${listHtml}</ul>`,
  });
}

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
