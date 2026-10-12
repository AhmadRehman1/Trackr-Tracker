import { daysUntil, formatDate } from "./dates.js";
import { describeApplication } from "./application.js";

// Renders the digest email. Layout is tables with inline styles, which is
// what iCloud Mail, Gmail and phone mail apps reliably render.

const SOON_DAYS = 7;
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

const KIND_COLOURS = {
  "Spring week": ["#eef2ff", "#3730a3"],
  "Insight day": ["#ecfeff", "#155e75"],
  "Insight programme": ["#ecfeff", "#155e75"],
  "Work experience": ["#fdf4ff", "#86198f"],
  Event: ["#ecfdf5", "#065f46"],
};
const DEFAULT_KIND_COLOURS = ["#f3f4f6", "#374151"];

/**
 * `sections` is [{ name, firstScan, entries }] of new listings, each entry
 * { company, title, url, kind, deadline, eventDate, details, notOnTrackr,
 * application }. `outstanding` is earlier listings that are still open and
 * not ticked off in the tracker issue (`trackerUrl`).
 * Returns { subject, text, html }.
 */
export function renderEmail({
  sections,
  outstanding = [],
  trackerUrl = null,
  warnings = [],
  reportUrl = null,
  now = new Date(),
}) {
  const groups = groupEntries(sections);
  const fresh = groups.flatMap((g) => g.entries);
  const todo = [...outstanding].sort(byDate);
  const flagged = fresh.filter((e) => e.notOnTrackr).length;
  const soon = [...fresh, ...todo].filter((e) => isClosingSoon(e, now)).length;

  const headline =
    fresh.length > 0
      ? `${fresh.length} new first-year opportunit${fresh.length === 1 ? "y" : "ies"}`
      : `${todo.length} opportunit${todo.length === 1 ? "y" : "ies"} still to do`;
  const highlights = [
    fresh.length > 0 && todo.length > 0 && `${todo.length} still to do`,
    flagged > 0 && `${flagged} not on The Trackr`,
    soon > 0 && `${soon} closing within ${SOON_DAYS} days`,
  ].filter(Boolean);

  const view = { groups, todo, trackerUrl, headline, highlights, warnings, reportUrl, now };
  return {
    subject: [headline, ...highlights].join(" · "),
    text: renderText(view),
    html: renderHtml(view),
  };
}

/**
 * Human label for an entry's date: the application deadline if known
 * ("Closes in 3 days", "Closes 1 Nov"), else the event date ("Tomorrow",
 * "On 13 Oct").
 */
export function describeWhen(entry, now = new Date()) {
  if (entry.deadline) {
    const days = daysUntil(entry.deadline, now);
    if (days <= 0) return { label: "Closes today", urgent: true };
    if (days === 1) return { label: "Closes tomorrow", urgent: true };
    if (days <= SOON_DAYS) return { label: `Closes in ${days} days`, urgent: true };
    return { label: `Closes ${formatDate(entry.deadline, now)}`, urgent: false };
  }
  if (entry.eventDate) {
    const days = daysUntil(entry.eventDate, now);
    if (days <= 0) return { label: "Today", soon: true };
    if (days === 1) return { label: "Tomorrow", soon: true };
    if (days <= SOON_DAYS) return { label: `In ${days} days`, soon: true };
    return { label: `On ${formatDate(entry.eventDate, now)}` };
  }
  return null;
}

/** Soonest date first, undated last, then by firm. */
export function byDate(a, b) {
  const da = a.deadline ?? a.eventDate ?? "9999";
  const db = b.deadline ?? b.eventDate ?? "9999";
  return da.localeCompare(db) || a.company.localeCompare(b.company);
}

function isClosingSoon(entry, now) {
  return Boolean(entry.deadline) && daysUntil(entry.deadline, now) <= SOON_DAYS;
}

