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

function admin(cfg, method, path, body) {
  return fetchJson(`${cfg.url}${path}`, { method, body, headers: { Authorization: `Bearer ${cfg.adminToken}` } });
}

/**
 * Uploads every current listing; ones not in this upload are marked closed
 * (kept for anyone tracking them). `sourceNames` maps a source id to its
 * name; `sources` lists the ids of the websites that loaded this run, so only
 * their missing listings count as closed. `merges` is [[fromKey, toKey]] for
 * listings now shown under another site's copy.
 */
export async function uploadListings(cfg, entries, sourceNames = {}, sources = undefined, merges = []) {
  const seenAt = new Date().toISOString();
  const listings = entries.map((e) => toListing(e, sourceNames));
  for (let i = 0; i < listings.length; i += CHUNK) {
    await admin(cfg, "POST", "/api/admin/listings", { listings: listings.slice(i, i + CHUNK), seenAt });
  }
  // Before retiring: people tracking a listing that's now shown under another
  // site's copy keep their progress, on that copy.
  for (let i = 0; i < merges.length; i += CHUNK) {
    await admin(cfg, "POST", "/api/admin/listings/merge", { pairs: merges.slice(i, i + CHUNK) });
  }
  const { retired } = await admin(cfg, "POST", "/api/admin/listings/retire", { seenAt, sources });
  return { uploaded: listings.length, retired };
}

export function toListing(e, sourceNames = {}) {
  const sourceId = e.key.split(":")[0];
  return {
    key: e.key,
    company: e.company,
    title: e.title,
    url: e.url,
    kind: e.kind ?? null,
    deadline: e.deadline ?? null,
    eventDate: e.eventDate ?? null,
    details: e.details || null,
    notOnTrackr: !!e.notOnTrackr,
    via: sourceId === "trackr" ? null : (sourceNames[sourceId] ?? null),
    apply: describeApplication(e.application),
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
export async function fetchCronRuns(cfg) {
  return (await admin(cfg, "GET", "/api/admin/cron-runs")).runs;
}

export async function markWelcomed(cfg, person) {
  await admin(cfg, "POST", `/api/admin/people/${person.id}/welcomed`, {});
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
