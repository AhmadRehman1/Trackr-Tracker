import { createHash } from "node:crypto";
import { fetchJson } from "./http.js";
import { describeApplication } from "./application.js";
import { daysUntil } from "./dates.js";

// The watcher's side of the tracker website (site/): uploads the listings,
// keeps the list of people in sync, and reads everyone's progress so each
// person's email skips what they've done.

// Must match `name` in site/wrangler.toml.
const WORKER_NAME = "first-year-tracker";
const CHUNK = 50;
// Each pair is several steps in the database.
const MERGE_CHUNK = 10;

/** True when the site is set up, without making any requests. */
export function siteConfigured(env = process.env) {
  return !!(
    (env.TRACKER_URL?.trim() && env.TRACKER_ADMIN_TOKEN?.trim()) ||
    (env.CLOUDFLARE_API_TOKEN?.trim() && env.CLOUDFLARE_ACCOUNT_ID?.trim())
  );
}

/**
 * { url, adminToken } for the site, or null when it isn't set up.
 * Normally worked out from the Cloudflare secrets: the admin token is
 * derived from the API token (the deploy workflow does the same), and the
 * address from TRACKER_DOMAIN (your own domain) if set, else from the
 * account's workers.dev subdomain. TRACKER_URL and
 * TRACKER_ADMIN_TOKEN override them (e.g. for a local `wrangler dev`).
 */
export async function siteConfig(env = process.env) {
  if (!siteConfigured(env)) return null;
  const apiToken = env.CLOUDFLARE_API_TOKEN?.trim();
  const adminToken = env.TRACKER_ADMIN_TOKEN?.trim() || adminTokenFor(apiToken);
  // Your own domain (TRACKER_DOMAIN, e.g. ahmadstrackr.me), when set up.
  const domain = env.TRACKER_DOMAIN?.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  let url = env.TRACKER_URL?.trim() || (domain ? `https://${domain}` : "");
  if (!url) {
    const api = env.CLOUDFLARE_API_URL || "https://api.cloudflare.com/client/v4";
    const res = await fetchJson(`${api}/accounts/${env.CLOUDFLARE_ACCOUNT_ID.trim()}/workers/subdomain`, {
      headers: { Authorization: `Bearer ${apiToken}` },
    });
    const subdomain = res?.result?.subdomain;
    if (!subdomain) throw new Error("Cloudflare account has no workers.dev subdomain yet (open Workers & Pages once to pick one)");
    url = `https://${WORKER_NAME}.${subdomain}.workers.dev`;
  }
  return { url: url.replace(/\/+$/, ""), adminToken };
}

/** The admin token, from the Cloudflare API token. Same as in deploy-site.yml. */
export function adminTokenFor(apiToken) {
  return createHash("sha256").update(`trackr-admin:${apiToken}`).digest("hex");
}

/** A person's own link. The token is in the #fragment, so it never reaches server logs. */
export function personLink(cfg, person) {
  return `${cfg.url}/#t=${person.token}`;
}

// Asked up to four times, over about 15 seconds: a morning's emails depend on it.
function admin(cfg, method, path, body) {
  return fetchJson(`${cfg.url}${path}`, { method, body, retries: 3, headers: { Authorization: `Bearer ${cfg.adminToken}` } });
}

/**
 * Uploads every current listing; ones not in this upload are marked closed
 * (kept for anyone tracking them). `sourceNames` maps a source id to its
 * name; `sources` lists the ids of the websites that loaded this run, so only
 * their missing listings count as closed. `merges` is [[fromKey, toKey]] for
 * listings now shown under another site's copy. `retire` lists keys found
 * closed this run (a dead link, a posting taken down), retired even when
 * their source wasn't read in full. Throws if the listings can't be uploaded;
 * tidying up after them that fails is only named in `problems`, as every run
 * does it again, and it mustn't stop the morning's emails (as on 29 Dec 2026).
 */
