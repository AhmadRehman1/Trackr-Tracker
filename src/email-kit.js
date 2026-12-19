// The shared look of every email a student gets: the morning email
// (src/email.js), the sign-in link (src/link-email.js) and the evening
// reminder (site/src/reminders.js). Tables and inline styles, which is what
// Gmail, Apple Mail and Outlook reliably draw, in the site's colours (the
// trackr-design skill), with a dark version for the mail apps that follow
// the phone's dark mode (Apple Mail, Outlook for Mac): every coloured
// element carries a class the dark styles below recolour.

export const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const SERIF = "Georgia, 'Times New Roman', serif";

// The site's tokens (site/public/styles.css :root), light then dark.
export const C = { bg: "#fafaf8", surface: "#fffffe", border: "#e6e6e1", ink: "#14161a", muted: "#5d616b", accent: "#1e3a8a", alert: "#a1262b", ok: "#246b45" };
const DARK = { bg: "#111214", surface: "#18191c", border: "#2a2c31", ink: "#ecedef", muted: "#a0a4ad", accent: "#9db2e8", alert: "#e7958f", ok: "#8cc7a2" };

export const BRAND = "Ahmad's Trackr";

export function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Dark mode, and phones. Gmail ignores the dark part and keeps the light
// colours inline; Outlook on Windows ignores all of it.
const STYLE = `<style>
:root { color-scheme: light dark; supported-color-schemes: light dark; }
a { text-decoration: none; }
@media only screen and (max-width: 480px) {
  .t-pad { padding-left: 16px !important; padding-right: 16px !important; }
  .t-h1 { font-size: 30px !important; }
  .t-when { display: block !important; text-align: left !important; padding: 6px 0 0 !important; }
  .t-detail { display: block !important; }
  .t-figure { display: inline-block !important; width: 50% !important; box-sizing: border-box; border-left: 0 !important; padding: 12px 8px 12px 0 !important; }
  .t-figure-n { font-size: 28px !important; }
}
@media (prefers-color-scheme: dark) {
  .t-bg { background: ${DARK.bg} !important; }
  .t-card { background: ${DARK.surface} !important; border-color: ${DARK.border} !important; }
  .t-ink { color: ${DARK.ink} !important; }
  .t-muted { color: ${DARK.muted} !important; }
  .t-accent { color: ${DARK.accent} !important; }
  .t-alert { color: ${DARK.alert} !important; }
  .t-ok { color: ${DARK.ok} !important; }
  .t-rule { border-color: ${DARK.ink} !important; }
  .t-hair { border-color: ${DARK.border} !important; }
  .t-button { background: ${DARK.accent} !important; }
  .t-button a { color: ${DARK.bg} !important; }
  .t-logo { display: none !important; }
  .t-logo-dark { display: block !important; width: auto !important; max-height: none !important; overflow: visible !important; }
}
</style>`;

/** A link in the accent (or another tone): `weight` 600 for one that names the next step. */
export function link(url, text, { weight = 400, tone = "accent", underline = false } = {}) {
  return `<a href="${esc(url)}" class="t-${tone}" style="color:${C[tone]};font-weight:${weight};text-decoration:${underline ? "underline" : "none"};">${esc(text)}</a>`;
}

/**
 * The one filled button in an email. A table cell carries the colour, so
 * Outlook on Windows (which ignores padding on links) draws it whole.
 */
export function button(url, text) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td class="t-button" bgcolor="${C.accent}" style="border-radius:6px;background:${C.accent};mso-padding-alt:13px 22px;"><a href="${esc(url)}" style="display:inline-block;padding:13px 22px;font-family:${FONT};font-size:15px;line-height:20px;font-weight:700;color:${C.bg};text-decoration:none;">${esc(text)}</a></td>
</tr></table>`;
}

/** Small capitals: 12px, spaced, in a colour (the accent unless said). */
export function label(text, tone = "accent") {
  return `<span class="t-${tone}" style="font-size:12px;line-height:16px;letter-spacing:0.07em;font-weight:700;text-transform:uppercase;color:${C[tone]};">${esc(text)}</span>`;
}

/**
 * A section's heading: a 2px ink rule above, the title, its count beside
 * it, and a line on what's in it (with an optional link at its end).
 */
export function sectionHead({ title, count = null, note = null, link: tail = null }) {
  return `<tr><td class="t-pad" style="padding:40px 2px 12px;">
