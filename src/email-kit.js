// The shared look of every email a student gets: the morning email
// (src/email.js), the sign-in link (src/link-email.js) and the evening
// reminder (site/src/reminders.js). Each opens at night, like the site: a dark
// masthead with the City along its foot, then daylight for the lists. Tables
// and inline styles, which is what Gmail, Apple Mail and Outlook reliably
// draw, in the site's colours (the trackr-design skill), with a dark version
// for the mail apps that follow the phone's dark mode (Apple Mail, Outlook for
// Mac): every coloured element in the daylight part carries a class the dark
// styles below recolour. The masthead is the same in both.

import { isWinter } from "./season.js";

export const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

// The site's tokens (site/public/styles.css :root), light then dark.
export const C = { bg: "#eff4f4", surface: "#fffffe", border: "#d5dfe1", ink: "#06191f", muted: "#49606a", accent: "#005468", alert: "#b8301a", ok: "#17694a", lit: "#ffc061", onLit: "#1f1200" };
const DARK = { bg: "#071a21", surface: "#0d252e", border: "#28404a", ink: "#eaf2f2", muted: "#a3b9bf", accent: "#ffc061", alert: "#ff8a70", ok: "#86d9ae" };

// The masthead's colours (the site's .night), the same in light and dark mode.
export const NIGHT = { bg: "#05161c", card: "#0b222b", line: "#21363d", ink: "#eaf2f2", muted: "#a3b9bf", lit: "#ffc061", alert: "#ff8a70", hot: "#f0452b", dim: "#1b4351" };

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
  .t-outer { padding: 0 0 32px !important; }
  .t-band { border-radius: 0 !important; }
  .t-pad { padding-left: 16px !important; padding-right: 16px !important; }
  .t-gut { padding-left: 8px !important; padding-right: 8px !important; }
  .t-h1 { font-size: 34px !important; line-height: 37px !important; }
  .t-when { display: block !important; text-align: left !important; padding: 6px 0 0 !important; }
  .t-detail { display: block !important; }
  .t-figure { display: inline-block !important; width: 50% !important; box-sizing: border-box; border-left: 0 !important; padding: 12px 8px 12px 0 !important; }
  .t-third { width: 33% !important; }
  .t-figure-n { font-size: 32px !important; }
}
@media (prefers-color-scheme: dark) {
  .t-bg { background: ${DARK.bg} !important; }
  .t-card { background: ${DARK.surface} !important; border-color: ${DARK.border} !important; }
  .t-ink { color: ${DARK.ink} !important; }
  .t-muted { color: ${DARK.muted} !important; }
  .t-accent { color: ${DARK.accent} !important; }
  .t-alert { color: ${DARK.alert} !important; }
  .t-ok { color: ${DARK.ok} !important; }
  .t-hair { border-color: ${DARK.border} !important; }
}
</style>`;

// Apart, as Gmail throws away a whole block over one thing it can't read: the
// towers' windows (without them they're plain blocks).
const WINDOWS = `<style>
.t-tower { background-image: repeating-linear-gradient(to top, ${NIGHT.bg} 0, ${NIGHT.bg} 2px, transparent 2px, transparent 7px) !important; }
</style>`;

/** The site's typeface where a mail app takes one (Apple Mail); kept from Outlook, which would fall back to Times. */
function typeface(origin) {
  return `<!--[if !mso]><!--><style>
@font-face { font-family: "Mona Sans"; src: url("${origin}/fonts/mona-sans.woff2") format("woff2"); font-weight: 200 900; font-stretch: 75% 125%; }
.t-h1, .t-h2, .t-figure-n, .t-firm { font-family: "Mona Sans", ${FONT} !important; }
.t-h1, .t-figure-n { font-stretch: 112%; font-weight: 600 !important; }
</style><!--<![endif]-->`;
}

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
<td class="t-button" bgcolor="${C.lit}" style="border-radius:4px;background:${C.lit};mso-padding-alt:13px 22px;"><a href="${esc(url)}" style="display:inline-block;padding:13px 22px;font-family:${FONT};font-size:15px;line-height:20px;font-weight:700;color:${C.onLit};text-decoration:none;">${esc(text)}</a></td>
</tr></table>`;
}