export async function uploadListings(cfg, entries, sourceNames = {}, sources = undefined, merges = [], retire = [], partly = {}) {
  const seenAt = new Date().toISOString();
  // The first run of a new list adds hundreds that have been open for months:
  // `quietly` says so, so the site doesn't call them "New this week".
  for (const quietly of [false, true]) {
    const listings = entries.filter((e) => !!e.quietly === quietly).map((e) => toListing(e, sourceNames));
    for (let i = 0; i < listings.length; i += CHUNK) {
      // `more`: the website saves its copy of the whole list once, when it's all there (retire, below), not after every part.
      await admin(cfg, "POST", "/api/admin/listings", { listings: listings.slice(i, i + CHUNK), seenAt, more: true, ...(quietly && { quietly }) });
    }
  }
  const problems = [];
  const tidy = async (what, step) => {
    try {
      return await step();
    } catch (err) {
      problems.push(`${what} (${err.message})`);
      return null;
    }
  };
  // Before retiring: people tracking a listing that's now shown under another
  // site's copy keep their progress, on that copy. Only what somebody tracks
  // has any to move: a few of the hundreds of copies a run finds.
  if (merges.length) {
    await tidy("Couldn't move people's progress to the copy that's kept, so the next run will", async () => {
      const tracked = await fetchTracked(cfg);
      const moving = merges.filter(([from]) => Object.hasOwn(tracked, from));
      for (let i = 0; i < moving.length; i += MERGE_CHUNK) {
        await admin(cfg, "POST", "/api/admin/listings/merge", { pairs: moving.slice(i, i + MERGE_CHUNK) });
      }
    });
  }
  const done = await tidy("Couldn't take closed listings off the website, or show today's, so the next run will", () =>
    admin(cfg, "POST", "/api/admin/listings/retire", { seenAt, sources, ...(retire.length && { keys: retire }), ...(Object.keys(partly).length && { partly }) }),
  );
  return { uploaded: entries.length, retired: done?.retired ?? 0, ...(problems.length && { problems }) };
}

/** What a refresh found open that wasn't this morning, by key: the website's 6pm email tells whoever follows one. */
export async function reportOpened(cfg, keys, day) {
  return admin(cfg, "POST", "/api/admin/listings/opened", { keys, day });
}

/** How each source fared today, for the owner's Stats tab: [{ name, status, listed, note? }]. */
export async function reportRunHealth(cfg, sources) {
  return admin(cfg, "POST", "/api/admin/run-health", { sources });
}

export function toListing(e, sourceNames = {}) {
  const sourceId = e.key.split(":")[0];
  return {
    key: e.key,
    company: e.company,
    title: e.title,
    url: e.url,
    kind: e.kind ?? null,
    // Which of the site's lists it's in (src/sectors.js); UK Finance alone goes without saying.
    ...(e.sectors?.length && e.sectors.join() !== "finance" ? { sectors: e.sectors } : {}),
    deadline: e.deadline ?? null,
    eventDate: e.eventDate ?? null,
    // When applications opened, whether the firm may close early, and who
    // last checked the date and when (src/checked-dates.js): for the site's
    // status line ("Open · may close early", "Date checked on the firm's page 7 Dec").
    ...(e.opened ? { opened: e.opened } : {}),
    ...(e.mayCloseEarly ? { mayCloseEarly: true } : {}),
    ...(e.verified?.on ? { verified: { on: e.verified.on, by: e.verified.by } } : {}),
    details: e.details || null,
    notOnTrackr: !!e.notOnTrackr,
    via: sourceId === "trackr" ? null : (sourceNames[sourceId] ?? null),
    // Not open yet: when it opens, or opened last year, for "Opening in 2 weeks".
    ...(e.opening?.opens || e.opening?.lastYear ? { opening: { opens: e.opening.opens ?? null, lastYear: e.opening.lastYear ?? null } } : {}),
    // Checked by hand and still not open (src/checked-dates.js): "Opening soon", not "May be open now".
    ...(e.checkedNotOpen ? { checkedNotOpen: true } : {}),
    // The same programme on other sites, shown on its one row ("Also on TargetJobs").
    ...(e.alsoOn?.length ? { alsoOn: e.alsoOn.map((c) => ({ via: sourceNames[c.source] ?? c.source, url: c.url })) } : {}),
    apply: describeApplication(e.application),
    // Area, kind of firm and who it's for (src/tags.js).
    ...(e.tags?.length ? { tags: e.tags } : {}),
    // Internships and placements only: whether first years can apply, and how we know (src/years.js).
    ...(e.firstYearsWhy ? { firstYears: e.firstYears, firstYearsWhy: e.firstYearsWhy } : {}),
  };
}

