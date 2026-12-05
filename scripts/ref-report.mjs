// Sign-ups per campaign code (trackr_ref_codes.json), from the live site's
// GET /api/admin/ref-codes: most first, the "test" code left out, and the
// boosted posts split into the boost's dates and organic. Codes the file
// doesn't know are listed after, as they came.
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

/** The report as a plain-text table: code, sign-ups (opened their link), channel and label. */
function formatReport(r) {
  const lines = [`${r.campaign}: ${r.total} sign-ups with a code (${r.fromCampaign} from campaign links, test left out)`, ""];
  const row = (code, n, confirmed, channel, label) => `${code.padEnd(16)}${String(n).padStart(8)}${String(confirmed).padStart(8)}   ${channel.padEnd(20)}${label}`;
  lines.push(row("Code", "Sign-ups", "Opened", "Channel", "Label"));
  for (const c of r.codes) {
    lines.push(row(c.code, c.signups, c.confirmed, c.channel, c.label));
    for (const s of c.split ?? []) {
      const when = s.start ? ` (${s.start} to ${s.end})` : "";
      lines.push(row(`  ${s.name}`, s.signups, s.confirmed, "", when.trim()));
    }
  }
  if (r.unknown.length) {
    lines.push("", "Codes not in trackr_ref_codes.json:");
    for (const u of r.unknown) lines.push(row(u.code, u.signups, u.confirmed, u.channel, u.label));
  }
  return lines.join("\n");
}
