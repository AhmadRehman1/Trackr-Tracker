// What became of the morning emails after Brevo accepted them. The daily
// run logs "Emailed x" once Brevo takes an email, but Brevo can still fail
// to deliver it: the address bounces, the receiving server defers it, the
// person marks it as spam, or Brevo has blocked the address and drops
// everything sent to it (an earlier hard bounce, a spam report, an
// unsubscribe it handled itself). None of that shows in the run unless we
// ask, and to the person it looks like the emails just stopped. So each run
// asks Brevo (with the same BREVO_API_KEY) and says, in the log and in the
// owner's email: how the last day's emails went, who Brevo won't deliver
// to and why, and whether our domain is authenticated with Brevo (without
// it, Gmail and Outlook are quicker to put the emails in junk).

import { fetchJson } from "./http.js";

const API = "https://api.brevo.com/v3";
const DAY_MS = 24 * 60 * 60_000;
// The run before was about 24 hours ago; a little more, so its emails are in.
const WINDOW_MS = 26 * 60 * 60_000;
const PAGE = 2500;

// How each blocked address got blocked, in words (Brevo's reason codes).
export const BLOCK_REASONS = {
  hardBounce: "the address bounced (it doesn't exist or refuses mail)",
  contactFlaggedAsSpam: "they marked an email as spam",
  unsubscribedViaEmail: "they unsubscribed through Brevo from an email",
  unsubscribedViaMA: "unsubscribed in Brevo",
  unsubscribedViaApi: "unsubscribed through Brevo's API",
  adminBlocked: "blocked by hand in Brevo",
};

// The worst thing that happened to an address's emails, first match wins.
// A delivery outranks an earlier deferral or soft bounce: it got there in the end.
const OUTCOMES = [
  ["spam", /^spam/i, "marked as spam"],
  ["unsubscribed", /^unsubscri/i, "unsubscribed"],
  ["blocked", /^blocked/i, "blocked by Brevo"],
  ["bounced", /^(hard)?bounce|^hardbounce/i, "bounced"],
  ["invalid", /^invalid|^error/i, "refused as invalid"],
  ["delivered", /^delivered/i, "delivered"],
  ["softBounced", /^softbounce/i, "soft-bounced"],
  ["deferred", /^deferred/i, "deferred"],
];

/** A time as YYYY-MM-DD, for Brevo's startDate and endDate. */
const ymd = (t) => new Date(t).toISOString().slice(0, 10);

/**
 * Brevo's transactional events since `since` (all pages, newest last),
 * and its blocked addresses: { events, blocked, domain }. `get(path)` is
 * fetchJson against Brevo with the key, or a stand-in in the tests.
 */
export async function readBrevo({ apiKey, base = API, domain, now = new Date(), get } = {}) {
  get ??= (path) => fetchJson(`${base}${path}`, { headers: { "api-key": apiKey } });
  const since = now.getTime() - WINDOW_MS;
  const events = [];
  for (let offset = 0; offset < PAGE * 10; offset += PAGE) {
    const page = await get(`/smtp/statistics/events?startDate=${ymd(since)}&endDate=${ymd(now)}&limit=${PAGE}&offset=${offset}&sort=asc`);
    const got = Array.isArray(page?.events) ? page.events : [];
    events.push(...got.filter((e) => Date.parse(e.date) >= since));
    if (got.length < PAGE) break;
  }
  const blockedPage = await get(`/smtp/blockedContacts?limit=100&offset=0&sort=desc`);
  const blocked = Array.isArray(blockedPage?.contacts) ? blockedPage.contacts : [];
  // Whether Brevo may sign as our domain (DKIM): a domain Brevo hasn't authenticated looks spoofed to Gmail and Outlook.
  let domainState = null;
  if (domain) {
    const list = await get(`/senders/domains`).catch(() => null);
    const found = (list?.domains ?? []).find((d) => String(d.domain_name ?? d.domain ?? "").toLowerCase() === domain.toLowerCase());
    domainState = list ? (found ? { authenticated: !!found.authenticated, verified: !!found.verified } : { missing: true }) : null;
  }
  return { events, blocked, domain: domainState };
}