// Firms not on The Trackr are pulled out of their sources into one group at
// the top, since finding those is the point of the extra sources.
function groupEntries(sections) {
  const flagged = sections.flatMap((s) =>
    s.entries.filter((e) => e.notOnTrackr).map((e) => ({ ...e, sourceName: s.name })),
  );
  const groups = [];
  if (flagged.length > 0) {
    groups.push({
      title: "★ Firms not on The Trackr",
      note: "Likely smaller firms worth a look",
      highlight: true,
      entries: flagged.sort(byDate),
    });
  }
  for (const s of sections) {
    const entries = s.entries.filter((e) => !e.notOnTrackr).sort(byDate);
    if (entries.length === 0) continue;
    groups.push({
      title: s.name,
      note: s.firstScan ? "First check of this site, so this is everything it currently lists" : null,
      entries,
    });
  }
  return groups;
}

function metaParts(entry) {
  return [entry.details, entry.sourceName && `via ${entry.sourceName}`].filter(Boolean);
}

// ---------------------------------------------------------------- text

const NOT_LISTED = "Requirements not listed, so check the listing";

function renderText({ groups, todo, trackerUrl, headline, highlights, warnings, reportUrl, now }) {
  const out = [headline];
  if (highlights.length > 0) out.push(highlights.join(" · "));

  for (const g of groups) {
    out.push("", "", `${g.title.toUpperCase()} (${g.entries.length})`);
    if (g.note) out.push(g.note);
    for (const e of g.entries) {
      const when = describeWhen(e, now);
      const app = describeApplication(e.application);
      out.push(
        "",
        `${e.company} — ${e.title}`,
        `  ${[e.kind, when?.label, ...metaParts(e)].filter(Boolean).join(" · ")}`,
        ...applicationLines(app).map((line) => `  ${line}`),
        `  ${e.url}`,
      );
    }
  }

  if (todo.length > 0) {
    out.push("", "", `STILL TO DO (${todo.length})`, "Open listings you haven't ticked off yet, soonest deadline first.");
    if (trackerUrl) out.push(`Tick off what you've done: ${trackerUrl}`);
    for (const e of todo) {
      const when = describeWhen(e, now);
      const applyWith = describeApplication(e.application)?.applyWith;
      out.push(
        "",
        `${e.company} — ${e.title}`,
        `  ${[e.kind, when?.label, applyWith && `Apply with: ${applyWith}`].filter(Boolean).join(" · ")}`,
        `  ${e.url}`,
      );
    }
  }

  out.push("", "");
  if (trackerUrl) out.push(`Tick off what you've done: ${trackerUrl}`);
  if (reportUrl) out.push(`Every open opportunity: ${reportUrl}`);
  if (warnings.length > 0) out.push("", "Couldn't check this time:", ...warnings.map((w) => `- ${w}`));
  return out.join("\n") + "\n";
}

function applicationLines(app) {
  if (!app) return [NOT_LISTED];
  const source = app.inferred ? " (from the listing text, so double-check)" : "";
  return [
    app.applyWith && `Apply with: ${app.applyWith}${source}`,
    app.then && `Then: ${app.then}${app.applyWith ? "" : source}`,
    !app.applyWith && !app.then && app.flags.length > 0 && app.inferred && `From the listing text:`,
    app.flags.length > 0 && app.flags.map((f) => f.text).join(" · "),
    app.note && `Note: ${app.note}`,
  ].filter(Boolean);
}

// ---------------------------------------------------------------- html