/** Adds/updates people ([{ email, name, owner }]) and switches off anyone not listed. Returns everyone. */
export async function syncPeople(cfg, people) {
  return (await admin(cfg, "POST", "/api/admin/people", { people })).people;
}

export async function fetchPeople(cfg) {
  return (await admin(cfg, "GET", "/api/admin/people")).people;
}

/** { key: { company, title, url } } for listings someone is tracking, closed ones included. */
export async function fetchTracked(cfg) {
  return admin(cfg, "GET", "/api/admin/listings/tracked");
}

/** The website scheduler's last firings, newest first: { at, londonHour, started, reason }. */
/**
 * Claims `day` (London's date) for the morning emails: true the first time
 * that day, false if a run already did. See morningEmails in site/src/worker.js.
 * `at` says whose claim it is: asked again because the answer got lost, the
 * day is still this run's.
 */
export async function claimMorningEmails(cfg, day, at = new Date().toISOString()) {
  return (await admin(cfg, "POST", "/api/admin/morning-emails", { day, action: "claim", at })).claimed === true;
}

/** Gives `day` back, after a run that couldn't send any email, so the next run tries again. */
export async function releaseMorningEmails(cfg, day) {
  await admin(cfg, "POST", "/api/admin/morning-emails", { day, action: "release" });
}

export async function fetchCronRuns(cfg) {
  return (await admin(cfg, "GET", "/api/admin/cron-runs")).runs;
}

/**
 * Sends one test of the website's sign-in emails ("resend", "brevo", "ses"
 * or "overflow", see testEmail in site/src/worker.js) to the owner, or `to`.
 * Resolves to { ok, route, to, via, detail } or { ok: false, route, to, error }.
 */
export async function testSiteEmail(cfg, route, to = undefined) {
  return admin(cfg, "POST", "/api/admin/test-email", { route, ...(to ? { to } : {}) });
}

/** The last two days' sign-in email requests, newest first: { at, email, outcome, via, detail }. */
export async function fetchLinkRequests(cfg) {
  return (await admin(cfg, "GET", "/api/admin/link-requests")).requests;
}

const FELL_BACK = /(Resend|Brevo|SES|SMTP) failed first: ([^;]*)/;
const NAMES = { resend: "Resend", brevo: "Brevo", ses: "SES", smtp: "the iCloud mailbox" };

const hide = (text, mask) => String(text ?? "").replace(/[^\s<>@:;,()]+@[^\s<>@:;,()]+/g, (a) => mask(a));

/**
 * The last day's sign-in emails, for the run log ({ lines }, addresses
 * masked) and the owner's email ({ warning }, or null when all went the
 * usual way): how many each provider sent, which only because an earlier
 * one was full or down, what Resend says became of them (delivered,
 * bounced...), and which couldn't be sent at all.
 */
