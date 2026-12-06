// Campaign links: each ?ref= code in trackr_ref_codes.json (at the
// repository's root) names the LinkedIn post or placement a visitor came
// from. A visit (POST /api/ref-visit, once per device and code, from
// site/public/carry.js) and a new sign-up (worker.js, emailLink) store the
// code with its label and channel. The owner's Stats tab (GET
// /api/stats/refs) and scripts/ref-report.mjs (GET /api/admin/ref-codes)
// show refReport: visits, sign-ups, sign-up rate and paid or organic per
// code, and the same week by week.
import CODES from "../../trackr_ref_codes.json" with { type: "json" };
import { londonDay } from "../app/src/lib/live.js";

export { CODES };

const UNKNOWN = "unknown";
// The weekly breakdown starts on this Monday (London).
export const WEEKS_FROM = "2026-12-07";
// What a code may be, once trimmed and lowercased (the rule /carry.js saves by).
export const CODE = /^[a-z0-9_-]{1,32}$/;
// Not a campaign code: a share link's ?l= is sent as ref "share".
const NOT_CAMPAIGN = new Set(["share"]);
const DAY_MS = 864e5;

/** A code as it's stored: trimmed and lowercased (up to 40 characters), or "" for none. */
export function normCode(raw) {
  return typeof raw === "string" ? raw.trim().toLowerCase().slice(0, 40) : "";
}

/**
 * What to store for a ?ref= code: { code, label, channel } from the file,
 * or for a code it doesn't know the code itself with label "Unknown
 * (<code>)" and channel "unknown". Null when there's no code (or it's a
 * share link's "share").
 */
export function refFor(raw, codes = CODES) {
  const code = normCode(raw);
  if (!code || NOT_CAMPAIGN.has(code)) return null;
  const known = Object.hasOwn(codes.refs, code) ? codes.refs[code] : null;
  return known ? { code, label: known.label, channel: known.channel } : { code, label: unknownLabel(code), channel: UNKNOWN };
}

const unknownLabel = (code) => `Unknown (${code})`;

/** The boost a sign-up from `code` at `at` came in during (its London day within the boost's dates, inclusive), or null. */
export function boostAt(code, at, codes = CODES) {
  const boost = Object.hasOwn(codes.refs, code) ? codes.refs[code].boost : null;
  if (!boost?.start || !boost?.end) return null;
  const day = londonDay(new Date(at));
  return day >= boost.start && day <= boost.end ? boost : null;
}

/** The Monday (YYYY-MM-DD) of the week a London day is in. */
function mondayOf(day) {
  const d = new Date(`${day}T00:00:00Z`);
  return new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY_MS).toISOString().slice(0, 10);
}

const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

/**
 * The campaign report, from sign-ups ({ ref_code, created_at, confirmed_at })
 * and visits ({ code, created_at }):
 *  - codes: every code in the file (with none yet as 0), most sign-ups
 *    first, then most visits, then the file's order;
 *  - weeks: Monday to Sunday (London) from WEEKS_FROM to this week, each
 *    with its totals and the codes that had any;
 *  - invites: friends' invite codes (`invites`: code to the friend's name),
 *    which belong in the Stats tab's referral links, not the file;
 *  - unknown: any other code, labelled "Unknown (<code>)", to add to the file.
 * The "test" code (status "test") is left out of everything. Each row has
 * visits, sign-ups, confirmed (opened their link), rate (sign-ups per
 * visit, or null with no visits) and paid and organic: paid is a sign-up
 * from a boosted post's code on a day (London) within the boost's dates.
 */
export function refReport({ signups = [], visits = [], invites = new Map(), codes = CODES, now = new Date() } = {}) {
  const isTest = (code) => Object.hasOwn(codes.refs, code) && codes.refs[code].status === "test";
  const S = signups.map((r) => ({ code: r.ref_code, at: r.created_at, confirmed: !!r.confirmed_at })).filter((r) => r.code && !isTest(r.code));
  const V = visits.map((r) => ({ code: r.code, at: r.created_at })).filter((r) => r.code && !isTest(r.code));
  const tally = (s, v) => {
    const paid = s.filter((r) => boostAt(r.code, r.at, codes)).length;
    return { visits: v.length, signups: s.length, confirmed: s.filter((r) => r.confirmed).length, rate: v.length ? s.length / v.length : null, paid, organic: s.length - paid };
  };
  const sByCode = Map.groupBy(S, (r) => r.code);
  const vByCode = Map.groupBy(V, (r) => r.code);
  const known = (code) => Object.hasOwn(codes.refs, code);
  const nameOf = (code) => (known(code) ? codes.refs[code].label : invites.has(code) ? inviteLabel(invites.get(code)) : unknownLabel(code));

  const fileRows = Object.entries(codes.refs)
    .filter(([code]) => !isTest(code))
    .map(([code, ref], order) => ({
      code,
      label: ref.label,
      channel: ref.channel,
      placement: ref.placement ?? null,
      boost: ref.boost ? { name: ref.boost.name, start: ref.boost.start, end: ref.boost.end } : null,
      ...tally(sByCode.get(code) ?? [], vByCode.get(code) ?? []),
      order,
    }))
    .sort((a, b) => b.signups - a.signups || b.visits - a.visits || a.order - b.order)
    .map(({ order, ...row }) => row);

  const others = [...new Set([...sByCode.keys(), ...vByCode.keys()])].filter((code) => !known(code));
  const otherRow = (code, channel) => ({ code, label: nameOf(code), channel, ...tally(sByCode.get(code) ?? [], vByCode.get(code) ?? []) });
  const busiest = (a, b) => b.signups - a.signups || b.visits - a.visits || a.code.localeCompare(b.code);
  const inviteRows = others.filter((c) => invites.has(c)).map((c) => otherRow(c, "friend_invite")).sort(busiest);
  const unknown = others.filter((c) => !invites.has(c)).map((c) => otherRow(c, UNKNOWN)).sort(busiest);

  // Week by week, from WEEKS_FROM to the week we're in.
  const thisWeek = mondayOf(londonDay(now));
  const weeks = [];
  for (let start = WEEKS_FROM; start <= thisWeek; start = addDays(start, 7)) {
    const end = addDays(start, 6);
    const inWeek = (r) => {
      const day = londonDay(new Date(r.at));
      return day >= start && day <= end;
    };
    const s = S.filter(inWeek);
    const v = V.filter(inWeek);
    const ws = Map.groupBy(s, (r) => r.code);
    const wv = Map.groupBy(v, (r) => r.code);
    const rows = [...new Set([...ws.keys(), ...wv.keys()])]
      .map((code) => ({ code, label: nameOf(code), ...tally(ws.get(code) ?? [], wv.get(code) ?? []) }))
      .sort(busiest);
    weeks.push({ start, end, ...tally(s, v), codes: rows });
  }

  return {
    campaign: codes.campaign,
    weeksFrom: WEEKS_FROM,
    total: tally(S, V),
    codes: fileRows,
    weeks,
    invites: inviteRows,
    unknown,
  };
}

const inviteLabel = (name) => `Friend’s invite link (${name})`;
