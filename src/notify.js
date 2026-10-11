import nodemailer from "nodemailer";

/**
 * Emails a digest of newly-seen opportunities, grouped by source.
 *
 * `sections` is [{ name, firstScan, entries: [{ company, title, url, details, notOnTrackr }] }].
 * `warnings` is a list of strings about sources that couldn't be checked.
 *
 * Reads SMTP config from environment variables:
 *   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS  - transport credentials
 *   NOTIFY_EMAIL_FROM                            - "From" address (defaults to SMTP_USER)
 *   NOTIFY_EMAIL_TO                              - recipient address
 */
export async function sendDigest({ sections, warnings = [] }) {
  const missing = ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "NOTIFY_EMAIL_TO"].filter(
    (key) => !env(key),
  );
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

  const total = sections.reduce((n, s) => n + s.entries.length, 0);
  const flagged = sections.reduce((n, s) => n + s.entries.filter((e) => e.notOnTrackr).length, 0);

  await transporter.sendMail({
    from: env("NOTIFY_EMAIL_FROM") || env("SMTP_USER"),
    to: env("NOTIFY_EMAIL_TO"),
    subject:
      `${total} new first-year opportunit${total === 1 ? "y" : "ies"}` +
      (flagged > 0 ? ` (${flagged} at firms not on The Trackr)` : ""),
    text: renderText(sections, warnings),
    html: renderHtml(sections, warnings),
  });
}

// Secrets pasted into GitHub with a trailing newline (as SMTP_HOST was) made
// every scheduled run fail with "getaddrinfo ENOTFOUND <host>\n".
function env(key) {
  return process.env[key]?.trim() || undefined;
}

function heading(section) {
  return section.firstScan
    ? `${section.name}: first check, ${section.entries.length} currently listed`
    : `${section.name}: ${section.entries.length} new`;
}

const FLAG = "★ not on The Trackr";

function renderText(sections, warnings) {
  const blocks = sections.map((s) => {
    const lines = s.entries.map((e) =>
      [
        `- ${e.company} — ${e.title}${e.notOnTrackr ? `  [${FLAG}]` : ""}`,
        e.details && `  ${e.details}`,
        `  ${e.url}`,
      ]
        .filter(Boolean)
        .join("\n"),
    );
    return `${heading(s)}\n\n${lines.join("\n")}`;
  });
  if (warnings.length > 0) blocks.push(`Couldn't check:\n${warnings.map((w) => `- ${w}`).join("\n")}`);
  return blocks.join("\n\n");
}

function renderHtml(sections, warnings) {
  const blocks = sections.map((s) => {
    const items = s.entries.map(
      (e) =>
        `<li><a href="${escapeHtml(e.url)}">${escapeHtml(`${e.company} — ${e.title}`)}</a>` +
        (e.notOnTrackr ? ` <strong>${FLAG}</strong>` : "") +
        (e.details ? `<br><small>${escapeHtml(e.details)}</small>` : "") +
        `</li>`,
    );
    return `<h3>${escapeHtml(heading(s))}</h3><ul>${items.join("\n")}</ul>`;
  });
  if (warnings.length > 0) {
    blocks.push(`<p><small>Couldn't check:</small></p><ul>${warnings.map((w) => `<li><small>${escapeHtml(w)}</small></li>`).join("")}</ul>`);
  }
  return blocks.join("\n");
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
