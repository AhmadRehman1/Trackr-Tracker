// Campaign links: each ?ref= code in trackr_ref_codes.json (at the
// repository's root) names the LinkedIn post or placement a sign-up came
// from. A new sign-up's code is looked up and stored with it (worker.js,
// emailLink), and GET /api/admin/ref-codes counts sign-ups per code
// (scripts/ref-report.mjs prints it).
import CODES from "../../trackr_ref_codes.json" with { type: "json" };
import { londonDay } from "../app/src/lib/live.js";

export { CODES };

const UNKNOWN = "unknown";

/**
 * What to store for the ?ref= a sign-up arrived with: { code, label,
 * channel } from the file, or the raw code with label and channel
 * "unknown". Null when it came without one.
 */
export function refFor(raw, codes = CODES) {
  const code = typeof raw === "string" ? raw.trim().slice(0, 40) : "";
  if (!code) return null;
  const known = Object.hasOwn(codes.refs, code.toLowerCase()) ? codes.refs[code.toLowerCase()] : null;
  return known ? { code: code.toLowerCase(), label: known.label, channel: known.channel } : { code, label: UNKNOWN, channel: UNKNOWN };
}

/**
 * Sign-ups per code, from people rows ({ ref_code, ref_label, created_at,
 * confirmed_at }): every code in the file (none yet counts as 0), most
 * sign-ups first, then codes the file doesn't know. Test codes (status
 * "test") are left out. A boosted post's sign-ups are split by the day they
 * signed up in London: inside the boost's dates (inclusive) or "organic".
 */
export function refReport(rows, codes = CODES) {
  const isTest = (code) => codes.refs[code]?.status === "test";
  const counted = rows.filter((r) => r.ref_code && !isTest(r.ref_code));
  const byCode = Map.groupBy(counted, (r) => r.ref_code);
  const tally = (list) => ({ signups: list.length, confirmed: list.filter((r) => r.confirmed_at).length });
  const known = Object.entries(codes.refs)
    .filter(([code]) => !isTest(code))
    .map(([code, ref], order) => {
      const list = byCode.get(code) ?? [];
      const row = { code, label: ref.label, channel: ref.channel, placement: ref.placement ?? null, ...tally(list), order };
      if (ref.boost) {
        const inBoost = (r) => {
          const day = londonDay(new Date(r.created_at));
          return day >= ref.boost.start && day <= ref.boost.end;
        };
        row.split = [
          { name: ref.boost.name, start: ref.boost.start, end: ref.boost.end, ...tally(list.filter(inBoost)) },
          { name: "organic", ...tally(list.filter((r) => !inBoost(r))) },
        ];
      }
      return row;
    })
    .sort((a, b) => b.signups - a.signups || a.order - b.order)
    .map(({ order, ...row }) => row);
  const unknown = [...byCode]
    .filter(([code]) => !Object.hasOwn(codes.refs, code))
    .map(([code, list]) => ({ code, label: UNKNOWN, channel: UNKNOWN, ...tally(list) }))
    .sort((a, b) => b.signups - a.signups || a.code.localeCompare(b.code));
  return {
    campaign: codes.campaign,
    total: counted.length,
    fromCampaign: known.reduce((n, r) => n + r.signups, 0),
    codes: known,
    unknown,
  };
}