/**
 * The report: { lines } for the run log (addresses masked with `mask`) and
 * { warning } for the owner's email, or null when every email arrived and
 * nothing is blocked.
 */
export function describeBrevo({ events, blocked, domain }, mask, { domainName = "the domain", now = new Date() } = {}) {
  const byAddress = new Map();
  for (const e of events) {
    const to = String(e.email ?? "").toLowerCase();
    if (!to) continue;
    if (!byAddress.has(to)) byAddress.set(to, new Set());
    byAddress.get(to).add(String(e.event ?? ""));
  }
  const outcomeOf = (kinds) => {
    for (const [id, re, words] of OUTCOMES) if ([...kinds].some((k) => re.test(k))) return { id, words };
    return { id: "sent", words: "sent, nothing heard back yet" };
  };
  const counts = new Map();
  const trouble = [];
  for (const [to, kinds] of byAddress) {
    const { id, words } = outcomeOf(kinds);
    counts.set(id, (counts.get(id) ?? 0) + 1);
    if (!["delivered", "sent"].includes(id)) trouble.push(`${mask(to)} ${words}`);
  }
  const n = (id) => counts.get(id) ?? 0;
  const recentBlocks = blocked.filter((b) => !b.blockedAt || Date.parse(b.blockedAt) >= now.getTime() - 30 * DAY_MS);
  const lines = [
    `Brevo, last day: ${byAddress.size} addresses emailed, ${n("delivered")} delivered, ${n("deferred")} deferred, ${n("softBounced")} soft-bounced, ${n("bounced")} bounced, ${n("blocked")} blocked by Brevo, ${n("spam")} marked as spam, ${n("unsubscribed")} unsubscribed${n("invalid") ? `, ${n("invalid")} refused` : ""}${n("sent") ? `, ${n("sent")} not heard back from yet` : ""}.`,
    ...trouble.map((t) => `  ${t}`),
    blocked.length
      ? `Brevo won't deliver to ${blocked.length} address${blocked.length === 1 ? "" : "es"} (it accepts the emails and drops them): ${blocked
          .map((b) => `${mask(b.email)} (${BLOCK_REASONS[b.reason?.code] ?? b.reason?.message ?? b.reason?.code ?? "no reason given"}${b.blockedAt ? `, since ${String(b.blockedAt).slice(0, 10)}` : ""})`)
          .join(", ")}`
      : "Brevo isn't blocking any address.",
    domain?.missing
      ? `Brevo: ${domainName} isn't one of its sender domains.`
      : domain
        ? `Brevo: ${domainName} is ${domain.authenticated ? "authenticated" : "NOT authenticated"}${domain.verified ? ", verified" : ", not verified"}.`
        : null,
  ].filter(Boolean);
  const problems = [];
  const lost = n("bounced") + n("blocked") + n("spam") + n("invalid") + n("softBounced");
  if (lost) problems.push(`${lost} of the last day's emails didn't arrive (${trouble.slice(0, 8).join(", ")}${trouble.length > 8 ? ", ..." : ""})`);
  if (recentBlocks.length) {
    problems.push(
      `Brevo has stopped delivering to ${recentBlocks.length} address${recentBlocks.length === 1 ? "" : "es"} in the last 30 days, though the daily run still "emails" them: ${recentBlocks
        .slice(0, 8)
        .map((b) => `${mask(b.email)} (${BLOCK_REASONS[b.reason?.code] ?? b.reason?.code ?? "no reason given"})`)
        .join(", ")}. Brevo's dashboard (Transactional, Blocked contacts) can unblock one that shouldn't be`,
    );
  }
  if (domain && (domain.missing || !domain.authenticated)) {
    problems.push(`Brevo isn't authenticated for ${domainName}, so its emails can't be signed as ours and are more likely to go to junk. In Brevo: Senders, Domains, authenticate ${domainName} and add the DNS records it shows`);
  }
  return { lines, warning: problems.length ? `Morning emails: ${problems.join(". ")}. Details are in the run log.` : null };
}