<h2 class="t-ink t-rule" style="margin:0;padding-top:14px;border-top:2px solid ${C.ink};font-family:${FONT};font-size:20px;line-height:26px;font-weight:700;letter-spacing:-0.02em;color:${C.ink};">${esc(title)}${count === null ? "" : `<span class="t-muted" style="font-weight:600;color:${C.muted};">&nbsp; ${esc(count)}</span>`}</h2>
${note || tail ? `<p class="t-muted" style="margin:6px 0 0;font-size:14px;line-height:21px;color:${C.muted};">${esc(note ?? "")}${tail ? `${note ? " " : ""}${tail}` : ""}</p>` : ""}
</td></tr>
`;
}

/** A white card of rows, each under a hairline but the first. `rows` are cardRow()s. */
export function card(rows) {
  return `<tr><td>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="t-card" style="background:${C.surface};border:1px solid ${C.border};border-radius:10px;border-collapse:separate;">
${rows.join("\n")}
</table>
</td></tr>
`;
}

/** One row of a card. */
export function cardRow(inner, { first = false, pad = "18px 20px" } = {}) {
  return `<tr><td class="t-hair t-pad" style="padding:${pad};${first ? "" : `border-top:1px solid ${C.border};`}font-family:${FONT};">${inner}</td></tr>`;
}

/**
 * A row's main line: the firm (or what it's about) on the left, and a date
 * or status on the right (under it on phones), which never wraps.
 */
export function rowHead(left, right) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td class="t-detail" valign="top" style="font-family:${FONT};overflow-wrap:anywhere;">${left}</td>
${right ? `<td class="t-when deadline" valign="top" align="right" style="padding-left:12px;white-space:nowrap;font-family:${FONT};">${right}</td>` : ""}
</tr></table>`;
}

/** "Ahmad's Trackr", the wordmark: the site's image, with a light version for dark mode (or text without either). */
function wordmark(brandImage) {
  if (!brandImage) {
    return `<div class="t-ink" style="font-family:${SERIF};font-size:23px;line-height:30px;font-weight:bold;color:${C.ink};">Ahmad's <s class="t-accent" style="color:${C.accent};font-style:italic;text-decoration-color:${C.accent};text-decoration-thickness:2px;">Trackr</s></div>`;
  }
  const dark = brandImage.replace(/brand\.png$/, "brand-dark.png");
  return `<img class="t-logo" src="${esc(brandImage)}" width="173" height="34" alt="${esc(BRAND)}" style="display:block;border:0;width:173px;height:34px;">${
    dark !== brandImage
      ? `<!--[if !mso]><!--><div class="t-logo-dark" style="display:none;width:0;max-height:0;overflow:hidden;mso-hide:all;"><img src="${esc(dark)}" width="173" height="34" alt="${esc(BRAND)}" style="display:block;border:0;width:173px;height:34px;"></div><!--<![endif]-->`
      : ""
  }`;
}

/**
 * A whole email. `masthead` is { label, headline, lede?, button?: [url, text],
 * after? } (after: HTML under the button, such as the figures); `body` is
 * table rows (sectionHead, card...); `footer` is lines of HTML.
 */
export function layout({ title, preheader = "", brandImage = null, date = null, masthead, body = "", footer = [] }) {
  const m = masthead;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${esc(title)}</title>
${STYLE}
</head>
<body class="t-bg" style="margin:0;padding:0;background:${C.bg};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="t-bg" style="background:${C.bg};">
<tr><td align="center" style="padding:28px 12px 40px;">
<!--[if mso]><table role="presentation" width="640" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:640px;font-family:${FONT};">
<tr><td class="t-pad" style="padding:0 2px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td valign="middle">${wordmark(brandImage)}</td>
${date ? `<td align="right" valign="middle" class="t-muted" style="font-family:${FONT};font-size:12px;line-height:16px;font-weight:700;letter-spacing:0.07em;text-transform:uppercase;color:${C.muted};">${esc(date)}</td>` : ""}
</tr></table></td></tr>
<tr><td class="t-pad t-rule masthead" style="padding:24px 2px 4px;border-top:2px solid ${C.ink};">
${m.label ? `<div>${label(m.label)}</div>` : ""}
<h1 class="t-ink t-h1" style="margin:10px 0 0;font-family:${FONT};font-size:38px;line-height:42px;font-weight:700;letter-spacing:-0.04em;color:${C.ink};">${esc(m.headline)}</h1>
${m.lede ? `<p class="t-muted" style="margin:14px 0 0;font-size:16px;line-height:24px;color:${C.muted};">${m.lede}</p>` : ""}
${m.button ? `<div style="margin-top:22px;">${button(...m.button)}</div>` : ""}
${m.after ?? ""}
</td></tr>
${body}
${
  footer.length
    ? `<tr><td class="t-pad" style="padding:48px 2px 0;"><div class="t-muted t-hair" style="padding-top:18px;border-top:1px solid ${C.border};font-size:13px;line-height:20px;color:${C.muted};">${footer.map((line, i) => `<p style="margin:${i ? "8px" : "0"} 0 0;">${line}</p>`).join("")}</div></td></tr>`
    : ""
}
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>
`;
}