function renderHtml({ groups, todo, trackerUrl, headline, highlights, warnings, reportUrl, now }) {
  const firms = [...new Set([...groups.flatMap((g) => g.entries), ...todo].map((e) => e.company))];
  const preheader = [...highlights, firms.slice(0, 6).join(", ")].filter(Boolean).join(" · ");

  const pills = highlights
    .map((h) => {
      const [bg, fg] = h.includes("Trackr")
        ? ["#fef3c7", "#92400e"]
        : h.includes("still to do")
          ? ["#e0e7ff", "#3730a3"]
          : ["#fee2e2", "#991b1b"];
      return `<span style="display:inline-block;margin:8px 6px 0 0;padding:4px 10px;border-radius:999px;background:${bg};color:${fg};font-size:13px;font-weight:600;">${esc(h)}</span>`;
    })
    .join("");

  const body = groups.map((g) => renderGroup(g, now)).join("") + renderTodo(todo, trackerUrl, now);

  const footer = [
    trackerUrl &&
      `<p style="margin:0 0 8px;"><a href="${esc(trackerUrl)}" style="color:#1d4ed8;font-weight:600;text-decoration:none;">Tick off what you've done &rarr;</a></p>`,
    reportUrl &&
      `<p style="margin:0 0 12px;"><a href="${esc(reportUrl)}" style="color:#1d4ed8;font-weight:600;text-decoration:none;">See every open opportunity &rarr;</a></p>`,
    warnings.length > 0 &&
      `<p style="margin:0 0 4px;color:#9a3412;">Couldn't check this time:</p><ul style="margin:0 0 12px;padding-left:18px;color:#9a3412;">${warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>`,
    `<p style="margin:0;">Sources: The Trackr, firms' own careers pages, Higherin, TargetJobs and eFinancialCareers.</p>`,
  ]
    .filter(Boolean)
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${esc(headline)}</title>
</head>
<body style="margin:0;padding:0;background:#f3f4f6;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f3f4f6;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:640px;font-family:${FONT};">
<tr><td style="padding:0 4px 8px;">
<div style="font-size:12px;letter-spacing:0.06em;text-transform:uppercase;color:#6b7280;">Spring week watcher &middot; ${esc(formatDate(now.toISOString().slice(0, 10)))}</div>
<div style="margin-top:4px;font-size:24px;line-height:1.25;font-weight:700;color:#111827;">${esc(headline)}</div>
${pills ? `<div>${pills}</div>` : ""}
</td></tr>
${body}
<tr><td style="padding:20px 4px 0;font-size:12px;line-height:1.5;color:#6b7280;">${footer}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`;
}

function renderGroup(group, now) {
  const [bg, border] = group.highlight ? ["#fffbeb", "#fcd34d"] : ["#ffffff", "#e5e7eb"];
  const rows = group.entries.map((e, i) => renderEntry(e, i, now, group.highlight)).join("");
  return `<tr><td style="padding:20px 4px 8px;">
<div style="font-size:16px;font-weight:700;color:#111827;">${esc(group.title)} <span style="font-weight:400;color:#6b7280;">&middot; ${group.entries.length}</span></div>
${group.note ? `<div style="margin-top:2px;font-size:13px;color:#6b7280;">${esc(group.note)}</div>` : ""}
</td></tr>
<tr><td>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${bg};border:1px solid ${border};border-radius:12px;border-collapse:separate;">
${rows}
</table>
</td></tr>
`;
}

function renderEntry(entry, index, now, highlight) {
  const [kindBg, kindFg] = KIND_COLOURS[entry.kind] ?? DEFAULT_KIND_COLOURS;
  const when = describeWhen(entry, now);
  const meta = metaParts(entry)
    .map((m) => `<span style="color:#6b7280;">${esc(m)}</span>`)
    .join(` <span style="color:#d1d5db;">&middot;</span> `);

  return `<tr><td style="padding:14px 16px;${index > 0 ? "border-top:1px solid #f0f1f3;" : ""}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td valign="top" style="font-family:${FONT};">
<div style="font-size:15px;font-weight:700;color:#111827;">${esc(entry.company)}</div>
<div style="margin-top:2px;font-size:14px;line-height:1.4;"><a href="${esc(entry.url)}" style="color:#1d4ed8;text-decoration:none;">${esc(entry.title)}</a></div>
<div style="margin-top:6px;font-size:12px;line-height:1.6;">${entry.kind ? `<span style="display:inline-block;padding:1px 8px;border-radius:999px;background:${kindBg};color:${kindFg};font-weight:600;">${esc(entry.kind)}</span>${meta ? " " : ""}` : ""}${meta}</div>
</td>
${when ? `<td valign="top" align="right" style="padding-left:12px;white-space:nowrap;font-family:${FONT};"><span style="display:inline-block;padding:3px 8px;border-radius:6px;font-size:12px;${whenStyle(when)}">${esc(when.label)}</span></td>` : ""}
</tr>
${renderApplication(entry.application, highlight, when ? 2 : 1)}
</table>
</td></tr>
`;
}

// "Still to do": compact rows, since these were shown in full when new.
function renderTodo(todo, trackerUrl, now) {
  if (todo.length === 0) return "";
  const rows = todo
    .map((e, i) => {
      const when = describeWhen(e, now);
      const applyWith = describeApplication(e.application)?.applyWith;
      const meta = [e.kind, applyWith && `Apply with ${applyWith}`].filter(Boolean).join(" · ");
      return `<tr><td style="padding:10px 16px;${i > 0 ? "border-top:1px solid #f0f1f3;" : ""}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td valign="top" style="font-family:${FONT};font-size:14px;line-height:1.4;">
<strong style="color:#111827;">${esc(e.company)}</strong> <span style="color:#9ca3af;">&mdash;</span> <a href="${esc(e.url)}" style="color:#1d4ed8;text-decoration:none;">${esc(e.title)}</a>
${meta ? `<div style="margin-top:2px;font-size:12px;color:#6b7280;">${esc(meta)}</div>` : ""}
</td>
${when ? `<td valign="top" align="right" style="padding-left:12px;white-space:nowrap;font-family:${FONT};"><span style="display:inline-block;padding:2px 8px;border-radius:6px;font-size:12px;${whenStyle(when)}">${esc(when.label)}</span></td>` : ""}
</tr></table>
</td></tr>`;
    })
    .join("\n");
  const tickLink = trackerUrl
    ? ` <a href="${esc(trackerUrl)}" style="color:#1d4ed8;font-weight:600;text-decoration:none;">Tick off what you've done &rarr;</a>`
    : "";
  return `<tr><td style="padding:24px 4px 8px;">
<div style="font-size:16px;font-weight:700;color:#111827;">Still to do <span style="font-weight:400;color:#6b7280;">&middot; ${todo.length}</span></div>
<div style="margin-top:2px;font-size:13px;line-height:1.5;color:#6b7280;">Open listings you haven't ticked off yet, soonest deadline first.${tickLink}</div>
</td></tr>
<tr><td>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;border-collapse:separate;">
${rows}
</table>
</td></tr>
`;
}