/** A small line above or beside something, in a colour (the accent unless said). */
export function label(text, tone = "accent") {
  return `<span class="t-${tone}" style="font-size:14px;line-height:20px;font-weight:700;color:${C[tone]};">${esc(text)}</span>`;
}

/** A section's heading: the title, its count beside it, and a line on what's in it (with an optional link at its end). */
export function sectionHead({ title, count = null, note = null, link: tail = null }) {
  return `<tr><td class="t-pad" style="padding:48px 4px 14px;">
<h2 class="t-ink t-h2" style="margin:0;font-family:${FONT};font-size:24px;line-height:29px;font-weight:700;letter-spacing:-0.025em;color:${C.ink};">${esc(title)}${count === null ? "" : `<span class="t-muted" style="font-size:17px;font-weight:600;letter-spacing:0;color:${C.muted};">&nbsp; ${esc(count)}</span>`}</h2>
${note || tail ? `<p class="t-muted" style="margin:6px 0 0;font-size:15px;line-height:22px;color:${C.muted};">${esc(note ?? "")}${tail ? `${note ? " " : ""}${tail}` : ""}</p>` : ""}
</td></tr>
`;
}

/** A white card of rows, each under a hairline but the first. `rows` are cardRow()s. */
export function card(rows) {
  return `<tr><td class="t-gut">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="t-card" style="background:${C.surface};border:1px solid ${C.border};border-radius:12px;border-collapse:separate;">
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

/** A firm's name at the head of a row. */
export function firmName(name) {
  return `<div class="t-ink t-firm" style="font-size:17px;line-height:23px;font-weight:700;letter-spacing:-0.012em;color:${C.ink};">${esc(name)}</div>`;
}

/** A date or status that's close: red, with the site's small lit square. */
export function urgentText(text) {
  return `<span class="t-alert" style="font-size:14px;line-height:23px;font-weight:700;color:${C.alert};"><span aria-hidden="true" style="font-size:11px;color:${NIGHT.hot};">&#9632;</span>&nbsp;${esc(text)}</span>`;
}

/** The wordmark for the night masthead: the site's image, or text without it. */
function wordmark(brandImage) {
  if (!brandImage) return `<div style="font-family:${FONT};font-size:20px;line-height:34px;font-weight:bold;letter-spacing:-0.02em;color:${NIGHT.ink};">Ahmad’s Trackr</div>`;
  return `<img src="${esc(brandImage.replace(/brand\.png$/, "brand-dark.png"))}" width="173" height="34" alt="${esc(BRAND)}" style="display:block;border:0;width:173px;height:34px;font-family:${FONT};font-size:18px;font-weight:bold;color:${NIGHT.ink};">`;
}

/**
 * A row of towers out of table cells, no picture needed: `towers` are
 * { height (px), lit (px of it, from the ground), colour?, top?, foot? (HTML above and below) }.
 */
