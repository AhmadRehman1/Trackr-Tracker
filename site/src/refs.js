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
// What a code may be, once trimmed and lowercased (the rule /carry.js saves by):
// dots too, for tags like ChatGPT's utm_source=chatgpt.com.
export const CODE = /^[a-z0-9_-][a-z0-9._-]{0,31}$/;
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

/** Where a code's short link (/r/<code>) goes: { to, card }, a page of ours ("/" unless the file says). */
export function shortLinkTo(code, codes = CODES) {
  const ref = Object.hasOwn(codes.refs, code) ? codes.refs[code] : null;
  return { to: /^\/(?![/\\])/.test(ref?.to ?? "") ? ref.to : "/", card: ref?.card ?? null };
}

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

// Tags other sites add to their own links (ChatGPT adds utm_source=chatgpt.com):
// not campaign codes, so they're counted with the site, not listed as unknown.
const TAGS = {
  "chatgpt.com": "ChatGPT",
  chatgpt: "ChatGPT",
  "openai.com": "ChatGPT",
  perplexity: "Perplexity",
  "perplexity.ai": "Perplexity",
  copilot: "Copilot",
  "copilot.microsoft.com": "Copilot",
  gemini: "Gemini",
  "gemini.google.com": "Gemini",
  "claude.ai": "Claude",
  linkedin: "LinkedIn",
  "linkedin.com": "LinkedIn",
  google: "Google",
};
// Listed last among the other sources, whatever its count.
export const BEFORE = "Before this was recorded";

/** The code a sign-up came with: as stored, else the ?ref= its arrival recorded (sign-ups before codes were stored), or "". */
function codeOfSignup(r) {
  if (r.ref_code) return normCode(r.ref_code);
  try {
    const code = normCode(JSON.parse(r.signup_from ?? "null")?.ref);
    return NOT_CAMPAIGN.has(code) ? "" : code;
  } catch {
    return "";
  }
}

/**
 * Where people come from, in one report, from sign-ups ({ ref_code,
 * signup_from, created_at, confirmed_at }: everyone who signed up on the
 * site) and visits ({ code, created_at }):
 *  - codes: every code in the file (with none yet as 0), most sign-ups
 *    first, then most visits, then the file's order;
 *  - invites: friends' invite codes (`invites`: code to the friend's name);
 *  - other: everyone without a campaign or invite code, by where they came
 *    from (`siteLabel(signup_from)`: Google, Direct, a shared link...), with
 *    tags other sites add to their links (ChatGPT's) counted with the site;
 *  - unknown: any other code, labelled "Unknown (<code>)", to add to the file;
 *  - weeks: Monday to Sunday (London) from WEEKS_FROM to this week: everyone
 *    who signed up, how many through the file's links (and paid), visits, and
 *    each source that had any.
 * The "test" code (status "test") is left out of everything. Each row has
 * visits, sign-ups, confirmed (opened their link), rate (sign-ups per
 * visit, or null with no visits) and paid and organic: paid is a sign-up
 * from a boosted post's code on a day (London) within the boost's dates.
 * total counts coded sign-ups (codes, invites, unknown); everyone counts all.
 */
export function refReport({ signups = [], visits = [], invites = new Map(), siteLabel = () => "Other", codes = CODES, now = new Date() } = {}) {
  const isTest = (code) => Object.hasOwn(codes.refs, code) && codes.refs[code].status === "test";
  const known = (code) => Object.hasOwn(codes.refs, code);
  const tagOf = (code) => (Object.hasOwn(TAGS, code) ? TAGS[code] : null);
  const all = signups
    .map((r) => ({ code: codeOfSignup(r), at: r.created_at, confirmed: !!r.confirmed_at, from: r.signup_from ?? null }))
    .filter((r) => !isTest(r.code));
  // With a code (the file's, a friend's or unknown); and everyone else, by source.
  const S = all.filter((r) => r.code && !tagOf(r.code));
  const O = all.filter((r) => !r.code || tagOf(r.code)).map((r) => ({ ...r, source: r.code ? tagOf(r.code) : siteLabel(r.from) }));
  const allV = visits.map((r) => ({ code: normCode(r.code), at: r.created_at })).filter((r) => r.code && !isTest(r.code));
  // A visit or two on a code nobody has signed up with, that the owner doesn't want listed (`ignore` in the file).
  const signedUp = new Set(all.map((r) => r.code));
  const ignored = (code) => !signedUp.has(code) && (codes.ignore ?? []).includes(code);
  const V = allV.filter((r) => !tagOf(r.code) && !ignored(r.code));
  const OV = allV.filter((r) => tagOf(r.code)).map((r) => ({ ...r, source: tagOf(r.code) }));
  const tally = (s, v) => {
    const paid = s.filter((r) => r.code && boostAt(r.code, r.at, codes)).length;
    return { visits: v.length, signups: s.length, confirmed: s.filter((r) => r.confirmed).length, rate: v.length ? s.length / v.length : null, paid, organic: s.length - paid };
  };
  const sByCode = Map.groupBy(S, (r) => r.code);
  const vByCode = Map.groupBy(V, (r) => r.code);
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
  const busiest = (a, b) => b.signups - a.signups || b.visits - a.visits || (a.code ?? a.label).localeCompare(b.code ?? b.label);
  const inviteRows = others.filter((c) => invites.has(c)).map((c) => otherRow(c, "friend_invite")).sort(busiest);
  const unknown = others.filter((c) => !invites.has(c)).map((c) => otherRow(c, UNKNOWN)).sort(busiest);
  const bySource = (s, v) => {
    const ss = Map.groupBy(s, (r) => r.source);
    const vs = Map.groupBy(v, (r) => r.source);
    return [...new Set([...ss.keys(), ...vs.keys()])]
      .map((label) => ({ label, ...tally(ss.get(label) ?? [], vs.get(label) ?? []) }))
      .sort((a, b) => (a.label === BEFORE) - (b.label === BEFORE) || busiest(a, b));
  };
  const otherRows = bySource(O, OV);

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
    const fromFile = s.filter((r) => known(r.code));
    const o = O.filter(inWeek);
    weeks.push({
      start,
      end,
      ...tally(s, v),
      everyone: s.length + o.length,
      fromLinks: fromFile.length,
      codes: rows,
      other: bySource(o, OV.filter(inWeek)),
    });
  }

  return {
    campaign: codes.campaign,
    weeksFrom: WEEKS_FROM,
    total: tally(S, V),
    everyone: S.length + O.length,
    codes: fileRows,
    weeks,
    invites: inviteRows,
    other: otherRows,
    unknown,
  };
}

const inviteLabel = (name) => `${name}’s link`;