function whenStyle(when) {
  if (when.urgent) return "background:#fee2e2;color:#991b1b;font-weight:600;";
  if (when.soon) return "background:#fef3c7;color:#92400e;font-weight:600;";
  return "color:#4b5563;";
}

// "How to apply" panel: what to submit, the stages after, and flags such as
// rolling deadlines and fast-track rates.
function renderApplication(application, highlight, colspan) {
  const app = describeApplication(application);
  if (!app) {
    return `<tr><td colspan="${colspan}" style="padding-top:8px;font-family:${FONT};font-size:12px;color:#9ca3af;">${NOT_LISTED}</td></tr>`;
  }
  const label = (text) => `<span style="color:#6b7280;">${text}</span>`;
  const pill = ([bg, fg], text) =>
    `<span style="display:inline-block;margin:2px 4px 0 0;padding:1px 8px;border-radius:999px;background:${bg};color:${fg};font-weight:600;">${esc(text)}</span>`;
  const FLAG_COLOURS = { rolling: ["#fef3c7", "#92400e"], good: ["#dcfce7", "#166534"], neutral: ["#eceef1", "#374151"] };

  const lines = [
    app.applyWith && `<div>${label("Apply with")} <strong style="color:#111827;">${esc(app.applyWith)}</strong></div>`,
    app.then && `<div>${label("Then")} ${esc(app.then)}</div>`,
    app.flags.length > 0 && `<div>${app.flags.map((f) => pill(FLAG_COLOURS[f.tone], f.text)).join("")}</div>`,
    app.note && `<div style="margin-top:2px;font-style:italic;color:#4b5563;">${esc(app.note)}</div>`,
    app.inferred && `<div style="margin-top:2px;color:#9ca3af;">From the listing text, so double-check</div>`,
  ].filter(Boolean);

  return `<tr><td colspan="${colspan}" style="padding-top:10px;font-family:${FONT};">
<div style="padding:8px 10px;border-radius:8px;background:${highlight ? "#fef6d8" : "#f9fafb"};font-size:12px;line-height:1.7;color:#374151;">${lines.join("")}</div>
</td></tr>`;
}

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
