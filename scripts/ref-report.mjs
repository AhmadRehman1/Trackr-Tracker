// The campaign report (trackr_ref_codes.json), from the live site's GET
// /api/admin/ref-codes, as the owner's Stats tab shows it: visits, sign-ups,
// sign-up rate and paid or organic per code (the "test" code left out), week
// by week from Monday 7 Dec 2026, then friends' invite codes and codes the
// file doesn't know.
//
//   node scripts/ref-report.mjs          a table
//   node scripts/ref-report.mjs --json   the report as JSON
//
// Needs the site's secrets, as the daily run does (CLOUDFLARE_API_TOKEN and
// CLOUDFLARE_ACCOUNT_ID, or TRACKER_URL and TRACKER_ADMIN_TOKEN).
import { siteConfig } from "../src/site.js";
import { fetchJson } from "../src/http.js";

const site = await siteConfig();
if (!site) {
  console.error("The website isn't set up: set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID (or TRACKER_URL and TRACKER_ADMIN_TOKEN).");
  process.exit(1);
}
const report = await fetchJson(`${site.url}/api/admin/ref-codes`, { headers: { Authorization: `Bearer ${site.adminToken}` } });
if (process.argv.includes("--json")) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(formatReport(report));
}

/** The report as plain-text tables: your LinkedIn links, friends' links, everyone else, unknown codes, then week by week. */
function formatReport(r) {
  const pct = (rate) => (rate === null ? "-" : `${Math.round(rate * 100)}%`);
  const line = (cells) => `${String(cells[0]).padEnd(16)}${cells.slice(1, 6).map((c) => String(c).padStart(9)).join("")}   ${String(cells[6]).padEnd(22)}${cells[7]}`;
  const row = (c, channel = c.channel) => line([c.code ?? "", c.visits, c.signups, pct(c.rate), c.paid, c.organic, channel ?? "", c.label + (c.boost ? ` [${c.boost.name}: ${c.boost.start} to ${c.boost.end}]` : "")]);
  const used = r.codes.filter((c) => c.signups || c.visits);
  const quiet = r.codes.filter((c) => !c.signups && !c.visits);
  const fromLinks = used.reduce((n, c) => n + c.signups, 0);
  const paid = used.reduce((n, c) => n + c.paid, 0);
  const lines = [`${r.campaign}: ${r.everyone} signed up from the site, ${fromLinks} through your LinkedIn links (${paid} paid) (test code left out)`, ""];
  lines.push(line(["Code", "Visits", "Sign-ups", "Rate", "Paid", "Organic", "Channel", "Source"]));
  lines.push("", "Your LinkedIn links:");
  for (const c of used) lines.push(row(c));
  if (quiet.length) lines.push(`  and ${quiet.length} more with nothing yet: ${quiet.map((c) => c.code).join(", ")}`);
  if (r.invites.length) {
    lines.push("", "Friends' links:");
    for (const c of r.invites) lines.push(row(c, ""));
  }
  if (r.other.length) {
    lines.push("", "Everyone else (no code):");
    for (const o of r.other) lines.push(line(["", o.visits || "-", o.signups, "-", "-", "-", "", o.label]));
  }
  lines.push("", `Codes not in trackr_ref_codes.json (${r.unknown.length}):`);
  for (const c of r.unknown) lines.push(row(c));
  lines.push("", `Week by week (Monday to Sunday, UK time, from ${r.weeksFrom}):`);
  if (!r.weeks.length) lines.push(`  (starts on Monday ${r.weeksFrom})`);
  for (const w of r.weeks) {
    const sources = [...w.codes, ...w.other].filter((x) => x.signups).sort((a, b) => b.signups - a.signups);
    lines.push(`${w.start} to ${w.end}: ${w.everyone} signed up, ${w.fromLinks} through your LinkedIn links (${w.paid} paid), ${w.visits} visits from links`);
    if (sources.length) lines.push(`  ${sources.map((x) => `${x.label} ${x.signups}`).join(" · ")}`);
  }
  return lines.join("\n");
}