export function describeSignIns(requests, mask, now = new Date()) {
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60_000).toISOString();
  const minuteAgo = new Date(now.getTime() - 60_000).toISOString();
  const day = requests.filter((r) => r.at > dayAgo);
  const sent = day.filter((r) => r.outcome === "sent");
  const by = (via) => sent.filter((r) => r.via === via);
  const resend = by("resend");
  const fellBack = sent.filter((r) => FELL_BACK.test(r.detail ?? ""));
  const bots = day.filter((r) => r.outcome === "not sent" && /^Treated as a bot/.test(r.detail ?? ""));
  const failed = day.filter((r) => r.outcome === "not sent" && !/^(Not sent again|Treated as a bot)/.test(r.detail ?? ""));
  // Still "pending" a minute on: the request stopped part way (e.g. Cloudflare cut it off).
  const stuck = day.filter((r) => r.outcome === "pending" && r.at < minuteAgo);
  const undelivered = resend.filter((r) => /^(bounced|complained|failed|suppressed)/.test(r.delivery ?? ""));
  const lines = [
    `Sign-in emails, last 24 hours: ${resend.length} sent through Resend, ${by("brevo").length} through Brevo, ${by("ses").length} through SES, ${by("smtp").length} through the iCloud mailbox, ${failed.length} couldn't be sent${stuck.length ? `, ${stuck.length} stopped part way` : ""}${bots.length ? `, ${bots.length} treated as bots` : ""}.`,
    ...day.map(
      (r) =>
        `  ${r.at.slice(11, 16)} ${mask(r.email)}: ${r.outcome}${r.via ? ` by ${r.via}` : ""}${r.delivery ? `, ${r.delivery}` : ""}${r.detail ? ` (${hide(r.detail, mask)})` : ""}`,
    ),
  ];
  const problems = [];
  if (undelivered.length) {
    problems.push(
      `Resend says ${undelivered.length} ${undelivered.length === 1 ? "was" : "were"} not delivered (${undelivered.map((r) => `${mask(r.email)}: ${r.delivery}`).join(", ")}); Resend's dashboard (Emails) has the receiving server's reason`,
    );
  }
  if (fellBack.length) {
    const [, route, why] = fellBack[0].detail.match(FELL_BACK);
    const others = [...new Set(fellBack.map((r) => NAMES[r.via] ?? r.via))].join(" and ");
    problems.push(`${route} was full or down for ${fellBack.length}, so ${others} sent ${fellBack.length === 1 ? "it" : "them"} instead: ${hide(why, mask)}`);
  }
  if (failed.length) problems.push(`${failed.length} couldn't be sent at all: ${hide(failed[0].detail, mask)}`);
  if (stuck.length) problems.push(`${stuck.length} stopped part way, before sending (Cloudflare may have cut the request off)`);
  if (bots.length) problems.push(`${bots.length} treated as bots and not sent (the hidden field was filled in: ${bots.map((r) => mask(r.email)).join(", ")}); if any were real people, the bot check needs a look`);
  return { lines, warning: problems.length ? `Sign-in emails in the last day: ${problems.join(". ")}. Details are in the run log.` : null };
}

export async function markWelcomed(cfg, person) {
  await admin(cfg, "POST", `/api/admin/people/${person.id}/welcomed`, {});
}

/** Records that someone's being sent the one-off email `update` (src/update-email.js): false if they've had it. */
export async function claimUpdateEmail(cfg, update, person) {
  return (await admin(cfg, "POST", "/api/admin/update-email", { update, person: person.id, action: "claim" })).claimed === true;
}

/** Takes that back, for one that couldn't be sent. */
export async function releaseUpdateEmail(cfg, update, person) {
  await admin(cfg, "POST", "/api/admin/update-email", { update, person: person.id, action: "release" });
}

/** Sets statuses for listings the person hasn't touched (existing progress wins). */
export async function importProgress(cfg, person, statuses) {
  return (await admin(cfg, "POST", `/api/admin/people/${person.id}/import`, { statuses })).imported;
}

/** Gives the person a new link (the old one stops working). Returns the new token. */
export async function rotateLink(cfg, person) {
  return (await admin(cfg, "POST", `/api/admin/people/${person.id}/rotate`, {})).token;
}

/** Keys the person has done something with: any status but "To do". */
export function doneKeys(person) {
  return new Set(Object.entries(person.progress ?? {}).filter(([, p]) => p.status !== "not_started").map(([key]) => key));
}

const IN_PROGRESS = ["applied", "online_test", "interview"];

/**
 * A person's applications, for their email: counts by stage
 * ({ applied: 2, online_test: 1, ... }, offers included), and reminders for
 * next steps due today or tomorrow, soonest first. `listings` maps a key to
 * { company, title, url } (closed listings included, so reminders still
 * work after a deadline has passed).
 */
export function applicationsFor(person, listings, now = new Date()) {
  const counts = {};
  const reminders = [];
  for (const [key, p] of Object.entries(person.progress ?? {})) {
    if ([...IN_PROGRESS, "offer"].includes(p.status)) counts[p.status] = (counts[p.status] ?? 0) + 1;
    if (!p.nextStep || !IN_PROGRESS.includes(p.status)) continue;
    const days = daysUntil(p.nextStep, now);
    const listing = listings.get(key);
    if ((days === 0 || days === 1) && listing) reminders.push({ ...listing, key, status: p.status, nextStep: p.nextStep, days });
  }
  reminders.sort((a, b) => a.nextStep.localeCompare(b.nextStep) || a.company.localeCompare(b.company));
  return { counts, reminders };
}

/** { firstUpload, firstSeen: { key: ISO } } for open listings, for weekly roundups. */
export async function fetchFirstSeen(cfg) {
  return admin(cfg, "GET", "/api/admin/listings/first-seen");
}