export function towers(list, { gap = 3 } = {}) {
  const block = (height, colour) => (height > 0 ? `<div class="t-tower" style="height:${height}px;font-size:0;line-height:0;background-color:${colour};">&nbsp;</div>` : "");
  const width = `${(100 / list.length).toFixed(2)}%`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="table-layout:fixed;"><tr>${list
    .map((t) => `<td width="${width}" valign="bottom" align="center" style="padding:0 ${gap}px;font-family:${FONT};">${t.top ?? ""}${block(t.height - t.lit, NIGHT.dim)}${block(t.lit, t.colour ?? NIGHT.lit)}</td>`)
    .join("")}</tr>${list.some((t) => t.foot) ? `<tr>${list.map((t) => `<td align="center" valign="top" style="padding:8px 0 0;font-family:${FONT};">${t.foot ?? ""}</td>`).join("")}</tr>` : ""}</table>`;
}

// The City for an email that loads no pictures (the sign-in link): [height, lit] in floors.
const SKYLINE = [[2, 0], [4, 3], [3, 0], [6, 2], [5, 5], [9, 0], [7, 4], [16, 11], [8, 0], [11, 8], [6, 0], [10, 3], [7, 7], [4, 0], [6, 4], [3, 2], [2, 0]];

/**
 * A whole email. `masthead` is { label, headline, lede?, button?: [url, text],
 * note? (HTML under the button), figures? (HTML in the river, under the City) };
 * `body` is table rows (sectionHead, card...); `footer` is lines of HTML.
 * `brandImage` is the site's /brand.png: the City's picture and the typeface
 * come from beside it (the snowy one in winter, by `now`). Without it the email
 * loads nothing at all.
 */
export function layout({ title, preheader = "", brandImage = null, date = null, masthead, body = "", footer = [], now = new Date() }) {
  const m = masthead;
  const origin = brandImage?.replace(/\/brand\.png$/, "") ?? null;
  const foot = m.figures ? "" : "border-radius:0 0 14px 14px;";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${esc(title)}</title>
${STYLE}
${WINDOWS}
${origin ? typeface(origin) : ""}
</head>
<body class="t-bg" style="margin:0;padding:0;background:${C.bg};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="t-bg" style="background:${C.bg};">
<tr><td class="t-outer" align="center" style="padding:20px 12px 44px;">
<!--[if mso]><table role="presentation" width="640" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:640px;font-family:${FONT};">
<tr><td class="t-band" bgcolor="${NIGHT.bg}" style="background:${NIGHT.bg};border-radius:14px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td class="t-pad" style="padding:22px 28px 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td valign="middle">${wordmark(brandImage)}</td>
${date ? `<td align="right" valign="middle" style="font-family:${FONT};font-size:14px;line-height:20px;color:${NIGHT.muted};">${esc(date)}</td>` : ""}
</tr></table></td></tr>
<tr><td class="t-pad masthead" style="padding:44px 28px 0;">
${m.label ? `<div style="font-size:15px;line-height:20px;font-weight:700;color:${NIGHT.lit};">${esc(m.label)}</div>` : ""}
<h1 class="t-h1" style="margin:10px 0 0;font-family:${FONT};font-size:44px;line-height:47px;font-weight:700;letter-spacing:-0.04em;color:${NIGHT.ink};">${esc(m.headline).replace(/ (\S{1,6})$/, "&nbsp;$1")}</h1>
${m.lede ? `<p style="margin:14px 0 0;font-size:17px;line-height:25px;color:${NIGHT.muted};">${m.lede}</p>` : ""}
${m.button ? `<div style="margin-top:24px;">${button(...m.button)}</div>` : ""}
${m.note ? `<p style="margin:14px 0 0;font-size:13px;line-height:19px;color:${NIGHT.muted};">${m.note}</p>` : ""}
</td></tr>
${
  origin
    ? `<tr><td style="font-size:0;line-height:0;"><img src="${esc(origin)}/sky/${isWinter(now) ? "winter/" : ""}email.jpg" width="640" alt="" style="display:block;border:0;width:100%;height:auto;${foot}"></td></tr>`
    : `<!--[if !mso]><!--><tr><td class="t-pad" style="padding:40px 28px 0;">${towers(SKYLINE.map(([height, lit], i) => ({ height: height * 7, lit: lit * 7, colour: i === 9 ? NIGHT.hot : NIGHT.lit })))}</td></tr><!--<![endif]-->
<tr><td class="t-pad" style="padding:0 28px 22px;"><div style="border-top:1px solid ${NIGHT.line};font-size:0;line-height:0;">&nbsp;</div></td></tr>`
}
${m.figures ? `<tr><td class="t-pad" style="padding:8px 28px 14px;">${m.figures}</td></tr>` : ""}
</table>
</td></tr>
${body}
${
  footer.length
    ? `<tr><td class="t-pad" style="padding:52px 4px 0;"><div class="t-muted t-hair" style="padding-top:20px;border-top:1px solid ${C.border};font-size:13px;line-height:20px;color:${C.muted};">${footer.map((line, i) => `<p style="margin:${i ? "8px" : "0"} 0 0;">${line}</p>`).join("")}</div></td></tr>`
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
