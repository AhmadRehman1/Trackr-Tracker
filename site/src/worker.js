// The tracker website's API, running as a Cloudflare Worker with a D1
// database. The page itself (public/) is served as static assets; requests
// that don't match a file come here.
//
// Three kinds of caller:
// - anyone: the demo (open listings, no personal data) and "email me my
//   link", which emails a personal link (src/mail.js);
// - people, with the token from their personal link (Authorization: Bearer);
// - the daily watcher run, with ADMIN_TOKEN, which uploads listings, keeps
//   the list of people in sync and reads everyone's progress for the emails.
// Calendar apps fetch /cal/<calendar token>.ics (src/calendar.js).

import { linkEmail } from "../../src/link-email.js";
import { calendarFeed } from "./calendar.js";
import { canSend, send } from "./mail.js";
import { bootText, isPast, renderPage, sitemap, today } from "./seo.js";
import { reviewInput, reviewsBody } from "./reviews.js";
import { cardKit, drawCard, drawDays, H as CARD_H, png, W as CARD_W } from "./card.js";
import { closingBody, closingCard, closingMeta } from "./closing.js";
import { openingBody, openingCard, openingMeta } from "./opening.js";
import { listAt, listBody, listCrumbs, listMeta, LISTS, narrowed } from "./lists.js";
import { breadcrumbs, firmBody, firmCard, firmMeta, firmsIndexBody, firmsOf, hasPage, indexedFirms, inTemplate } from "./firms.js";
import { MAX_PICKS, askModel, asksAsFirstYear, isAllowanceError, kindsOf, pickInput, readPicks, readRequest, readSearch, searchInput, shortlist, wordsPlan } from "./suggest.js";
import { YEARS } from "../app/src/lib/types.js";
import { DEFAULT_SECTORS, SECTOR_IDS } from "../app/src/lib/sectors.js";
import { CARRIED, carriedFrom, carryLinks } from "../app/src/lib/carry.js";
import { liveNumbers, londonDay, proofLine } from "../app/src/lib/live.js";
import { deadlineStatus } from "../app/src/lib/dates.js";
import { KEEP_DAYS, noteStage, timingsFrom } from "./timings.js";
import { MAX_SAVED, tidySearch, worthSaving } from "../app/src/lib/saved-query.js";
import { CODE, normCode, refFor, refReport, shortLinkTo } from "./refs.js";
import { eveningReminders, isLondonEveningTime } from "./reminders.js";

export const STATUSES = ["not_started", "applied", "online_test", "interview", "offer", "rejected", "not_interested"];
// Email settings: how often, and which types (the page's type filters).
// "follows": only emails about programmes you follow opening or closing, and your own dates.
export const FREQUENCIES = ["daily", "weekly", "follows"];
export const TYPE_IDS = ["spring", "insight", "work", "events", "internships", "placements"];
// What someone gets until they say what they're applying for: the
// first-year programmes the site started with. Internships and placements
// are for people who ask for them.
export const DEFAULT_TYPE_IDS = ["spring", "insight", "work", "events"];
// The year someone's in (first, second, ...), from setting up or Settings.
export const YEAR_IDS = YEARS.map((y) => y.id);
const MAX_NAME = 40;
// Referral links (the owner's Stats tab): a random code per friend, and the
// number of people each friend is aiming for.
const REFERRAL_GOAL = 50;
const REFERRAL_CODE_LENGTH = 8;
// Lower case and digits without the ones that look alike (0/o, 1/l/i), so a
// code survives being read out or retyped. 31^8 is about 850 billion codes.
const REFERRAL_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const MAX_REFERRAL_LINKS = 500;
const MAX_UNIVERSITY = 80;
const MAX_FEEDBACK = 2000;
const FEEDBACK_PER_IP_PER_HOUR = 5;
// Reviews (/reviews): a few an hour from one network, which is plenty for a real one.
const REVIEWS_PER_IP_PER_HOUR = 3;
const MAX_NOTE = 2000;
// Listing uploads come in chunks of 50 (src/site.js); anything far bigger is a bug.
const MAX_BODY = 1_000_000;

// "Email me my link" limits. Sign-in emails go through Resend (100 a day
// free), then Brevo (300), then SES when it's on, then the iCloud+ mailbox
// (about 1,000), all but Resend shared with the morning emails (src/mail.js).
// LOGIN_DAILY_LIMIT (a GitHub variable, see deploy.sh) overrides.
const LOGIN_DAILY_LIMIT = 1000;
// Long enough to stop repeats flooding an inbox, short enough to "send it again" if one goes missing.
const LOGIN_PER_EMAIL_MINUTES = 2;
// Per network, not per person: a hall of residence, campus Wi-Fi (eduroam)
// or a mobile network puts many people behind one address, and a post in a
// university group chat can bring dozens of them within the hour. The daily
// limit and the hidden bot field are what stop abuse; this only stops one
// network using up the whole day.
const LOGIN_PER_IP_PER_HOUR = 100;

// "Find programmes for you" (src/suggest.js) asks Cloudflare's Workers AI,
// which is free up to 10,000 neurons a day (reset at midnight UTC). These
// share that out: per tracker an hour, per network an hour for visitors
// without one (as with sign-ups, a hall of residence shares one address),
// and a budget a day just under the free allowance (AI_NEURONS_PER_DAY
// overrides), so it never costs anything, even on a paid plan. Past any of
// them, questions are answered from their words alone instead, which is free.
const SUGGEST_AI_PER_PERSON_PER_HOUR = 20;
const SUGGEST_AI_PER_IP_PER_HOUR = 40;
const AI_NEURONS_PER_DAY = 9_000;

export default {
  // Cloudflare's scheduler (crons in wrangler.toml): start the daily GitHub
  // run on time, since GitHub's own schedule often runs hours late. The
  // crons fire at 04:45 and 05:45 UTC; only the one that's 05:45 in London
  // (BST or GMT) starts the run, so emails arrive by 6am all year. Two more,
  // at 05:15 and 06:15 UTC, check at 06:15 London that the emails went out,
  // and start the run again if they didn't (see onSchedule). At 07:15 London
  // (06:15 and 07:15 UTC) the owner is emailed if there are still none.
  // Every firing is recorded (GET /api/admin/cron-runs), so a missed 6am
  // email shows whether Cloudflare fired at all and what GitHub said.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(onSchedule(env, new Date(event.scheduledTime ?? Date.now())));
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    // Where the visit came from (?ref=, utm_source) is added to every internal
    // link on the pages served here, so it reaches whichever sign-up form is
    // used (see app/src/lib/carry.js). /carry.js also keeps it on the device for 30 days.
    const carried = carriedFrom(url.search);
    const page = await pageResponse(request, env, url);
    return page ? withCarry(page, carried) : apiResponse(request, env, url);
  },
};

/** A page (HTML, or a redirect), or null for the API, calendar feeds and the sitemap. */
async function pageResponse(request, env, url) {
  // One address per page for search engines: www. and http:// go to
  // https://<domain>. Pages only; API calls and calendar feeds answer anywhere.
  const preferred = preferredUrl(url);
  if (preferred && (request.method === "GET" || request.method === "HEAD") && !/^\/(api|cal)\//.test(url.pathname)) return Response.redirect(preferred, 301);
  if (url.pathname === "/app.webmanifest") return personalManifest(url);
  // /city is the front page at an address people with a tracker can open (its canonical is still /).
  // The front page and the live list (the same file; the app shows the
  // list instead of the landing sections) come with their listings in the
  // HTML, for search engines (see seo.js).
  const page = url.pathname === "/" || /^\/city\/?$/.test(url.pathname) ? "home" : /^\/opportunities\/?$/.test(url.pathname) ? "opportunities" : null;
  if (page && env.ASSETS) return edgeCached(request, env, () => appPage(env, url, request, page));
  // A page for each firm, and an A to Z of them (see firms.js).
  const firmPath = /^\/firms(?:\/([a-z0-9-]{1,80}))?\/?$/.exec(url.pathname);
  if (firmPath && env.ASSETS && env.DB && (request.method === "GET" || request.method === "HEAD")) return edgeCached(request, env, () => firmPage(env, url, request, firmPath[1] ?? null));
  // What closes in the next few weeks, whichever firm it is (see closing.js).
  if (/^\/closing\/?$/.test(url.pathname) && env.ASSETS && env.DB && (request.method === "GET" || request.method === "HEAD")) return edgeCached(request, env, () => closingPage(env, url, request));
  // What usually opens next, week by week (see opening.js).
  if (/^\/opening\/?$/.test(url.pathname) && env.ASSETS && env.DB && (request.method === "GET" || request.method === "HEAD")) return edgeCached(request, env, () => openingPage(env, url, request));
  // "Spring weeks 2027", "Law vacation schemes 2027": a page for what students search for (see lists.js).
  const list = listAt(url.pathname);
  if (list && env.ASSETS && env.DB && (request.method === "GET" || request.method === "HEAD")) return edgeCached(request, env, () => listPage(env, url, request, list));
  // The picture a firm's page shows when it's shared (see card.js).
  const card = /^\/card\/([a-z0-9-]{1,80})\.png$/.exec(url.pathname);
  if (card && env.ASSETS && env.DB && request.method === "GET") return edgeCached(request, env, () => firmPicture(env, url, card[1]));
  // Reviews: the ones the owner has shown, and a form to leave one.
  if (/^\/reviews\/?$/.test(url.pathname) && env.ASSETS && env.DB && (request.method === "GET" || request.method === "HEAD")) return reviewsPage(env, url, request);
  // The static pages (wrangler.toml sends them here first). Signing in is
  // the sign-up page, saying "send me my link again"; it has the proof
  // under its button filled in.
  const staticPath = STATIC_PAGE.exec(url.pathname);
  if (staticPath && env.ASSETS) return staticPage(request, env, url, staticPath[1]);
  // A short link that keeps its code in link previews (LinkedIn's Featured section).
  const short = SHORT_LINK.exec(url.pathname);
  if (short && env.ASSETS && (request.method === "GET" || request.method === "HEAD")) return shortLinkPage(request, env, url, short[1]);
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/cal/") || url.pathname === "/sitemap.xml") return null;
  return notFoundPage(env, url);
}

async function apiResponse(request, env, url) {
  if (url.pathname === "/sitemap.xml" && env.DB) return edgeCached(request, env, () => sitemapResponse(env.DB, url));
  const cal = /^\/cal\/([A-Za-z0-9_-]{20,100})\.ics$/.exec(url.pathname);
  if (cal && (request.method === "GET" || request.method === "HEAD")) return edgeCached(request, env, () => calendar(env.DB, url, cal[1]), CALENDAR_TTL).catch((err) => {
    console.error(err);
    return new Response("Something went wrong", { status: 500 });
  });
  const unsub = /^\/api\/unsubscribe\/([0-9a-f]{48})$/.exec(url.pathname);
  if (unsub) return unsubscribe(request, env.DB, unsub[1]).catch((err) => {
    console.error(err);
    return new Response("Something went wrong", { status: 500 });
  });
  if (!url.pathname.startsWith("/api/")) return notFoundPage(env, url);
  try {
    return await route(request, env, url);
  } catch (err) {
    if (err instanceof HttpError) return json({ error: err.message }, err.status);
    console.error(err);
    return json({ error: "Something went wrong" }, 500);
  }
}

// The static pages the Worker serves (wrangler.toml's run_worker_first), so
// their links can carry ?ref= and /signup can show live numbers.
const STATIC_PAGE = /^\/(signup|signin|faq|how-it-works|whats-new|test-prep|privacy|terms|accessibility)\/?$/;

/** An HTML page with this visit's ?ref= and utm_source on its internal links; anything else as it is. */
export async function withCarry(res, carried) {
  if (!carried.length || !res.body || !(res.headers.get("Content-Type") ?? "").includes("text/html")) return res;
  const headers = new Headers(res.headers);
  headers.delete("Content-Length");
  headers.delete("ETag");
  return new Response(carryLinks(await res.text(), carried), { status: res.status, headers });
}

/**
 * A static page from site/public. /signup and /signin (signin.html, the
 * same form worded for signing in) get the line of
 * proof under the button (the live count and when it was checked), kept in
 * Cloudflare's cache under the snapshot and the day; left empty, never made
 * up, if the listings can't be read.
 */
async function staticPage(request, env, url, name) {
  const file = new URL(`/${name}`, url);
  if (name !== "signup" && name !== "signin") return env.ASSETS.fetch(new Request(file, request));
  // One copy whatever the link carried (?from=, ?ref=, ?follow=): the page is the same.
  const bare = new Request(new URL(url.pathname, url), { method: request.method });
  return edgeCached(bare, env, async () => {
    const asset = await env.ASSETS.fetch(new Request(file, { method: "GET" }));
    if (!asset.ok || !(asset.headers.get("Content-Type") ?? "").includes("text/html")) return asset;
    const headers = new Headers(asset.headers);
    headers.delete("Content-Length");
    headers.delete("ETag");
    headers.set("Cache-Control", "public, max-age=0, must-revalidate");
    let proof = "";
    try {
      proof = (await proofNow(env.DB)) ?? "";
    } catch (err) {
      console.error(err);
      headers.set("Cache-Control", "no-store");
    }
    const html = (await asset.text()).replace('<p class="join-proof" id="signup-proof"></p>', () => `<p class="join-proof" id="signup-proof">${esc(proof)}</p>`);
    return new Response(request.method === "HEAD" ? null : html, { status: 200, headers });
  });
}

// /r/<code>: a 1 to 32 character code (a-z, 0-9, _ and -), the same rule /carry.js saves by.
export const SHORT_LINK = /^\/r\/([a-z0-9_-]{1,32})\/?$/;

const withRef = (to, code) => `${to}${to.includes("?") ? "&" : "?"}ref=${code}`;

/**
 * /r/<code>, for links whose preview is drawn from the page's canonical
 * address, such as LinkedIn's Featured section: a link to /?ref=<code>
 * shows the front page's canonical (https://ahmadstrackr.me/), so the code
 * would be lost. This page is a 200 whose canonical and og:url are itself,
 * with the front page's title, description and image, kept out of search
 * results (noindex). /carry.js saves the code on the device, then /r.js sends
 * the visitor to the front page. Not a 301 or 302: a preview tool would
 * follow that and read the front page's canonical again. Without JavaScript,
 * a link to /?ref=<code>. A code can go to another of our pages (`to` in
 * trackr_ref_codes.json: the closing page, a filtered list), and its
 * preview is then that page's.
 */
export async function shortLinkPage(request, env, url, code) {
  const self = `${url.origin}/r/${code}`;
  const { to, card } = shortLinkTo(code);
  const home = await env.ASSETS.fetch(new Request(new URL("/", url), { method: "GET" }));
  // A page of its own, drawn as visitors get it; the front page's preview if it can't be.
  const target = new URL(to, url);
  const other = to === "/" ? null : await pageResponse(new Request(target), env, target).catch((err) => (console.error(err), null));
  const homeHtml = other?.ok ? await other.text() : home.ok ? await home.text() : "";
  // The page's preview tags, copied as they are, so the two never disagree.
  const preview = ["og:type", "og:site_name", "og:locale", "og:title", "og:description", "og:image", "og:image:width", "og:image:height", "og:image:alt", "twitter:card"]
    .map((name) => new RegExp(`<meta (?:property|name)="${name.replace(/[.:]/g, "\\$&")}" content="[^"]*">`).exec(homeHtml)?.[0])
    .filter(Boolean)
    .map((tag) => {
      const own = card && { "og:title": card.title, "og:description": card.description }[/property="([^"]+)"/.exec(tag)?.[1]];
      return own ? tag.replace(/content="[^"]*"/, () => `content="${esc(own)}"`) : tag;
    })
    .join("\n");
  const title = card ? esc(card.title) : /<meta property="og:title" content="([^"]*)">/.exec(homeHtml)?.[1] ?? "Ahmad&#39;s Trackr";
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<title>${title}</title>
<link rel="canonical" href="${self}">
<meta property="og:url" content="${self}">
${preview}
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/styles.css">
<script src="/carry.js" defer></script>
<script src="/r.js" defer data-code="${code}"${to === "/" ? "" : ` data-to="${esc(to)}"`}></script>
</head>
<body class="guest content-page">
<main class="wrap" id="content">
<noscript><p><a href="${esc(withRef(to, code))}">Continue to Ahmad’s Trackr</a></p></noscript>
</main>
</body>
</html>
`;
  // The front page's own headers (the security headers from public/_headers).
  const headers = new Headers(home.headers);
  headers.delete("Content-Length");
  headers.delete("ETag");
  headers.set("Content-Type", "text/html; charset=utf-8");
  headers.set("Cache-Control", "public, max-age=300");
  return new Response(request.method === "HEAD" ? null : html, { status: 200, headers });
}

/** "1,433 listed programmes, checked at 5:52am today", worked out once a day per snapshot (null if there are none). */
async function proofNow(db) {
  if (!db) return null;
  const data = await openListings(db);
  const memo = await openListingsText(db);
  const day = londonDay();
  if (memo.proofDay !== day) {
    memo.proof = proofLine(liveNumbers(data.listings, data.firstUpload).listed, data.lastChecked);
    memo.proofDay = day;
  }
  return memo.proof;
}

const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The https://, no-www address for this page, or null if it's already there (or on this computer). */
export function preferredUrl(url) {
  const local = url.hostname === "localhost" || /^[\d.]+$|^\[/.test(url.hostname);
  const host = url.hostname.replace(/^www\./, "");
  const protocol = local ? url.protocol : "https:";
  if (host === url.hostname && protocol === url.protocol) return null;
  const next = new URL(url);
  next.protocol = protocol;
  next.hostname = host;
  return next.toString();
}

async function route(request, env, url) {
  const { method } = request;
  const path = url.pathname;
  const db = env.DB;

  if (path.startsWith("/api/admin/")) {
    requireAdmin(request, env);
    if (method === "POST" && path === "/api/admin/listings") {
      const sent = await body(request);
      const saved = upsertListings(db, sent);
      // `more` to come: the whole list is saved again once, by the last step (retire). Doing it after each
      // of a run's 50 parts was more than Cloudflare allows, and it cut one off (29 Dec 2026).
      return json(await (sent?.more === true ? saved : forgetting(url, db, saved)));
    }
    // People's progress only: the listings are as they were.
    if (method === "POST" && path === "/api/admin/listings/merge") return json(await mergeListings(db, await body(request)));
    if (method === "POST" && path === "/api/admin/listings/opened") return json(await openedToday(db, await body(request)));
    if (method === "POST" && path === "/api/admin/listings/retire") return json(await forgetting(url, db, retireListings(db, await body(request))));
    if (method === "POST" && path === "/api/admin/people") return json(await syncPeople(db, await body(request)));
    if (method === "GET" && path === "/api/admin/people") return json(await allPeople(db));
    if (method === "GET" && path === "/api/admin/listings/first-seen") return json(await firstSeen(db));
    if (method === "GET" && path === "/api/admin/listings/tracked") return json(await trackedListings(db));
    if (method === "GET" && path === "/api/admin/cron-runs") return json(await cronRuns(db));
    if (method === "POST" && path === "/api/admin/morning-emails") return json(await morningEmails(db, await body(request)));
    if (method === "POST" && path === "/api/admin/update-email") return json(await updateEmail(db, await body(request)));
    if (method === "POST" && path === "/api/admin/run-health") return json(await saveRunHealth(db, await body(request)));
    if (method === "GET" && path === "/api/admin/link-requests") return json(await linkRequests(db, env));
    if (method === "GET" && path === "/api/admin/ref-codes") return json(await refCodes(db));
    if (method === "POST" && path === "/api/admin/test-email") return json(await testEmail(db, env, url, await body(request)));
    const person = /^\/api\/admin\/people\/(\d+)\/(rotate|welcomed|import)$/.exec(path);
    if (method === "POST" && person) {
      const id = Number(person[1]);
      if (person[2] === "rotate") return json(await rotateToken(db, id));
      if (person[2] === "welcomed") return json(await markWelcomed(db, id));
      return json(await importProgress(db, id, await body(request)));
    }
    throw new HttpError(404, "Not found");
  }

  // Public listings only, so browsers and Cloudflare may keep them for 5 minutes.
  if (method === "GET" && path === "/api/demo") {
    return edgeCached(request, env, async () => new Response(await demoText(db), { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=300" } }));
  }
  if (method === "POST" && path === "/api/login") return json(await emailLink(request, env, url, await body(request)));
  // A device arriving with a ?ref= code (site/public/carry.js, once per code).
  if (method === "POST" && path === "/api/ref-visit") return json(await refVisit(db, await body(request)));
  if (method === "POST" && path === "/api/feedback") return json(await sendFeedback(request, env, await body(request)));
  if (method === "POST" && path === "/api/reviews") return json(await leaveReview(request, env, await body(request)));
  // Whether any review is shown, so the footer's Reviews link only appears once there's one to read.
  if (method === "GET" && path === "/api/reviews/any") {
    const row = await db.prepare("SELECT 1 AS n FROM reviews WHERE status = 'shown' LIMIT 1").first();
    return json({ any: !!row }, 200, { "Cache-Control": "public, max-age=300" });
  }
  // With or without a personal link (the live list has it too).
  if (method === "POST" && path === "/api/suggest") return json(await suggest(request, env, await body(request)));

  const me = await authenticate(request, db);
  if (method === "GET" && path === "/api/me") return new Response(await myTracker(db, me), { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
  if (method === "PUT" && path === "/api/me/emails") return json(await setEmails(db, me, await body(request)));
  // The programmes you follow (just their keys), for the firm pages' buttons: /api/me is the whole list.
  if (method === "GET" && path === "/api/me/follows") {
    const { results } = await db.prepare("SELECT key FROM progress WHERE person_id = ?1 AND follow = 1").bind(me.id).all();
    return json({ follows: results.map((r) => r.key), ...(me.emails_off === 1 ? { emailsOff: true } : {}) }, 200, { "Cache-Control": "no-store" });
  }
  if (method === "PUT" && path === "/api/me/settings") return json(await saveSettings(db, me, await body(request)));
  // Searches kept from the list, for the list and the morning email.
  if (method === "POST" && path === "/api/me/searches") return json({ searches: await keepSearch(db, me, await body(request)) });
  const kept = /^\/api\/me\/searches\/(\d{1,10})$/.exec(path);
  if (method === "DELETE" && kept) {
    await db.prepare("DELETE FROM saved_searches WHERE person_id = ?1 AND id = ?2").bind(me.id, Number(kept[1])).run();
    return json({ searches: await searchesOf(db, me.id) });
  }
  if (method === "DELETE" && path === "/api/me") return json(await deleteMe(db, me));
  // A new private link; the old one stops working.
  if (method === "POST" && path === "/api/me/rotate") return json({ token: (await rotateToken(db, me.id)).token });
  if (method === "GET" && path === "/api/stats") return json(await stats(db, me));
  if (method === "GET" && path === "/api/stats/refs") {
    if (me.is_owner !== 1) throw new HttpError(403, "Only the owner can see stats");
    return json(await refCodes(db));
  }
  // Referral links, for the owner's Stats tab.
  if (method === "GET" && path === "/api/referrals") return json(await referralLinks(db, me, url));
  if (method === "POST" && path === "/api/referrals") return json(await addReferralLink(db, me, url, await body(request)));
  const referral = /^\/api\/referrals\/([a-z0-9]{1,20})$/.exec(path);
  if (method === "DELETE" && referral) return json(await removeReferralLink(db, me, referral[1]));
  // Reviews, for the owner's Stats tab: all of them, adding one by hand, showing or hiding, deleting.
  if (method === "GET" && path === "/api/reviews/all") return json(await allReviews(db, me));
  if (method === "POST" && path === "/api/reviews/add") return json(await addReview(db, me, await body(request)));
  const review = /^\/api\/reviews\/(\d{1,10})$/.exec(path);
  if (method === "PUT" && review) return json(await updateReview(db, me, Number(review[1]), await body(request)));
  if (method === "DELETE" && review) return json(await deleteReview(db, me, Number(review[1])));
  if (method === "POST" && path === "/api/me/calendar") return json(await calendarLink(db, me, url));
  const progress = /^\/api\/progress\/(.+)$/.exec(path);
  if (method === "PUT" && progress) {
    let key;
    try {
      key = decodeURIComponent(progress[1]);
    } catch {
      throw new HttpError(400, "Bad listing key");
    }
    return json(await saveProgress(db, me, key, await body(request)));
  }
  throw new HttpError(404, "Not found");
}

// ------------------------------------------------------------------ people

async function authenticate(request, db) {
  const token = bearer(request);
  if (!token) throw new HttpError(401, "Missing link token");
  const person = await db
    .prepare(
      "SELECT id, name, email, emails_off, email_frequency, email_types, is_owner, source, confirmed_at, university, year_of_study, share_timings, sectors FROM people WHERE token = ?1 AND active = 1",
    )
    .bind(token)
    .first();
  if (!person) throw new HttpError(401, "This link isn't valid any more");
  // Opening the link from the email confirms the address is theirs.
  if (!person.confirmed_at) await db.prepare("UPDATE people SET confirmed_at = ?1 WHERE id = ?2").bind(new Date().toISOString(), person.id).run();
  return person;
}

/** The page's data as JSON text: who you are, open listings (plus closed ones you're tracking), and your progress. */
async function myTracker(db, me) {
  const [searches, replies, open, closed, progress] = await Promise.all([
    searchesOf(db, me.id),
    timings(db),
    // The open listings (as text, from memory or the snapshot), plus closed ones you're tracking.
    // "+active" keeps SQLite off the index on it, which would read every closed listing there
    // has ever been each time a tracker opens: it looks up the few you track by key instead.
    openListingsText(db),
    db
      .prepare(
        `SELECT key, data, first_seen, last_seen, active FROM listings
         WHERE +active = 0 AND key IN (SELECT key FROM progress WHERE person_id = ?1 AND (status != 'not_started' OR note != '' OR next_step IS NOT NULL))`,
      )
      .bind(me.id)
      .all(),
    db.prepare("SELECT key, status, note, next_step, updated_at, follow FROM progress WHERE person_id = ?1").bind(me.id).all(),
  ]);
  // The open listings are pasted in as text, not parsed and written out
  // again: with ~1,500 of them that alone would pass the free plan's 10ms.
  const listings = [open.text.slice(1, -1), ...closed.results.map(listingText)].filter(Boolean).join(",");
  const progressById = Object.fromEntries(
    progress.results.map((p) => [p.key, { status: p.status, note: p.note, nextStep: p.next_step, updatedAt: p.updated_at, ...(p.follow === 1 ? { follow: true } : {}) }]),
  );
  // When listings were first uploaded: those are all "first seen" then, so not new.
  return `{"me":${JSON.stringify(settingsOf(me))},"searches":${JSON.stringify(searches)},"replies":${JSON.stringify(replies)},"firstUpload":${JSON.stringify(open.meta.firstUpload ?? null)},"statuses":${JSON.stringify(STATUSES)},"listings":[${listings}],"progress":${JSON.stringify(progressById)}}`;
}

async function saveProgress(db, me, key, input) {
  const status = input.status;
  const note = input.note;
  if (status !== undefined && !STATUSES.includes(status)) throw new HttpError(400, "Unknown status");
  if (note !== undefined && (typeof note !== "string" || note.length > MAX_NOTE)) {
    throw new HttpError(400, `Notes can be up to ${MAX_NOTE} characters`);
  }
  // nextStep: "YYYY-MM-DD" to set, "" or null to clear, absent to leave as is.
  const nextStep = input.nextStep;
  if (nextStep !== undefined && nextStep !== null && nextStep !== "" && !isIsoDate(nextStep)) {
    throw new HttpError(400, "Next step must be a date (YYYY-MM-DD)");
  }
  // follow: "Tell me when it opens" or "Remind me before it closes" on (true) or off (false).
  const follow = input.follow;
  if (follow !== undefined && typeof follow !== "boolean") throw new HttpError(400, "follow must be true or false");
  if (status === undefined && note === undefined && nextStep === undefined && follow === undefined) throw new HttpError(400, "Nothing to save");
  const listing = await db.prepare("SELECT key, data FROM listings WHERE key = ?1").bind(key).first();
  if (!listing) throw new HttpError(404, "No such listing");
  // Only for someone who shares their reply times: which stage it was at, to tell a move from a save.
  const before = me.share_timings === 1 && status !== undefined ? ((await db.prepare("SELECT status FROM progress WHERE person_id = ?1 AND key = ?2").bind(me.id, key).first())?.status ?? "not_started") : null;

  const now = new Date().toISOString();
  const saved = await db
    .prepare(
      `INSERT INTO progress (person_id, key, status, note, next_step, updated_at, follow)
       VALUES (?1, ?2, COALESCE(?3, 'not_started'), COALESCE(?4, ''), ?7, ?5, COALESCE(?8, 0))
       ON CONFLICT (person_id, key) DO UPDATE SET
         status = COALESCE(?3, status), note = COALESCE(?4, note),
         next_step = CASE WHEN ?6 = 1 THEN ?7 ELSE next_step END,
         follow = COALESCE(?8, follow), updated_at = ?5
       RETURNING status, note, next_step, updated_at, follow`,
    )
    .bind(me.id, key, status ?? null, note ?? null, now, nextStep === undefined ? 0 : 1, nextStep || null, follow === undefined ? null : follow ? 1 : 0)
    .first();
  if (before !== null) {
    const notes = noteStage(db, me, key, { before, status, tags: JSON.parse(listing.data).tags, now });
    // The change itself is saved: a date that couldn't be noted isn't worth an error.
    if (notes.length) await db.batch(notes).catch((err) => console.error(err));
  }
  return { key, status: saved.status, note: saved.note, nextStep: saved.next_step, updatedAt: saved.updated_at, follow: saved.follow === 1 };
}

// ---------------------------------------------------------------- calendar

/** Your calendar feed's address, made the first time you ask. */
async function calendarLink(db, me, url) {
  await db.prepare("UPDATE people SET cal_token = ?1 WHERE id = ?2 AND cal_token IS NULL").bind(newToken(), me.id).run();
  const { cal_token: token } = await db.prepare("SELECT cal_token FROM people WHERE id = ?1").bind(me.id).first();
  return { url: `${url.origin}/cal/${token}.ics` };
}

/** The .ics feed: your dates, and with ?all=1 every open closing date. An unknown link gets a bare 404. */
async function calendar(db, url, token) {
  const person = await db.prepare("SELECT id FROM people WHERE cal_token = ?1 AND active = 1").bind(token).first();
  if (!person) return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const all = url.searchParams.get("all") === "1";
  // Calendar apps fetch this every few minutes: the listings you're tracking,
  // plus (with closing dates) the open ones from the snapshot, a few rows.
  const [tracked, open, progress] = await Promise.all([
    db.prepare("SELECT key, data, first_seen, last_seen, active FROM listings WHERE key IN (SELECT key FROM progress WHERE person_id = ?1)").bind(person.id).all(),
    all ? openListings(db) : null,
    db.prepare("SELECT key, status, next_step FROM progress WHERE person_id = ?1").bind(person.id).all(),
  ]);
  const mine = tracked.results.map(listingRow);
  const have = new Set(mine.map((l) => l.key));
  const body = calendarFeed({
    personId: person.id,
    listings: [...mine, ...(open?.listings.filter((l) => !have.has(l.key)) ?? [])],
    progress: Object.fromEntries(progress.results.map((p) => [p.key, { status: p.status, nextStep: p.next_step }])),
    all,
    host: url.host,
  });
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="trackr.ics"',
      "Cache-Control": "private, max-age=900",
    },
  });
}

/** What the page shows and edits about you. */
function settingsOf(p) {
  return {
    name: p.name,
    emailsOn: p.emails_off !== 1,
    frequency: p.email_frequency ?? "daily",
    types: p.email_types ? JSON.parse(p.email_types) : DEFAULT_TYPE_IDS,
    // Whether they've said what they're applying for (setting up asks, the first time they open their link).
    chosen: !!p.email_types,
    university: p.university ?? null,
    year: p.year_of_study ?? null,
    // Which lists they're on: UK Finance until they say.
    sectors: p.sectors ? JSON.parse(p.sectors) : DEFAULT_SECTORS,
    shareTimings: p.share_timings === 1,
    owner: p.is_owner === 1,
  };
}

/**
 * { name?, emailsOn?, frequency?, types?, university?, year?, sectors? } - any of them.
 * `sectors` is the lists they're on (UK Finance, UK Law...); never given means UK Finance.
 * `types` is the list of type ids to hear about (and what the list opens
 * on); never given means the first-year types. `university` is a name, or null/"" to clear it.
 * `year` is one of YEAR_IDS, or null/"" to clear it.
 */
async function saveSettings(db, me, input) {
  const { name, emailsOn, frequency, types, university, year, via, shareTimings, sectors } = input;
  if (shareTimings !== undefined && typeof shareTimings !== "boolean") throw new HttpError(400, "shareTimings must be true or false");
  if (university !== undefined && university !== null && (typeof university !== "string" || university.trim().length > MAX_UNIVERSITY)) {
    throw new HttpError(400, `University names can be up to ${MAX_UNIVERSITY} characters`);
  }
  if (name !== undefined && (typeof name !== "string" || name.trim().length > MAX_NAME)) {
    throw new HttpError(400, `Names can be up to ${MAX_NAME} characters`);
  }
  if (emailsOn !== undefined && typeof emailsOn !== "boolean") throw new HttpError(400, "emailsOn must be true or false");
  if (via !== undefined && !OFF_VIAS.includes(via)) throw new HttpError(400, `via must be one of: ${OFF_VIAS.join(", ")}`);
  if (frequency !== undefined && !FREQUENCIES.includes(frequency)) throw new HttpError(400, "Pick daily, weekly or only what you follow");
  if (types !== undefined && (!Array.isArray(types) || types.length === 0 || !types.every((t) => TYPE_IDS.includes(t)))) {
    throw new HttpError(400, "Pick at least one type");
  }
  if (year !== undefined && year !== null && year !== "" && !YEAR_IDS.includes(year)) throw new HttpError(400, "Pick a year from the list");
  if (sectors !== undefined && (!Array.isArray(sectors) || sectors.length === 0 || !sectors.every((s) => SECTOR_IDS.includes(s)))) {
    throw new HttpError(400, "Pick at least one list");
  }
  await db
    .prepare(
      `UPDATE people SET
         name = CASE WHEN ?2 = 1 THEN ?3 ELSE name END,
         emails_off_at = CASE WHEN ?4 = 1 AND emails_off = 0 THEN ?10 ELSE emails_off_at END,
         emails_off_via = CASE WHEN ?4 = 1 AND emails_off = 0 THEN ?11 ELSE emails_off_via END,
         emails_off = COALESCE(?4, emails_off),
         email_frequency = COALESCE(?5, email_frequency),
         email_types = CASE WHEN ?6 = 1 THEN ?7 ELSE email_types END,
         university = CASE WHEN ?8 = 1 THEN ?9 ELSE university END,
         year_of_study = CASE WHEN ?12 = 1 THEN ?13 ELSE year_of_study END,
         share_timings = COALESCE(?14, share_timings),
         sectors = COALESCE(?15, sectors)
       WHERE id = ?1`,
    )
    .bind(
      me.id,
      name === undefined ? 0 : 1,
      name?.trim() || null,
      emailsOn === undefined ? null : emailsOn ? 0 : 1,
      frequency ?? null,
      types === undefined ? 0 : 1,
      types === undefined ? null : JSON.stringify(TYPE_IDS.filter((t) => types.includes(t))),
      university === undefined ? 0 : 1,
      university?.trim() || null,
      new Date().toISOString(),
      via ?? "settings",
      year === undefined ? 0 : 1,
      year || null,
      shareTimings === undefined ? null : shareTimings ? 1 : 0,
      sectors === undefined ? null : JSON.stringify(SECTOR_IDS.filter((s) => sectors.includes(s))),
    )
    .run();
  // Turned off: what they'd shared goes too.
  if (shareTimings === false) await db.prepare("DELETE FROM stage_dates WHERE person_id = ?1").bind(me.id).run();
  const fresh = await db
    .prepare("SELECT name, emails_off, email_frequency, email_types, is_owner, university, year_of_study, share_timings, sectors FROM people WHERE id = ?1")
    .bind(me.id)
    .first();
  return settingsOf(fresh);
}

/**
 * Deletes your tracker: your progress, notes, feedback and sign-up requests,
 * then you. Only for people who signed up on the site; anyone listed in the
 * repository's settings would be added back by the next daily run.
 */
const HOUR_MS = 3_600_000;
const timed = new WeakMap(); // by database: { at, times }
/** { firm: days } it usually takes to reply (timings.js), worked out once an hour. {} if it can't be: nothing depends on it. */
async function timings(db) {
  const kept = timed.get(db);
  if (kept && Date.now() - kept.at < HOUR_MS) return kept.times;
  const times = await timingsFrom(db).catch((err) => (console.error(err), {}));
  timed.set(db, { at: Date.now(), times });
  return times;
}

/** Someone's saved searches, oldest first: [{ id, query }]. */
async function searchesOf(db, id) {
  const { results } = await db.prepare("SELECT id, query FROM saved_searches WHERE person_id = ?1 ORDER BY id").bind(id).all();
  return results;
}

/** Keeps a search ({ query }: the list's address), and returns them all. Saving one twice changes nothing. */
async function keepSearch(db, me, input) {
  const query = tidySearch(input.query);
  if (!worthSaving(query)) throw new HttpError(400, "Search for something or pick a filter first");
  const all = await searchesOf(db, me.id);
  if (all.some((s) => s.query === query)) return all;
  if (all.length >= MAX_SAVED) throw new HttpError(409, `You can keep up to ${MAX_SAVED} searches. Remove one first.`);
  await db.prepare("INSERT INTO saved_searches (person_id, query, created_at) VALUES (?1, ?2, ?3) ON CONFLICT DO NOTHING").bind(me.id, query, new Date().toISOString()).run();
  return searchesOf(db, me.id);
}

async function deleteMe(db, me) {
  if (me.is_owner === 1) throw new HttpError(403, "The owner's tracker can't be deleted from the page");
  if (me.source !== "signup") {
    throw new HttpError(409, "You were added by the site's owner, so ask them to remove you (or turn emails off)");
  }
  await db.batch([
    db.prepare("DELETE FROM progress WHERE person_id = ?1").bind(me.id),
    db.prepare("DELETE FROM saved_searches WHERE person_id = ?1").bind(me.id),
    db.prepare("DELETE FROM stage_dates WHERE person_id = ?1").bind(me.id),
    db.prepare("DELETE FROM feedback WHERE person_id = ?1").bind(me.id),
    db.prepare("DELETE FROM suggestions WHERE person_id = ?1").bind(me.id),
    db.prepare("DELETE FROM link_requests WHERE email = ?1").bind(me.email),
    db.prepare("DELETE FROM update_emails WHERE person_id = ?1").bind(me.id),
    db.prepare("DELETE FROM people WHERE id = ?1").bind(me.id),
  ]);
  return { deleted: true };
}

/** Your stats page (the owner only): sign-ups, activity and feedback. */
async function stats(db, me) {
  if (me.is_owner !== 1) throw new HttpError(403, "Only the owner can see stats");
  // The last eight weeks (Monday to Sunday, UTC), this week last. "This
  // week" on the page is since Monday, as in "New people each week", not
  // the last 7 days (which on a Friday still counts last Friday to Sunday).
  const now = new Date();
  const monday = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - ((now.getUTCDay() + 6) % 7));
  const weekStarts = Array.from({ length: 8 }, (_, i) => new Date(monday - (7 - i) * 7 * 86_400_000).toISOString());
  const thisWeek = weekStarts[7];
  const [people, tracking, statuses, top, feedback, activeThisWeek, recent, offs, following, topFollowed, referrals, years] = await Promise.all([
    db
      .prepare(
        `SELECT COUNT(*) AS total, SUM(active) AS active, SUM(source = 'signup') AS signups,
                SUM(active = 1 AND emails_off = 1) AS emails_off, SUM(active = 1 AND email_frequency = 'weekly') AS weekly,
                SUM(active = 1 AND emails_off = 0 AND email_frequency = 'follows') AS follows_only
         FROM people`,
      )
      .first(),
    // Of the people with a tracker now, as the page gives them as a share of those.
    db.prepare("SELECT COUNT(DISTINCT p.person_id) AS n FROM progress p JOIN people pe ON pe.id = p.person_id WHERE p.status != 'not_started' AND pe.active = 1").first(),
    db.prepare("SELECT status, COUNT(*) AS n FROM progress WHERE status != 'not_started' GROUP BY status").all(),
    db
      .prepare(
        `SELECT l.key, l.data, COUNT(*) AS n FROM progress p JOIN listings l ON l.key = p.key
         WHERE p.status NOT IN ('not_started', 'not_interested') GROUP BY l.key ORDER BY n DESC, l.key LIMIT 10`,
      )
      .all(),
    db.prepare("SELECT email, message, created_at FROM feedback ORDER BY id DESC LIMIT 50").all(),
    // Anyone who changed a status, note or date since Monday. Only each
    // listing's latest change is kept, so earlier weeks can't be counted.
    db.prepare("SELECT COUNT(DISTINCT p.person_id) AS n FROM progress p JOIN people pe ON pe.id = p.person_id WHERE p.updated_at >= ?1 AND pe.active = 1").bind(thisWeek).first(),
    db.prepare("SELECT created_at, source, signup_from FROM people WHERE created_at >= ?1").bind(weekStarts[0]).all(),
    db.prepare("SELECT email, created_at, emails_off_at, emails_off_via FROM people WHERE active = 1 AND emails_off = 1").all(),
    // "Tell me when it opens": who follows something, and what.
    db
      .prepare("SELECT COUNT(DISTINCT p.person_id) AS people, COUNT(*) AS n FROM progress p JOIN people pe ON pe.id = p.person_id WHERE p.follow = 1 AND pe.active = 1")
      .first(),
    db
      .prepare(
        `SELECT l.key, l.data, COUNT(*) AS n FROM progress p JOIN listings l ON l.key = p.key JOIN people pe ON pe.id = p.person_id
         WHERE p.follow = 1 AND pe.active = 1 AND l.active = 1 GROUP BY l.key ORDER BY n DESC, l.key LIMIT 200`,
      )
      .all(),
    // Whose each referral code is, so a sign-up from one is labelled with the friend's name.
    db.prepare("SELECT code, name FROM referral_links").all(),
    // The year people said they're in when they set up (or in Settings).
    db.prepare("SELECT year_of_study AS year, COUNT(*) AS n FROM people WHERE active = 1 GROUP BY year_of_study").all(),
  ]);
  const referrers = new Map(referrals.results.map((r) => [r.code, r.name]));
  const newByWeek = weekStarts.map((start, i) => ({
    weekStart: start.slice(0, 10),
    count: recent.results.filter((p) => p.created_at >= start && (i === 7 || p.created_at < weekStarts[i + 1])).length,
  }));
  // The last fourteen days (UTC, as the weeks are), today last.
  const newByDay = Array.from({ length: 14 }, (_, i) => {
    const day = new Date(now.getTime() - (13 - i) * 86_400_000).toISOString().slice(0, 10);
    return { day, count: recent.results.filter((p) => p.created_at.slice(0, 10) === day).length };
  });
  // Last week up to this same moment, so a part-finished week is compared with a part of one.
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString();
  // Counted in order of size, biggest first.
  const tally = (labels) => [...labels.reduce((m, l) => m.set(l, (m.get(l) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1]);
  const daysIn = (p) => (Date.parse(p.emails_off_at) - Date.parse(p.created_at)) / 86_400_000;
  const signups = recent.results.filter((p) => p.source === "signup");
  // How each source fared on the latest daily run (saveRunHealth).
  const healthRow = await db.prepare("SELECT day, at, sources FROM run_health ORDER BY day DESC LIMIT 1").first().catch(() => null);
  return {
    health: healthRow ? { day: healthRow.day, at: healthRow.at, sources: JSON.parse(healthRow.sources) } : null,
    // How the people whose emails are off turned them off, and how soon after joining.
    emailsOff: {
      total: offs.results.length,
      university: offs.results.filter((p) => /\.(ac\.uk|edu)$/i.test(p.email)).length,
      how: tally(offs.results.map((p) => p.emails_off_via ?? "before this was recorded")),
      when: tally(
        offs.results.map((p) => {
          if (!p.emails_off_at) return "before this was recorded";
          const days = daysIn(p);
          return days < 1 ? "within a day of joining" : days < 7 ? "within a week" : "after a week or more";
        }),
      ),
    },
    // "Tell me when it opens": how many people follow something, and the most-followed programmes.
    following: {
      people: following?.people ?? 0,
      total: following?.n ?? 0,
      // Still waiting: listed as not open yet, and not past its closing date (follows are kept after it
      // opens). One with no closing date confirmed isn't waiting to open, so it isn't counted.
      top: topFollowed.results
        .map((r) => ({ ...JSON.parse(r.data), key: r.key, count: r.n }))
        .filter((l) => ["opening", "due"].includes(deadlineStatus({ ...l, active: true }).id) && !isPast(l, today()))
        .slice(0, 10)
        .map((l) => ({ key: l.key, company: l.company, title: l.title, count: l.count })),
    },
    // Where the last eight weeks' sign-ups first came from, and the page they landed on.
    sources: tally(signups.map((p) => sourceLabel(p.signup_from, referrers))),
    landings: tally(signups.map((p) => landingOf(p.signup_from)).filter(Boolean)).slice(0, 8),
    // Everyone with a tracker, by the year they're in, in the order of YEARS; "not said" last.
    years: [
      ...YEARS.map((y) => [y.label, years.results.find((r) => r.year === y.id)?.n ?? 0]),
      ["Not said yet", years.results.filter((r) => !YEAR_IDS.includes(r.year)).reduce((n, r) => n + r.n, 0)],
    ].filter(([, n]) => n > 0),
    people: {
      total: people.total ?? 0,
      active: people.active ?? 0,
      signups: people.signups ?? 0,
      signupsThisWeek: recent.results.filter((p) => p.source === "signup" && p.created_at >= thisWeek).length,
      signupsLastWeekByNow: signups.filter((p) => p.created_at >= weekStarts[6] && p.created_at <= weekAgo).length,
      emailsOff: people.emails_off ?? 0,
      weekly: people.weekly ?? 0,
      followsOnly: people.follows_only ?? 0,
      tracking: tracking.n,
      activeThisWeek: activeThisWeek.n,
    },
    newByWeek,
    newByDay,
    statuses: Object.fromEntries(statuses.results.map((r) => [r.status, r.n])),
    topTracked: top.results.map((r) => {
      const l = JSON.parse(r.data);
      return { key: r.key, company: l.company, title: l.title, count: r.n };
    }),
    feedback: feedback.results.map((f) => ({ email: f.email, message: f.message, at: f.created_at })),
  };
}

// ---------------------------------------------------------- referral links

/**
 * The owner's referral links, most people brought in first (then newest),
 * each with how many people it brought in: `joined` counts those who opened
 * the link we emailed them (so a made-up address doesn't count towards the
 * goal), `waiting` those who haven't yet. Deleted trackers drop out of both.
 */
async function referralLinks(db, me, url) {
  if (me.is_owner !== 1) throw new HttpError(403, "Only the owner can see referral links");
  const { results } = await db
    .prepare(
      `SELECT r.code, r.name, r.created_at,
              COUNT(p.id) FILTER (WHERE p.confirmed_at IS NOT NULL) AS joined,
              COUNT(p.id) FILTER (WHERE p.confirmed_at IS NULL) AS waiting
       FROM referral_links r LEFT JOIN people p ON p.referred_by = r.code AND p.active = 1
       GROUP BY r.code ORDER BY joined DESC, waiting DESC, r.created_at DESC, r.rowid DESC`,
    )
    .all();
  return { goal: REFERRAL_GOAL, links: results.map((r) => referralOut(r, url)) };
}

function referralOut(r, url) {
  return { code: r.code, name: r.name, link: `${url.origin}/?ref=${r.code}`, createdAt: r.created_at, joined: r.joined ?? 0, waiting: r.waiting ?? 0 };
}

/** { name } - a new referral link for a friend, with a fresh random code. */
async function addReferralLink(db, me, url, { name } = {}) {
  if (me.is_owner !== 1) throw new HttpError(403, "Only the owner can make referral links");
  const who = typeof name === "string" ? name.trim().replace(/\s+/g, " ").slice(0, MAX_NAME) : "";
  if (!who) throw new HttpError(400, "Enter your friend’s name");
  const { n } = await db.prepare("SELECT COUNT(*) AS n FROM referral_links").first();
  if (n >= MAX_REFERRAL_LINKS) throw new HttpError(409, `That’s ${MAX_REFERRAL_LINKS} links already: remove some you don’t need`);
  const createdAt = new Date().toISOString();
  // A clash is about one in a billion, but try again rather than fail.
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = referralCode();
    const { meta } = await db.prepare("INSERT INTO referral_links (code, name, created_at) VALUES (?1, ?2, ?3) ON CONFLICT (code) DO NOTHING").bind(code, who, createdAt).run();
    if (meta.changes) return referralOut({ code, name: who, created_at: createdAt, joined: 0, waiting: 0 }, url);
  }
  throw new HttpError(500, "Couldn’t make a link just now. Try again.");
}

/** Stops counting a referral link. People it brought in keep their trackers. */
async function removeReferralLink(db, me, code) {
  if (me.is_owner !== 1) throw new HttpError(403, "Only the owner can remove referral links");
  const { meta } = await db.prepare("DELETE FROM referral_links WHERE code = ?1").bind(code).run();
  if (!meta.changes) throw new HttpError(404, "That link has already been removed");
  return { removed: true };
}

/** A random referral code: nothing in it says whose link it is. */
export function referralCode() {
  const size = REFERRAL_ALPHABET.length;
  // Bytes from the top of the range would favour the first few letters, so they're skipped.
  const limit = 256 - (256 % size);
  let code = "";
  while (code.length < REFERRAL_CODE_LENGTH) {
    for (const b of crypto.getRandomValues(new Uint8Array(16))) {
      if (b < limit && code.length < REFERRAL_CODE_LENGTH) code += REFERRAL_ALPHABET[b % size];
    }
  }
  return code;
}

/**
 * { message, email?, trap? } - from the "suggest something" box, with or
 * without a personal link. Stored for the stats page, and emailed to the
 * owner (src/mail.js) when email is set up. Bots fill in `trap` (not
 * "website", which Safari's AutoFill fills for real people).
 */
async function sendFeedback(request, env, { message, email, trap }) {
  const text = String(message ?? "").trim();
  if (!text) throw new HttpError(400, "Write a message first");
  if (text.length > MAX_FEEDBACK) throw new HttpError(400, `Messages can be up to ${MAX_FEEDBACK} characters`);
  const thanks = { ok: true, message: "Thanks! Ahmad will see this." };
  if (trap) return thanks;
  const db = env.DB;
  const ip = request.headers.get("CF-Connecting-IP") ?? "";
  const hourAgo = new Date(Date.now() - 3_600_000).toISOString();

  // With a personal link, it's from that person; otherwise an optional reply address.
  const token = bearer(request);
  const from = token ? await db.prepare("SELECT id, email FROM people WHERE token = ?1 AND active = 1").bind(token).first() : null;
  const replyTo = from?.email ?? (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email ?? "").trim()) ? String(email).trim().toLowerCase() : null);
  // Saved first, then counted with the others, so messages sent at the same
  // moment can't all slip under the limit.
  const saved = await db
    .prepare("INSERT INTO feedback (person_id, email, message, ip, created_at) VALUES (?1, ?2, ?3, ?4, ?5) RETURNING id")
    .bind(from?.id ?? null, replyTo, text, ip, new Date().toISOString())
    .first();
  const recent = await db.prepare("SELECT COUNT(*) AS n FROM feedback WHERE ip = ?1 AND created_at > ?2 AND id <= ?3").bind(ip, hourAgo, saved.id).first();
  if (recent.n > FEEDBACK_PER_IP_PER_HOUR) {
    await db.prepare("DELETE FROM feedback WHERE id = ?1").bind(saved.id).run();
    throw new HttpError(429, "That's a lot of messages! Try again in an hour.");
  }

  const owner = await db.prepare("SELECT email FROM people WHERE is_owner = 1 AND active = 1 LIMIT 1").first();
  if (owner && canSend(env, "owner")) {
    // Best effort: it's saved for the stats page either way.
    await send(env, "owner", {
      to: owner.email,
      ...(replyTo ? { reply_to: replyTo } : {}),
      subject: `Trackr feedback${replyTo ? ` from ${replyTo}` : ""}`,
      text: `${text}\n\n${replyTo ? `Reply to: ${replyTo}` : "No reply address given."}\n`,
    }).catch((err) => console.error("feedback email", err));
  }
  return thanks;
}

/**
 * { name, context, message, email, consent, website } - a review from the
 * form on /reviews. It waits for the owner to show it (from the Stats tab),
 * and the owner gets an email. `website` is a field people can't see: a
 * bot that fills it in is thanked and nothing is saved.
 */
async function leaveReview(request, env, input = {}) {
  const thanks = { ok: true, message: "Thanks! Your review will appear once Ahmad has read it." };
  if (input.website) return thanks;
  if (input.consent !== true) throw new HttpError(400, "Tick the box to say your review can be shown on the site");
  const { review, error } = reviewInput(input);
  if (error) throw new HttpError(400, error);
  const email = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(input.email ?? "").trim()) ? String(input.email).trim().toLowerCase().slice(0, 200) : null;
  const db = env.DB;
  const ip = request.headers.get("CF-Connecting-IP") ?? "";
  // Saved first, then counted with the others, as with feedback, so reviews sent at once can't all slip under the limit.
  const saved = await db
    .prepare("INSERT INTO reviews (name, context, message, email, ip, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6) RETURNING id")
    .bind(review.name, review.context, review.message, email, ip, new Date().toISOString())
    .first();
  const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
  const recent = await db.prepare("SELECT COUNT(*) AS n FROM reviews WHERE ip = ?1 AND source = 'form' AND created_at > ?2 AND id <= ?3").bind(ip, hourAgo, saved.id).first();
  if (recent.n > REVIEWS_PER_IP_PER_HOUR) {
    await db.prepare("DELETE FROM reviews WHERE id = ?1").bind(saved.id).run();
    throw new HttpError(429, "That's a lot of reviews! Try again in an hour.");
  }
  const owner = await db.prepare("SELECT email FROM people WHERE is_owner = 1 AND active = 1 LIMIT 1").first();
  if (owner && canSend(env, "owner")) {
    // Best effort: it's in the Stats tab either way.
    await send(env, "owner", {
      to: owner.email,
      ...(email ? { reply_to: email } : {}),
      subject: `New review from ${review.name}`,
      text: `${review.message}\n\n${review.name}${review.context ? `, ${review.context}` : ""}\n\nShow it on the site from the Stats tab on your tracker.\n`,
    }).catch((err) => console.error("review email", err));
  }
  return thanks;
}

const reviewOut = (r) => ({ id: r.id, name: r.name, context: r.context, message: r.message, highlight: r.highlight, status: r.status, source: r.source, email: r.email ?? null, createdAt: r.created_at });

/** Every review, waiting ones first, then newest first. */
async function allReviews(db, me) {
  if (me.is_owner !== 1) throw new HttpError(403, "Only the owner can see reviews");
  const { results } = await db.prepare("SELECT * FROM reviews ORDER BY status = 'waiting' DESC, created_at DESC, id DESC").all();
  return { reviews: results.map(reviewOut) };
}

/** { name, context, message, highlight } - a review someone sent the owner (a DM), shown straight away. */
async function addReview(db, me, input = {}) {
  if (me.is_owner !== 1) throw new HttpError(403, "Only the owner can add reviews");
  const { review, error } = reviewInput(input);
  if (error) throw new HttpError(400, error);
  const now = new Date().toISOString();
  const row = await db
    .prepare("INSERT INTO reviews (name, context, message, highlight, status, source, created_at, decided_at) VALUES (?1, ?2, ?3, ?4, 'shown', 'owner', ?5, ?5) RETURNING *")
    .bind(review.name, review.context, review.message, review.highlight, now)
    .first();
  return reviewOut(row);
}

/** { status?, highlight? } - show or hide a review, or change the phrase underlined in it. */
async function updateReview(db, me, id, { status, highlight } = {}) {
  if (me.is_owner !== 1) throw new HttpError(403, "Only the owner can change reviews");
  const row = await db.prepare("SELECT * FROM reviews WHERE id = ?1").bind(id).first();
  if (!row) throw new HttpError(404, "That review has been deleted");
  if (status !== undefined && status !== "shown" && status !== "hidden") throw new HttpError(400, "A review is shown or hidden");
  const next = {
    status: status ?? row.status,
    highlight: highlight === undefined ? row.highlight : reviewInput({ ...row, highlight }).review?.highlight ?? "",
  };
  const updated = await db
    .prepare("UPDATE reviews SET status = ?1, highlight = ?2, decided_at = CASE WHEN ?1 <> status THEN ?3 ELSE decided_at END WHERE id = ?4 RETURNING *")
    .bind(next.status, next.highlight, new Date().toISOString(), id)
    .first();
  return reviewOut(updated);
}

async function deleteReview(db, me, id) {
  if (me.is_owner !== 1) throw new HttpError(403, "Only the owner can delete reviews");
  const { meta } = await db.prepare("DELETE FROM reviews WHERE id = ?1").bind(id).run();
  if (!meta.changes) throw new HttpError(404, "That review has already been deleted");
  return { deleted: true };
}

/** /reviews: the shown reviews, newest first, in faq.html's frame (as the firm pages are). */
async function reviewsPage(env, url, request) {
  const asset = await env.ASSETS.fetch(new Request(new URL("/faq", url), request));
  if (!asset.ok) return asset;
  const html = await asset.text();
  const { results } = await env.DB.prepare("SELECT name, context, message, highlight FROM reviews WHERE status = 'shown' ORDER BY created_at DESC, id DESC LIMIT 200").all();
  const page = inTemplate(html, {
    title: "Reviews",
    description: "What students say about Ahmad’s Trackr, the free UK spring week, internship and placement tracker, in their own words.",
    url: `${url.origin}/reviews`,
    body: reviewsBody(results),
    // Not in search results until there's a review to read.
    noindex: results.length === 0,
  })
    .replace('<script src="/share.js" defer></script>', '<script src="/reviews.js" defer></script>')
    .replace("firm-page", "reviews-page");
  const headers = new Headers(asset.headers);
  headers.delete("Content-Length");
  headers.delete("ETag");
  headers.set("Content-Type", "text/html; charset=utf-8");
  // A review the owner shows appears on the next visit.
  headers.set("Cache-Control", "no-cache");
  return new Response(request.method === "HEAD" ? null : page, { status: 200, headers });
}

/**
 * { ask, types?, university? } - "Find programmes for you": what someone
 * wants, in their own words, and the listings on today's list that fit
 * (see suggest.js): { picks: [{ key, why }], note, looked, how }. Up to
 * MAX_PICKS picks; the page leaves out any already on the tracker (which
 * never leaves the device) and shows 8. `looked` is how many programmes of
 * those types there are; `how` is "ai" (the model made the search) or
 * "words" (made from their words alone). What was asked is never stored: a
 * question the model answers keeps a row of when, the network, the tracker
 * (if any) and the neurons it used, for two days.
 */
async function suggest(request, env, input) {
  let ask;
  try {
    ask = readRequest(input);
  } catch (err) {
    throw new HttpError(err.status ?? 400, err.message);
  }
  const db = env.DB;
  const token = bearer(request);
  const me = token ? await db.prepare("SELECT id, university FROM people WHERE token = ?1 AND active = 1").bind(token).first() : null;
  const request_ = { ...ask, university: me?.university ?? ask.university };
  const day = today();
  const list = await firmNames(db, ask.types, day, ask.sectors);
  if (list.count === 0) return { picks: [], note: "There’s nothing of those kinds on today’s list.", looked: 0, how: "words" };

  // 1. The search: the model's, or else from their words.
  const gate = await modelGate(request, env, me, day);
  let search = null;
  let why = gate.why ?? "";
  if (gate.open) {
    try {
      const { value, neurons } = await askModel(env, searchInput(list.firms, request_, day), (answer) => readSearch(answer, list.firms));
      await gate.spend(neurons);
      search = value;
    } catch (err) {
      why = await gate.failed(err);
    }
  }
  const plan = search ?? wordsPlan(ask.ask, list.firms);

  // The database finds the candidates, so the Worker only reads a few hundred listings.
  const short = shortlist(await candidates(db, ask.types, day, plan, ask.sectors), plan, { university: request_.university, today: day, firstYear: asksAsFirstYear(ask.ask) });
  let picks = short.slice(0, MAX_PICKS).map((s) => ({ key: s.listing.key, why: s.why }));
  let note = search ? "" : why;

  // 2. The picks: the model chooses from the shortlist and says why each fits.
  if (search && short.length > 0 && gate.canSpend()) {
    try {
      const { value, neurons } = await askModel(env, pickInput(short, request_, day), (answer) => readPicks(answer, short));
      await gate.spend(neurons);
      ({ picks, note } = value);
    } catch (err) {
      await gate.failed(err);
    }
  }
  return { picks, note, looked: list.count, how: search ? "ai" : "words" };
}

/**
 * The listings of these types on today's list (nothing past) whose firm is
 * one the search named, or whose title or details use one of its words:
 * the database does the looking. At most 250 come back, the named firms'
 * first, so a broad word ("banking") can't crowd them out.
 */
async function candidates(db, types, day, plan, sectors = null) {
  const like = plan.words.map((w) => w.toLowerCase().replace(/[\\%_]/g, "\\$&")).filter(Boolean);
  if (plan.firms.length === 0 && like.length === 0) return [];
  const { results } = await db
    .prepare(
      `SELECT key, data, first_seen, last_seen, active FROM listings
       WHERE active = 1 AND json_extract(data, '$.kind') IN (SELECT value FROM json_each(?1))
         AND COALESCE(json_extract(data, '$.deadline'), json_extract(data, '$.eventDate'), '9999') >= ?2
         AND (?5 IS NULL OR EXISTS (SELECT 1 FROM json_each(COALESCE(json_extract(data, '$.sectors'), '["finance"]')) AS s WHERE s.value IN (SELECT value FROM json_each(?5))))
         AND (json_extract(data, '$.company') IN (SELECT value FROM json_each(?3))
           OR EXISTS (SELECT 1 FROM json_each(?4) AS w
             WHERE lower(COALESCE(json_extract(data, '$.title'), '') || ' ' || COALESCE(json_extract(data, '$.details'), '') || ' ' || COALESCE(json_extract(data, '$.tags'), '')) LIKE '%' || w.value || '%' ESCAPE '\\'))
       ORDER BY json_extract(data, '$.company') IN (SELECT value FROM json_each(?3)) DESC
       LIMIT 250`,
    )
    .bind(JSON.stringify(kindsOf(types)), day, JSON.stringify(plan.firms.map((f) => f.name)), JSON.stringify(like), sectors ? JSON.stringify(sectors) : null)
    .all();
  return results.map(listingRow);
}

/**
 * The firms with programmes of these types on today's list (nothing past),
 * in a fixed order, which is all the model reads, and how many programmes
 * that is: { firms, count }. The database does the work, so the Worker
 * never reads all the listings for it (that alone can pass the free plan's
 * 10ms of CPU), and it's kept until the listings or the day change.
 */
const firmLists = new WeakMap();
async function firmNames(db, types, day, sectors = null) {
  const key = `${await snapshotStamp(db)}:${types.join(",")}:${sectors?.join(",") ?? "all"}:${day}`;
  let lists = firmLists.get(db);
  if (!lists?.has(key)) {
    const { results } = await db
      .prepare(
        `SELECT json_extract(data, '$.company') AS company, COUNT(*) AS n FROM listings
         WHERE active = 1 AND json_extract(data, '$.kind') IN (SELECT value FROM json_each(?1))
           AND COALESCE(json_extract(data, '$.deadline'), json_extract(data, '$.eventDate'), '9999') >= ?2
           AND (?3 IS NULL OR EXISTS (SELECT 1 FROM json_each(COALESCE(json_extract(data, '$.sectors'), '["finance"]')) AS s WHERE s.value IN (SELECT value FROM json_each(?3))))
         GROUP BY company`,
      )
      .bind(JSON.stringify(kindsOf(types)), day, sectors ? JSON.stringify(sectors) : null)
      .all();
    const names = [...new Set(results.map((r) => String(r.company ?? "").replace(/[;\n]+/g, " ").trim()).filter(Boolean))];
    // Plain code-point order: the same every time, and cheap.
    names.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    if (!lists || lists.size > 20) firmLists.set(db, (lists = new Map()));
    lists.set(key, { firms: names, count: results.reduce((n, r) => n + r.n, 0) });
  }
  return lists.get(key);
}

/**
 * Whether the model may be asked for this question, and its accounting:
 * { open, why, spend(neurons), canSpend(), failed(err) }. Closed (with
 * `why`, saying so to the person) past an hourly limit or the day's
 * budget; closed without a word when there's no model (running locally).
 * One row per question holds the neurons both calls spent.
 */
async function modelGate(request, env, me, day) {
  if (!env.AI) return { open: false };
  const db = env.DB;
  const ip = request.headers.get("CF-Connecting-IP") ?? "";
  const ago = (minutes) => new Date(Date.now() - minutes * 60_000).toISOString();
  // Recorded first, then counted with the others, so questions sent at the
  // same moment can't all slip under the limits.
  const { id } = await db.prepare("INSERT INTO suggestions (person_id, ip, created_at) VALUES (?1, ?2, ?3) RETURNING id").bind(me?.id ?? null, ip, new Date().toISOString()).first();
  await db.prepare("DELETE FROM suggestions WHERE created_at < ?1").bind(ago(2 * 24 * 60)).run();
  const [mine, spent] = await Promise.all([
    me
      ? db.prepare("SELECT COUNT(*) AS n FROM suggestions WHERE person_id = ?1 AND created_at > ?2 AND id <= ?3").bind(me.id, ago(60), id).first()
      : db.prepare("SELECT COUNT(*) AS n FROM suggestions WHERE person_id IS NULL AND ip = ?1 AND created_at > ?2 AND id <= ?3").bind(ip, ago(60), id).first(),
    // Since midnight UTC, when Cloudflare's free allowance starts again.
    db.prepare("SELECT COALESCE(SUM(neurons), 0) AS n FROM suggestions WHERE created_at >= ?1 AND id < ?2").bind(`${day}T00:00:00`, id).first(),
  ]);
  const unrecord = () => db.prepare("DELETE FROM suggestions WHERE id = ?1").bind(id).run();
  const busy = "Our free AI allowance is used up for today, so these are matched on your words alone. It’s back at midnight UTC.";
  if (mine.n > (me ? SUGGEST_AI_PER_PERSON_PER_HOUR : SUGGEST_AI_PER_IP_PER_HOUR)) {
    await unrecord();
    return { open: false, why: "You’ve asked a lot this hour, so these are matched on your words alone." };
  }
  const budget = Number(env.AI_NEURONS_PER_DAY || AI_NEURONS_PER_DAY);
  if (spent.n >= budget) {
    await unrecord();
    return { open: false, why: busy };
  }
  let used = 0;
  return {
    open: true,
    async spend(neurons) {
      used += neurons;
      await db.prepare("UPDATE suggestions SET neurons = ?2 WHERE id = ?1").bind(id, used).run();
    },
    canSpend: () => spent.n + used < budget,
    /** Notes a failed call (what it spent is kept), and says why the answer is from their words. */
    async failed(err) {
      console.error(`Suggestions: the model failed, so matching on words: ${err?.message ?? err}`);
      used += err?.neurons ?? 0;
      if (isAllowanceError(err)) {
        // Cloudflare says the day's allowance is gone: don't ask again until midnight UTC.
        await db.prepare("UPDATE suggestions SET neurons = ?2 WHERE id = ?1").bind(id, Math.max(budget, used)).run();
        return busy;
      }
      // Nothing spent: it doesn't count.
      if (used === 0) await unrecord();
      else await db.prepare("UPDATE suggestions SET neurons = ?2 WHERE id = ?1").bind(id, used).run();
      return "The AI didn’t answer, so these are matched on your words alone.";
    },
  };
}

const clip = (text) => (text == null ? null : String(text).replace(/\s+/g, " ").trim().slice(0, 500));

/**
 * Tells the owner when the 6am run couldn't be started, e.g.
 * the GitHub token has expired. GitHub's own schedule still runs it later.
 */
export async function alertIfNotStarted(env, result) {
  if (result.started || result.reason === "not set up" || !canSend(env, "owner")) return;
  const owner = await env.DB.prepare("SELECT email FROM people WHERE is_owner = 1 AND active = 1 LIMIT 1").first();
  if (!owner) return;
  await send(env, "owner", {
    to: owner.email,
    subject: "Trackr: the 6am run didn't start",
    text: `Cloudflare couldn't start today's daily run (${result.reason}). GitHub's backup schedule will still send the emails, just later.\n\nIf it says 401 or 403, the DISPATCH_TOKEN has expired or lost access: make a new fine-grained token (Actions: read and write) and update the DISPATCH_TOKEN secret, then run "Deploy tracker website".\n`,
  }).catch((err) => console.error("dispatch alert", err));
}

/**
 * One scheduler firing, recorded: at 05:45 London it starts the daily run;
 * at 06:15 it starts it again if today's morning emails haven't gone out
 * (the 05:45 start failed, GitHub dropped or stuck the run, or it died
 * before emailing). A second run that day can't email twice: the watcher
 * skips a day that's already done, and the emails are claimed once a day
 * (morning_emails). At a quarter past, three times each weekday, it has the
 * listings read again (refreshListings).
 */
export async function onSchedule(env, date) {
  await checkSite(env, date);
  if (isWatchTime(date)) return null;
  if (isLondonAlarmTime(date)) return alarmIfNoEmails(env, date);
  if (isLondonEveningTime(date)) return remindForTomorrow(env, date);
  if (isRefreshTime(date)) return refreshListings(env, date);
  const runTime = isLondonRunTime(date);
  const retryTime = !runTime && isLondonRetryTime(date);
  let result = null;
  let reason = runTime ? null : "not the run time";
  if (runTime || (retryTime && !(await morningEmailsSent(env, londonDate(date))))) {
    result = await startDailyRun(env).catch((err) => ({ started: false, reason: `couldn't reach GitHub: ${err.message}` }));
    if (retryTime && result.started) result.reason = "retry: no morning emails by 06:15";
  } else if (retryTime) {
    reason = "morning emails already sent";
  }
  await env.DB?.prepare("INSERT INTO cron_runs (at, london_hour, started, reason) VALUES (?1, ?2, ?3, ?4)")
    .bind(date.toISOString(), londonHour(date), result ? (result.started ? 1 : 0) : null, result?.reason ?? reason)
    .run()
    .catch((err) => console.error("cron_runs", err));
  if (result) await alertIfNotStarted(env, result).catch((err) => console.error("dispatch alert", err));
  return result;
}

/** The last 20 scheduler firings, newest first. */
/**
 * A test of the email providers, from "Test the website's emails" in GitHub
 * Actions: { route: "resend" | "brevo" | "ses" | "smtp" | "overflow" }. "overflow"
 * has Resend act full for the day, so Brevo has to send it. "ses" works
 * before SES_ENABLED is on. It goes to the owner (or `to`), looks like a
 * sign-in email but links to the front page, and isn't counted against the
 * day's sign-ups. Answers { ok, via, detail } or { ok: false, error }.
 */
const TEST_ROUTES = {
  resend: { label: "through Resend, the usual way", options: { only: "resend" } },
  brevo: { label: "through Brevo, the first backup", options: { only: "brevo" } },
  ses: { label: "through Amazon SES", options: { only: "ses" } },
  smtp: { label: "through the iCloud+ mailbox, the last backup", options: { only: "smtp" } },
  overflow: { label: "Resend full for the day, so the next provider sent it", options: { pretendFull: "resend" } },
};

async function testEmail(db, env, url, { route, to } = {}) {
  const test = TEST_ROUTES[route];
  if (!test) throw new HttpError(400, `route must be one of: ${Object.keys(TEST_ROUTES).join(", ")}`);
  let address = typeof to === "string" ? to.trim().toLowerCase() : "";
  if (address && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address)) throw new HttpError(400, "to must be an email address");
  if (!address) address = (await db.prepare("SELECT email FROM people WHERE is_owner = 1 AND active = 1 LIMIT 1").first())?.email ?? "";
  if (!address) throw new HttpError(400, "No owner to send it to: give an address in to");
  const email = linkEmail(`${url.origin}/`, null);
  const note = `A test of the website's sign-in emails: ${test.label}. The button only opens the front page.`;
  const message = {
    to: address,
    subject: `[Test] Your Ahmad's Trackr link (${route})`,
    text: `${note}\n\n${email.text}`,
    html: email.html.replace(/(<body[^>]*>)/, `$1<p style="margin:0 auto 12px;max-width:560px;font-size:13px;color:#5d616b;">${note}</p>`),
  };
  try {
    const { via, detail } = await send(env, "auth", message, test.options);
    return { ok: true, route, to: address, via, detail };
  } catch (err) {
    return { ok: false, route, to: address, error: err.message };
  }
}

/**
 * The last two days' sign-in email requests, newest first: who, whether and
 * how it was sent, what the server said, and, for those Resend sent, what
 * became of it since (Resend's last event: "delivered", "bounced", ...).
 */
async function linkRequests(db, env) {
  const since = new Date(Date.now() - 2 * 24 * 60 * 60_000).toISOString();
  const { results } = await db
    .prepare("SELECT created_at, email, sent, via, detail FROM link_requests WHERE created_at > ?1 ORDER BY id DESC LIMIT 100")
    .bind(since)
    .all();
  const outcome = ["pending", "sent", "not sent"];
  const requests = results.map((r) => ({ at: r.created_at, email: r.email, outcome: outcome[r.sent] ?? "pending", via: r.via ?? null, detail: r.detail ?? null, delivery: null }));
  const fromResend = requests.filter((r) => r.via === "resend" && /Resend id [\w-]+/.test(r.detail ?? "")).slice(0, 30);
  if (env.RESEND_API_KEY) {
    await Promise.all(
      fromResend.map(async (r) => {
        r.delivery = await resendDelivery(env, /Resend id ([\w-]+)/.exec(r.detail)[1]);
      }),
    );
  }
  return { requests };
}

/** What became of an email Resend sent: its last event ("delivered", "bounced", ...), or why that isn't known. */
async function resendDelivery(env, id) {
  try {
    const res = await fetch(`${env.RESEND_API_URL || "https://api.resend.com"}/emails/${encodeURIComponent(id)}`, {
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "User-Agent": "ahmads-trackr" },
      signal: AbortSignal.timeout(5000),
    });
    // A "sending access" key can't read emails back; a "full access" one can.
    if (res.status === 401 || res.status === 403) return "unknown (the Resend key can only send)";
    if (!res.ok) return `unknown (Resend ${res.status})`;
    return (await res.json()).last_event ?? "unknown";
  } catch (err) {
    return `unknown (${err.message})`;
  }
}

async function cronRuns(db) {
  const { results } = await db.prepare("SELECT at, london_hour, started, reason FROM cron_runs ORDER BY id DESC LIMIT 20").all();
  return { runs: results.map((r) => ({ at: r.at, londonHour: r.london_hour, started: r.started === null ? null : r.started === 1, reason: r.reason })) };
}

function londonHour(date) {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "numeric", hourCycle: "h23" }).format(date));
}

function londonMinute(date) {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", minute: "numeric" }).format(date));
}

function londonDate(date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

/** True at 05:30-05:59 in London: when the daily run starts (the 05:45 cron). */
export function isLondonRunTime(date) {
  return londonHour(date) === 5 && londonMinute(date) >= 30;
}

/** The hourly cron (quarter past, 05:15 to 23:15 UTC), at the hours that have a job of their own besides checkSite. */
const JOB_HOURS = [5, 6, 7];
const REFRESH_HOURS = [10, 13, 16];
const isQuarterPast = (date) => date.getUTCMinutes() >= 10 && date.getUTCMinutes() < 30;

/** True at 10:15, 13:15 and 16:15 UTC on a weekday (an hour later in London in summer). */
export function isRefreshTime(date) {
  return REFRESH_HOURS.includes(date.getUTCHours()) && isQuarterPast(date) && ![0, 6].includes(date.getUTCDay());
}

/** True when the hourly cron has nothing to do but check the site. */
export function isWatchTime(date) {
  return isQuarterPast(date) && ![...JOB_HOURS, ...REFRESH_HOURS].includes(date.getUTCHours());
}

const DOWN_RETRY_MS = 20_000;
/**
 * At every firing: can the site read its database? On 23 December 2026 the
 * day's free allowance ran out at 9pm, and nobody knew until the owner opened
 * their tracker. If it can't, twice, 20 seconds apart, the owner is emailed
 * once that day, at an address kept outside the database, and GitHub runs the
 * live site checks, which open an issue and close it when the site is back.
 * One small row is read. Never throws: the firing's own job goes on.
 */
export async function checkSite(env, date, { retryMs = DOWN_RETRY_MS } = {}) {
  if (!env.DB) return null;
  const trouble = () => env.DB.prepare("SELECT data FROM snapshot WHERE part = 0").first().then(() => null, (err) => String(err?.message ?? err));
  let why = await trouble();
  if (!why) return null;
  await new Promise((resolve) => setTimeout(resolve, retryMs));
  why = await trouble();
  if (!why) return null;
  console.error("The site can't read its database:", why);
  // Said once a day. If the note can't be kept, it's said again next hour: better than not at all.
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const note = new Request(`https://${env.MAIL_DOMAIN || "ahmadstrackr.me"}/_down?day=${londonDate(date)}`);
  if (cache && (await cache.match(note).catch(() => null))) return { why, told: false };
  const checks = await startWorkflow(env, "smoke.yml").catch((err) => ({ started: false, reason: err.message }));
  let told = false;
  if (env.OWNER_EMAIL && canSend(env, "owner")) {
    const allowance = /limit/i.test(why);
    await send(env, "owner", {
      to: env.OWNER_EMAIL,
      subject: "Trackr: the site is down",
      text: `The site can't read its database, so trackers, sign-ups and some pages aren't working. Most pages show their last good copy.

${allowance ? "Cloudflare's free allowance for the day has run out. It comes back at midnight UTC (1am in summer), and the site with it. To get it back sooner, upgrade to the paid Workers plan in Cloudflare's dashboard." : "It may come back by itself. If it doesn't, check Cloudflare's status page and the database (D1) in its dashboard."}

What Cloudflare said: ${why}

You'll get this once today.
`,
    }).then(
      () => (told = true),
      (err) => console.error("down alarm", err),
    );
  }
  if (cache && (told || checks.started)) await cache.put(note, new Response("told", { headers: { "Cache-Control": "public, max-age=86400" } })).catch(() => {});
  return { why, told, checks: checks.started };
}

/**
 * Has GitHub read every source again and update the site, emailing nobody
 * (.github/workflows/refresh-listings.yml), so a programme that opens at
 * 9am is here by lunchtime, not tomorrow. One that doesn't start is only
 * recorded: the next is in a few hours, and the morning run follows.
 */
async function refreshListings(env, date) {
  const result = await startWorkflow(env, "refresh-listings.yml").catch((err) => ({ started: false, reason: `couldn't reach GitHub: ${err.message}` }));
  return recordFiring(env, date, result.started ? "listings refresh started" : `listings refresh didn't start: ${result.reason}`);
}

/** 18:00 London: the evening reminders for tomorrow (site/src/reminders.js), recorded like any firing. */
export async function remindForTomorrow(env, date) {
  const origin = `https://${env.MAIL_DOMAIN || "ahmadstrackr.me"}`;
  const r = await eveningReminders(env, date, origin).catch((err) => ({ reason: `failed: ${err.message}` }));
  const reason = r.reason ?? `evening reminders: ${r.sent} sent${r.failed ? `, ${r.failed} failed` : ""} (${r.people} with something tomorrow, or that opened today)`;
  return recordFiring(env, date, reason);
}

/** Notes what a firing that wasn't for the daily run did, in cron_runs. */
async function recordFiring(env, date, reason) {
  await env.DB?.prepare("INSERT INTO cron_runs (at, london_hour, started, reason) VALUES (?1, ?2, NULL, ?3)")
    .bind(date.toISOString(), londonHour(date), reason)
    .run()
    .catch((err) => console.error("cron_runs", err));
  return null;
}

/** True at 07:00-07:29 in London: when the scheduler tells the owner if there are still no emails (the 07:15 cron). */
export function isLondonAlarmTime(date) {
  return londonHour(date) === 7 && londonMinute(date) < 30;
}

/**
 * 07:15 London: if today's morning emails still haven't gone out (the run
 * and its retry both failed or never started), the owner is told, with what
 * the scheduler tried today, so it doesn't go unnoticed. Recorded like any firing.
 */
export async function alarmIfNoEmails(env, date) {
  const day = londonDate(date);
  const sent = await morningEmailsSent(env, day);
  let reason = sent ? "alarm: morning emails sent" : "alarm: no morning emails by 07:15";
  if (!sent && canSend(env, "owner")) {
    const owner = await env.DB.prepare("SELECT email FROM people WHERE is_owner = 1 AND active = 1 LIMIT 1").first().catch(() => null);
    if (owner) {
      const { results = [] } = await env.DB.prepare("SELECT at, started, reason FROM cron_runs WHERE at >= ?1 ORDER BY at")
        .bind(new Date(date.getTime() - 3 * 60 * 60_000).toISOString())
        .all()
        .catch(() => ({}));
      const tried = results.map((r) => `  ${r.at.slice(11, 16)} UTC: ${r.started === 1 ? "started the run" : r.started === 0 ? "couldn't start the run" : "checked"} (${r.reason ?? "no reason given"})`);
      const runs = env.GITHUB_REPO ? `https://github.com/${env.GITHUB_REPO}/actions/workflows/spring-week-check.yml` : "GitHub Actions";
      await send(env, "owner", {
        to: owner.email,
        subject: "Trackr: no morning emails by 07:15",
        text: `Today's morning emails haven't gone out. What the scheduler did this morning:
${tried.join("\n") || "  nothing recorded"}

The run's log is in ${runs}. If it was turned away (billing, a token, GitHub down), run "First-year opportunity watcher" there by hand once it's fixed; it won't email anyone twice.
`,
      })
        .then(() => (reason += ", owner told"))
        .catch((err) => console.error("email alarm", err));
    }
  }
  return recordFiring(env, date, reason);
}

/** True at 06:00-06:29 in London: when the scheduler checks the emails went out (the 06:15 cron). */
export function isLondonRetryTime(date) {
  return londonHour(date) === 6 && londonMinute(date) < 30;
}

/** Whether today's morning emails have been claimed by a run (it errs towards yes, so a database hiccup can't start a second run). */
async function morningEmailsSent(env, day) {
  if (!env.DB) return true;
  try {
    return Boolean(await env.DB.prepare("SELECT 1 AS sent FROM morning_emails WHERE day = ?1").bind(day).first());
  } catch (err) {
    console.error("morning_emails", err);
    return true;
  }
}

/** Asks GitHub to run the daily watcher now (the scheduled trigger). */
export function startDailyRun(env) {
  return startWorkflow(env, "spring-week-check.yml");
}

async function startWorkflow(env, workflow) {
  if (!env.DISPATCH_TOKEN || !env.GITHUB_REPO) return { started: false, reason: "not set up" };
  const res = await fetch(
    `${env.GITHUB_API_URL || "https://api.github.com"}/repos/${env.GITHUB_REPO}/actions/workflows/${workflow}/dispatches`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.DISPATCH_TOKEN}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
        "User-Agent": "ahmads-trackr",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      body: JSON.stringify({ ref: "main" }),
    },
  );
  if (!res.ok) {
    console.error("GitHub dispatch", res.status, await res.text());
    return { started: false, reason: `GitHub ${res.status}` };
  }
  return { started: true };
}

/** { on: true|false } - the daily emails (the tracker itself keeps working). */
async function setEmails(db, me, { on }) {
  if (typeof on !== "boolean") throw new HttpError(400, "Expected { on: true or false }");
  await turnEmailsOff(db, me.id, "settings", on);
  return { emailsOn: on };
}

/**
 * How emails get turned off, for the stats page: the Unsubscribe button in a
 * mail app, the unsubscribe page, the link at the bottom of an email (which
 * opens the tracker and asks), or Settings.
 */
const OFF_VIAS = ["mail app button", "unsubscribe page", "email link", "settings", "setup"];

/** Emails off (or back on, with on = true), noting when and how they went off. */
async function turnEmailsOff(db, id, via, on = false) {
  await db
    .prepare(
      `UPDATE people SET
         emails_off_at = CASE WHEN ?2 = 1 AND emails_off = 0 THEN ?3 ELSE emails_off_at END,
         emails_off_via = CASE WHEN ?2 = 1 AND emails_off = 0 THEN ?4 ELSE emails_off_via END,
         emails_off = ?2
       WHERE id = ?1`,
    )
    .bind(id, on ? 0 : 1, new Date().toISOString(), via)
    .run();
}

// ------------------------------------------------------------------- public

// The open listings, which nearly every page, tracker and calendar feed
// shows, are kept three ways so that showing them costs little database
// time and little CPU (the free plan allows 5 million rows read a day and
// 10ms of CPU a request; parsing and re-writing ~1MB of listings takes
// more than that):
//
// 1. Saved ready-made in the snapshot table whenever they change (the daily
//    upload, merges, retirements): row 0 holds { v, made (a stamp new each
//    time), statuses, firstUpload, lastChecked, companies (every company
//    ever listed) }, the rest the listings' JSON text, up to 400,000 characters a row (D1
//    allows 2MB a row). Reading them is a handful of rows.
// 2. Held in each Worker's memory, as text (pasted into responses as it
//    is) and, only when a page needs it, parsed, along with what's been made
//    from them (page bodies, the firms). Every 5 minutes the Worker checks
//    row 0's stamp, and keeps all that unless the listings have changed.
// 3. Whole public pages kept in Cloudflare's cache (edgeCached), filed
//    under row 0's stamp, so most visits and crawls don't run any of this
//    and a new snapshot is never hidden behind an old page.
const SNAPSHOT_PART = 400_000;
// 4: row 0 also has lastChecked, when the listings were last uploaded (the morning update).
// 5: and companies, so a firm page never reads every listing there has ever been to find them.
const SNAPSHOT_VERSION = 5;
const MEMO_MS = 5 * 60_000;
const memos = new WeakMap();
// The latest stamp each Worker has seen, for a Worker that has no listings in memory.
const stamps = new WeakMap();

/** A listings row as the JSON text of the listing the app gets (no parsing): its data plus key, firstSeen and active. */
export function listingText(row) {
  const extra = `"key":${JSON.stringify(row.key)},"firstSeen":${JSON.stringify(row.first_seen)},"lastSeen":${JSON.stringify(row.last_seen ?? null)},"active":${row.active === 1}`;
  const data = String(row.data).trim();
  return data === "{}" ? `{${extra}}` : `${data.slice(0, -1)},${extra}}`;
}

/** Every company listed before now: carried on from the last snapshot, and read from the listings themselves only when it hasn't got them. */
async function companiesBefore(db, row0) {
  try {
    const { v, companies } = JSON.parse(row0);
    if (v === SNAPSHOT_VERSION && Array.isArray(companies)) return companies;
  } catch {
    // None yet, or an older one.
  }
  const { results } = await db.prepare("SELECT DISTINCT json_extract(data, '$.company') AS company FROM listings WHERE json_valid(data)").all();
  return results.map((row) => row.company);
}

async function writeSnapshot(db) {
  // The first and last dates, asked for apart, are one row each of their indexes; together they'd read the whole table.
  const [rows, first, last, before] = await Promise.all([
    db.prepare("SELECT key, data, first_seen, last_seen, active, CASE WHEN json_valid(data) THEN json_extract(data, '$.company') END AS company FROM listings WHERE active = 1").all(),
    db.prepare("SELECT MIN(first_seen) AS at FROM listings").first(),
    db.prepare("SELECT MAX(last_seen) AS checked FROM listings").first(),
    db.prepare("SELECT data FROM snapshot WHERE part = 0").first(),
  ]);
  const companies = [...new Set([...(await companiesBefore(db, before?.data)), ...rows.results.map((row) => row.company)])].filter((c) => typeof c === "string");
  const meta = { v: SNAPSHOT_VERSION, made: crypto.randomUUID(), statuses: STATUSES, firstUpload: first?.at ?? null, lastChecked: last?.checked ?? null, companies };
  const text = `[${rows.results.map(listingText).join(",")}]`;
  const parts = [];
  for (let at = 0; at < text.length; ) {
    let end = Math.min(at + SNAPSHOT_PART, text.length);
    // Never split an emoji's two halves between rows.
    const code = text.charCodeAt(end - 1);
    if (end < text.length && code >= 0xd800 && code <= 0xdbff) end--;
    parts.push(text.slice(at, end));
    at = end;
  }
  await db.batch([
    db.prepare("DELETE FROM snapshot"),
    db.prepare("INSERT INTO snapshot (part, data) VALUES (0, ?1)").bind(JSON.stringify(meta)),
    ...parts.map((part, i) => db.prepare("INSERT INTO snapshot (part, data) VALUES (?1, ?2)").bind(i + 1, part)),
  ]);
  const memo = { at: Date.now(), meta, text, parsed: null };
  memos.set(db, memo);
  stamps.set(db, { at: memo.at, made: meta.made });
  return memo;
}

/** The open listings as { meta, text } (and `parsed`, filled in by openListings): from memory, else the snapshot. */
async function openListingsText(db) {
  const held = memos.get(db);
  if (held && Date.now() - held.at < MEMO_MS) return held;
  // Still the same listings (row 0's stamp): keep everything made from them.
  if (held?.meta.made && (await snapshotStamp(db)) === held.meta.made) {
    held.at = Date.now();
    return held;
  }
  const { results } = await db.prepare("SELECT part, data FROM snapshot ORDER BY part").all();
  let meta = null;
  try {
    meta = results[0]?.part === 0 ? JSON.parse(results[0].data) : null;
  } catch {
    // An older snapshot (one block of JSON): made again below.
  }
  if (meta?.v !== SNAPSHOT_VERSION) return writeSnapshot(db);
  const memo = { at: Date.now(), meta, text: results.slice(1).map((r) => r.data).join(""), parsed: null };
  memos.set(db, memo);
  return memo;
}

/** The current snapshot's stamp (null if there's none yet): from memory if checked in the last 5 minutes, else row 0 alone. */
async function snapshotStamp(db) {
  const held = memos.get(db);
  if (held && Date.now() - held.at < MEMO_MS) return held.meta.made;
  const seen = stamps.get(db);
  if (seen && Date.now() - seen.at < MEMO_MS) return seen.made;
  const row = await db.prepare("SELECT data FROM snapshot WHERE part = 0").first();
  const made = row ? stampOf(row.data) : null;
  stamps.set(db, { at: Date.now(), made });
  return made;
}

/** Row 0's stamp, without trusting it to be JSON. */
function stampOf(text) {
  try {
    return JSON.parse(text).made ?? null;
  } catch {
    return null;
  }
}

/** The open listings parsed ({ statuses, firstUpload, listings }), for pages that work with them. Shared: don't change it. */
async function openListings(db) {
  const memo = await openListingsText(db);
  memo.parsed ??= { statuses: memo.meta.statuses, firstUpload: memo.meta.firstUpload, lastChecked: memo.meta.lastChecked ?? null, listings: JSON.parse(memo.text) };
  return memo.parsed;
}

/** What /api/demo returns, as text: the open listings pasted in as they are. */
async function demoText(db) {
  const memo = await openListingsText(db);
  memo.demo ??= `{"statuses":${JSON.stringify(memo.meta.statuses)},"firstUpload":${JSON.stringify(memo.meta.firstUpload)},"lastChecked":${JSON.stringify(memo.meta.lastChecked ?? null)},"listings":${memo.text}}`;
  return memo.demo;
}

/** Waits for a change to the listings, then saves the new snapshot. */
async function forgetting(url, db, change) {
  const result = await change;
  await writeSnapshot(db);
  return result;
}

/**
 * A public page (the same for everyone) from Cloudflare's cache, else made
 * and kept there for an hour. It's filed under the deployed version, the
 * snapshot's stamp and the day, so a deploy (new script names), new
 * listings or midnight (what's past) each make it afresh at once. Browsers
 * are still told what the page itself says (it's stored with the cache's
 * own lifetime and given back with the page's). A page marked no-store (made
 * without its listings) isn't kept. No cache (tests, workers.dev): made each
 * time.
 *
 * The last good copy of each is kept as well, for two days. If the database
 * can't be read (it's down, or the day's free allowance is used up), a visitor
 * gets that rather than an error: an earlier list beats none. It's filed
 * under the deployed version too, so its scripts are still there. Not for
 * calendar feeds, which are someone's own.
 */
const EDGE_TTL = 3600;
const LAST_GOOD_TTL = 2 * 86_400;
// A calendar feed also shows someone's own progress, which changes any time.
const CALENDAR_TTL = 600;
async function edgeCached(request, env, make, ttl = EDGE_TTL) {
  const cache = typeof caches !== "undefined" ? caches.default : null;
  if (!cache || request.method !== "GET" || !env.DB) return make();
  const keyUrl = new URL(request.url);
  // One copy whatever ?ref= a visit carries: it's added to the links afterwards (withCarry).
  for (const name of CARRIED) keyUrl.searchParams.delete(name);
  const lastUrl = new URL(keyUrl);
  lastUrl.searchParams.set("_edge", `${env.VERSION?.id ?? "dev"}.last`);
  const lastKey = ttl === EDGE_TTL ? new Request(lastUrl, { method: "GET" }) : null;
  /** The page as it is now, or its last good copy if it can't be made (an error, or made without its listings). */
  const madeOrLast = async () => {
    let res = null;
    let failed = null;
    try {
      res = await make();
      if (res.status < 500 && !isDegraded(res)) return res;
    } catch (err) {
      failed = err;
    }
    const last = lastKey && (await cache.match(lastKey).catch(() => null));
    if (!last && failed) throw failed;
    if (!last) return res;
    if (failed) console.error(failed);
    const old = new Response(last.body, last);
    old.headers.set("Cache-Control", "no-store"); // the next visit may find the database back
    old.headers.delete("X-Browser-Cache");
    return old;
  };
  let stamp;
  try {
    stamp = await snapshotStamp(env.DB);
  } catch (err) {
    console.error(err);
    return madeOrLast();
  }
  // The day in London too: the proof under the sign-up button says "today".
  keyUrl.searchParams.set("_edge", `${env.VERSION?.id ?? "dev"}.${stamp ?? "none"}.${today()}.${londonDay()}`);
  const key = new Request(keyUrl, { method: "GET" });
  const hit = await cache.match(key).catch(() => null);
  if (hit) {
    const res = new Response(hit.body, hit);
    res.headers.set("Cache-Control", hit.headers.get("X-Browser-Cache") ?? "public, max-age=0, must-revalidate");
    res.headers.delete("X-Browser-Cache");
    return res;
  }
  const res = await madeOrLast();
  if (res.status === 200 && !isDegraded(res)) {
    const keep = (at, seconds) => {
      const copy = new Response(res.clone().body, res);
      copy.headers.set("X-Browser-Cache", res.headers.get("Cache-Control") ?? "public, max-age=0, must-revalidate");
      copy.headers.set("Cache-Control", `public, max-age=${seconds}`);
      return cache.put(at, copy).catch(() => {});
    };
    await Promise.all([keep(key, ttl), lastKey && keep(lastKey, LAST_GOOD_TTL)]);
  }
  return res;
}

/** Made without its listings because the database couldn't be read: the page says so by asking not to be kept. */
const isDegraded = (res) => /no-store/.test(res.headers.get("Cache-Control") ?? "");

/**
 * { email, trap } - emails that address its personal link, creating a
 * tracker for anyone new. The answer never says whether the address already
 * had one. `trap` is a hidden field only bots fill in. (It used to be
 * called "website", which Safari's AutoFill fills from your contact card,
 * so real people were quietly treated as bots: a "website" is ignored now.)
 */
async function emailLink(request, env, url, { email, name, trap, from, follow }) {
  const address = String(email ?? "").trim().toLowerCase();
  const firstName = typeof name === "string" ? name.trim().slice(0, MAX_NAME) || null : null;
  if (address.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address)) throw new HttpError(400, "Enter a valid email address");
  const sent = { ok: true, message: `Check your inbox: we've emailed a link to ${address}.` };
  if (!canSend(env, "auth")) throw new HttpError(503, "Email sign-up isn't switched on yet");

  const db = env.DB;
  const ip = request.headers.get("CF-Connecting-IP") ?? "";
  const ago = (minutes) => new Date(Date.now() - minutes * 60_000).toISOString();
  const now = new Date().toISOString();
  // Record the request first, then count it with the others, so requests
  // sent at the same moment can't all slip under the limits.
  const { id: requestId } = await db
    .prepare("INSERT INTO link_requests (email, ip, created_at) VALUES (?1, ?2, ?3) RETURNING id")
    .bind(address, ip, now)
    .first();
  // Only the last day matters for the limits.
  await db.prepare("DELETE FROM link_requests WHERE created_at < ?1").bind(ago(2 * 24 * 60)).run();
  // A bot: it looks sent, but nothing goes. Recorded, so the owner can see it if a real person ever trips it.
  if (trap) {
    await db.prepare("UPDATE link_requests SET sent = 2, detail = ?2 WHERE id = ?1").bind(requestId, "Treated as a bot (the hidden field was filled in): not sent").run();
    return sent;
  }
  const [perEmail, perIp, today] = await Promise.all([
    // Sent (1), or being sent by an earlier request right now (0). Refused ones are 2.
    db.prepare("SELECT COUNT(*) AS n FROM link_requests WHERE email = ?1 AND (sent = 1 OR (sent = 0 AND id < ?3)) AND created_at > ?2").bind(address, ago(LOGIN_PER_EMAIL_MINUTES), requestId).first(),
    db.prepare("SELECT COUNT(*) AS n FROM link_requests WHERE ip = ?1 AND created_at > ?2 AND id <= ?3").bind(ip, ago(60), requestId).first(),
    db.prepare("SELECT COUNT(*) AS n FROM link_requests WHERE sent = 1 AND created_at > ?1").bind(ago(24 * 60)).first(),
  ]);
  const refuse = async (status, message, detail = message) => {
    await db.prepare("UPDATE link_requests SET sent = 2, detail = ?2 WHERE id = ?1").bind(requestId, clip(detail)).run();
    return new HttpError(status, message);
  };
  if (perIp.n > LOGIN_PER_IP_PER_HOUR) throw await refuse(429, "Too many tries. Try again in an hour.");
  // Already sent one recently: don't send another (and don't let this
  // request hold up the next one), but say where to look.
  if (perEmail.n > 0) {
    await db.prepare("UPDATE link_requests SET sent = 2, detail = ?2 WHERE id = ?1").bind(requestId, `Not sent again: one went to this address in the last ${LOGIN_PER_EMAIL_MINUTES} minutes`).run();
    return { ok: true, repeat: true, message: `We emailed a link to ${address} a moment ago. Check Junk or Spam (and Quarantine, for university email), or send it again in ${LOGIN_PER_EMAIL_MINUTES} minutes.` };
  }
  if (today.n >= Number(env.LOGIN_DAILY_LIMIT || LOGIN_DAILY_LIMIT)) {
    throw await refuse(503, "Lots of sign-ups today, so we've hit our daily email limit. Try again tomorrow.");
  }

  // Find or create their tracker. Someone switched off (e.g. removed from
  // the friends list) is switched back on, since they've asked to be in.
  await db
    .prepare(
      `INSERT INTO people (email, name, token, source, active, created_at, welcomed_at, signup_from, referred_by, email_frequency, ref_code, ref_label, ref_channel)
       VALUES (?1, ?4, ?2, 'signup', 1, ?3, ?3, ?5, (SELECT code FROM referral_links WHERE code = ?6), 'weekly', ?7, ?8, ?9)
       ON CONFLICT (email) DO UPDATE SET active = 1, name = COALESCE(name, excluded.name),
         confirmed_at = CASE WHEN active = 0 THEN NULL ELSE confirmed_at END,
         source = CASE WHEN active = 0 THEN 'signup' ELSE source END`,
    )
    // A friend's referral code counts only for someone new: signing in again doesn't move them.
    // So is the campaign code (trackr_ref_codes.json): what it is, or "unknown" with the code kept.
    .bind(address, newToken(), now, firstName, signupFrom(from), referralOf(from), ...campaignRef(from))
    .run();
  const person = await db.prepare("SELECT token, name FROM people WHERE email = ?1").bind(address).first();

  // Signed up from "Tell me when it opens" or "Remind me before it closes": the link carries the programme,
  // and opening it (which proves the address is theirs) follows it.
  const following = typeof follow === "string" && follow.length <= 200 ? await db.prepare("SELECT key FROM listings WHERE key = ?1 AND active = 1").bind(follow).first() : null;
  const link = `${url.origin}/#t=${person.token}${following ? `&follow=${encodeURIComponent(following.key)}` : ""}`;
  let how;
  try {
    how = await send(env, "auth", { to: address, ...linkEmail(link, person.name) });
  } catch (err) {
    // Refused by a provider (e.g. no such mailbox), or every provider full or down.
    if (err.rejected) throw await refuse(400, "We couldn't send to that address. Check it and try again.", err.message);
    throw await refuse(503, "We couldn't send your link right now. Try again in a few minutes.", err.message);
  }
  // How it went (and what the server said), for GET /api/admin/link-requests.
  await db.prepare("UPDATE link_requests SET sent = 1, via = ?2, detail = ?3 WHERE id = ?1").bind(requestId, how.via, clip(how.detail)).run();
  return sent;
}

/**
 * Where a new sign-up first arrived from, as sent by the page ({ ref, site,
 * page }: a ?ref= or utm_source on the link, or "share" for a share link;
 * the site that linked here; the first page seen), trimmed and kept as JSON.
 */
export function signupFrom(from) {
  if (!from || typeof from !== "object") return null;
  const clean = (v, max) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
  const out = { ref: clean(from.ref, 40), site: clean(from.site, 80), page: clean(from.page, 80) };
  return out.ref || out.site || out.page ? JSON.stringify(out) : null;
}

/** [code, label, channel] for the ?ref= a sign-up arrived with (src/refs.js), or nulls without one. */
function campaignRef(from) {
  const ref = refFor(from?.ref);
  return ref ? [ref.code, ref.label, ref.channel] : [null, null, null];
}

/**
 * Where people come from (src/refs.js): visits, sign-ups, sign-up rate and
 * paid or organic per code (trackr_ref_codes.json), friends' links,
 * everyone else by site, unknown codes, and week by week; test left out.
 */
async function refCodes(db) {
  const [signups, visits, invites] = await Promise.all([
    // Everyone who signed up on the site: with a code or not, so the report covers them all.
    db.prepare("SELECT ref_code, signup_from, created_at, confirmed_at FROM people WHERE source = 'signup' OR ref_code IS NOT NULL").all(),
    db.prepare("SELECT code, created_at FROM ref_visits").all(),
    db.prepare("SELECT code, name FROM referral_links").all(),
  ]);
  return refReport({ signups: signups.results, visits: visits.results, invites: new Map(invites.results.map((r) => [r.code, r.name])), siteLabel: (json) => sourceLabel(json) });
}

// Past this many visits in an hour, more aren't recorded (a script hammering
// the endpoint can't fill the database); a real campaign day is far below it.
const REF_VISITS_PER_HOUR = 5000;

/**
 * { code, page }: a device arriving with a ?ref= code, counted once per
 * device and code by /carry.js. Stored with the file's label and channel,
 * or "Unknown (<code>)". Always answers ok, so a refused one is silent.
 */
async function refVisit(db, { code, page } = {}) {
  const c = normCode(code);
  if (!CODE.test(c)) return { ok: true };
  const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
  const { n } = await db.prepare("SELECT COUNT(*) AS n FROM ref_visits WHERE created_at > ?1").bind(hourAgo).first();
  if (n >= REF_VISITS_PER_HOUR) return { ok: true };
  const ref = refFor(c);
  if (!ref) return { ok: true };
  const where = typeof page === "string" && page.startsWith("/") ? page.slice(0, 80) : null;
  await db
    .prepare("INSERT INTO ref_visits (code, label, channel, page, created_at) VALUES (?1, ?2, ?3, ?4, ?5)")
    .bind(ref.code, ref.label, ref.channel, where, new Date().toISOString())
    .run();
  return { ok: true };
}

/** The ?ref= a sign-up arrived with, if it could be one of the owner's referral codes. */
function referralOf(from) {
  const ref = typeof from?.ref === "string" ? from.ref.trim().toLowerCase() : "";
  return ref.length === REFERRAL_CODE_LENGTH && [...ref].every((c) => REFERRAL_ALPHABET.includes(c)) ? ref : null;
}

const SITES = [
  [/(^|\.)google\./, "Google"],
  [/(^|\.)bing\.com$/, "Bing"],
  [/(^|\.)duckduckgo\.com$/, "DuckDuckGo"],
  [/(^|\.)thestudentroom\.co\.uk$/, "The Student Room"],
  [/(^|\.)reddit\.com$/, "Reddit"],
  // The LinkedIn Android app sends its package name as the referrer.
  [/(^|\.)(linkedin\.com|lnkd\.in)$|^com\.linkedin\.android$/, "LinkedIn"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)tiktok\.com$/, "TikTok"],
  [/(^|\.)(facebook\.com|fb\.com)$/, "Facebook"],
  [/(^|\.)(t\.co|x\.com|twitter\.com)$/, "X (Twitter)"],
  [/(^|\.)whatsapp\.com$/, "WhatsApp"],
  [/(^|\.)snapchat\.com$/, "Snapchat"],
  [/(^|\.)chatgpt\.com$|(^|\.)openai\.com$/, "ChatGPT"],
];

/** The first page a sign-up saw, from what signupFrom kept. */
function landingOf(json) {
  try {
    return JSON.parse(json ?? "null")?.page ?? null;
  } catch {
    return null;
  }
}

/** A sign-up's source in a word or two, for the stats page (`referrers`: referral code to friend's name). */
export function sourceLabel(json, referrers = new Map()) {
  let from;
  try {
    from = JSON.parse(json ?? "null");
  } catch {
    from = null;
  }
  if (!from) return "Before this was recorded";
  if (from.ref) {
    if (from.ref === "share") return "A shared link";
    const friend = referrers.get(from.ref.toLowerCase());
    return friend ? `${friend}’s referral link` : `Link marked “${from.ref}”`;
  }
  if (from.site) return SITES.find(([re]) => re.test(from.site))?.[1] ?? from.site;
  // No referrer: typed in, a bookmark, or an app that doesn't pass one on (WhatsApp, iMessage, email).
  return "Direct (group chats, apps, typed in)";
}

// ------------------------------------------------------------------- admin

function requireAdmin(request, env) {
  const token = bearer(request);
  if (!env.ADMIN_TOKEN || !token || !timingSafeEqual(token, env.ADMIN_TOKEN)) throw new HttpError(401, "Not allowed");
}

/** { listings: [{ key, ... }], seenAt } - adds or refreshes listings, in one statement. */
async function upsertListings(db, { listings, seenAt, quietly = false }) {
  if (!Array.isArray(listings) || typeof seenAt !== "string") throw new HttpError(400, "Expected { listings, seenAt }");
  for (const l of listings) {
    if (typeof l?.key !== "string" || !l.key) throw new HttpError(400, "Every listing needs a key");
  }
  if (listings.length === 0) return { upserted: 0 };
  await db
    .prepare(
      `INSERT INTO listings (key, data, first_seen, last_seen, active)
       SELECT json_extract(value, '$.key'), json(value), CASE WHEN ?3 = 1 THEN COALESCE((SELECT MIN(first_seen) FROM listings), ?1) ELSE ?1 END, ?1, 1 FROM json_each(?2) WHERE true
       ON CONFLICT (key) DO UPDATE SET data = excluded.data, last_seen = excluded.last_seen, active = 1`,
    )
    .bind(seenAt, JSON.stringify(listings), quietly === true ? 1 : 0)
    .run();
  return { upserted: listings.length };
}

/** { keys, day } from a refresh: programmes open now that weren't that morning, for the 6pm email (reminders.js). */
async function openedToday(db, { keys, day } = {}) {
  if (!Array.isArray(keys) || !keys.every((k) => typeof k === "string" && k) || typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    throw new HttpError(400, 'Expected { keys: ["..."], day: "YYYY-MM-DD" }');
  }
  const { meta } = await db.prepare("UPDATE listings SET opened_on = ?2 WHERE active = 1 AND key IN (SELECT value FROM json_each(?1))").bind(JSON.stringify(keys), day).run();
  return { marked: meta?.changes ?? 0 };
}

/**
 * { seenAt, sources? } - listings not uploaded in this run have closed.
 * They're kept, but hidden unless tracked. With `sources` (the websites that
 * loaded this run, e.g. ["trackr", "higherin"]), only their listings are
 * retired, so a site that's down for a day doesn't make its listings vanish.
 * Any listing whose closing date (or, with none, event date) is before
 * `seenAt`'s day is retired too, whichever site it came from, as are
 * `keys`, listings the run found closed (a dead link, a posting taken
 * down) even if their site was only read in part.
 * `partly` names the sources read except for some boards, and what those
 * boards' keys start with: only their listings are left as they were.
 */
/**
 * { pairs: [[fromKey, toKey]] } - a listing now shown under another site's
 * copy of the same programme: everyone's progress on it moves to that copy
 * (the newer of the two wins when someone has both), so it isn't left on a
 * listing about to be marked closed.
 */
async function mergeListings(db, { pairs }) {
  if (!Array.isArray(pairs) || !pairs.every((p) => Array.isArray(p) && p.length === 2 && p.every((k) => typeof k === "string") && p[0] !== p[1])) {
    throw new HttpError(400, "Expected { pairs: [[fromKey, toKey]] }");
  }
  let moved = 0;
  for (const [from, to] of pairs) {
    const [copied] = await db.batch([
      db
        .prepare(
          `INSERT INTO progress (person_id, key, status, note, next_step, updated_at, follow)
           SELECT person_id, ?2, status, note, next_step, updated_at, follow FROM progress
           WHERE key = ?1 AND ?2 IN (SELECT key FROM listings) AND true
           ON CONFLICT (person_id, key) DO UPDATE SET
             status = excluded.status, note = excluded.note, next_step = excluded.next_step, updated_at = excluded.updated_at
           WHERE excluded.updated_at > progress.updated_at`,
        )
        .bind(from, to),
      // Following either copy means following the one kept, whichever row was newer.
      db
        .prepare(
          `UPDATE progress SET follow = 1
           WHERE key = ?2 AND ?2 IN (SELECT key FROM listings)
             AND person_id IN (SELECT person_id FROM progress WHERE key = ?1 AND follow = 1)`,
        )
        .bind(from, to),
      db.prepare("DELETE FROM progress WHERE key = ?1 AND ?2 IN (SELECT key FROM listings)").bind(from, to),
      // The dates each stage was reached, for those who share them; a stage noted on both keeps the kept one's.
      db.prepare("UPDATE OR IGNORE stage_dates SET key = ?2 WHERE key = ?1 AND ?2 IN (SELECT key FROM listings)").bind(from, to),
      db.prepare("DELETE FROM stage_dates WHERE key = ?1 AND ?2 IN (SELECT key FROM listings)").bind(from, to),
    ]);
    moved += copied.meta?.changes ?? 0;
  }
  return { moved };
}

/**
 * { day: "YYYY-MM-DD", action: "claim" | "release" } - the morning run
 * claims the day before emailing anyone: { claimed: true } the first time,
 * false if a run already has, so a second run that day sends nothing. A run
 * that couldn't send any email releases the day for the next run to retry.
 * `at`: when the run asked, the same each time it asks again, so one whose
 * first answer got lost is still told the day is its own.
 */
async function morningEmails(db, { day, action, at } = {}) {
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day) || (action !== "claim" && action !== "release")) {
    throw new HttpError(400, 'Expected { day: "YYYY-MM-DD", action: "claim" | "release" }');
  }
  if (action === "release") {
    const { meta } = await db.prepare("DELETE FROM morning_emails WHERE day = ?1").bind(day).run();
    return { released: (meta?.changes ?? 0) === 1 };
  }
  const mine = typeof at === "string" && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(at) ? at : null;
  const { meta } = await db.prepare("INSERT INTO morning_emails (day, claimed_at) VALUES (?1, ?2) ON CONFLICT (day) DO NOTHING").bind(day, mine ?? new Date().toISOString()).run();
  if ((meta?.changes ?? 0) === 1) return { claimed: true };
  const held = mine && (await db.prepare("SELECT claimed_at FROM morning_emails WHERE day = ?1").bind(day).first());
  return { claimed: !!held && held.claimed_at === mine };
}

/**
 * { update, person, action } from the one-off email about what's new
 * (src/update-email.js): "claim" records that this person is being sent it,
 * and says no if they have been; "release" is for one that couldn't be sent.
 */
async function updateEmail(db, { update, person, action } = {}) {
  if (typeof update !== "string" || !/^\d{4}-\d{2}-[a-z0-9-]{1,40}$/.test(update) || !Number.isInteger(person) || (action !== "claim" && action !== "release")) {
    throw new HttpError(400, 'Expected { update: "YYYY-MM-name", person: id, action: "claim" | "release" }');
  }
  if (action === "release") {
    const { meta } = await db.prepare("DELETE FROM update_emails WHERE update_id = ?1 AND person_id = ?2").bind(update, person).run();
    return { released: (meta?.changes ?? 0) === 1 };
  }
  const { meta } = await db.prepare("INSERT INTO update_emails (update_id, person_id, sent_at) VALUES (?1, ?2, ?3) ON CONFLICT DO NOTHING").bind(update, person, new Date().toISOString()).run();
  return { claimed: (meta?.changes ?? 0) === 1 };
}

/**
 * { sources: [{ name, status, listed, note? }] } from the daily run: how each
 * source fared today (status "ok", "partial", "empty" or "failed"). Kept per
 * London day, the latest run's winning; the owner's Stats tab shows it.
 */
const HEALTH = ["ok", "partial", "empty", "failed"];
async function saveRunHealth(db, { sources }) {
  if (!Array.isArray(sources) || !sources.every((s) => s && typeof s.name === "string" && HEALTH.includes(s.status))) {
    throw new HttpError(400, `Expected { sources: [{ name, status }] }, status one of ${HEALTH.join(", ")}`);
  }
  const clean = sources.slice(0, 50).map((s) => ({ name: s.name.slice(0, 80), status: s.status, listed: Number.isFinite(s.listed) ? s.listed : null, note: typeof s.note === "string" ? s.note.slice(0, 300) : null }));
  const now = new Date();
  await db.prepare("INSERT INTO run_health (day, at, sources) VALUES (?1, ?2, ?3) ON CONFLICT (day) DO UPDATE SET at = ?2, sources = ?3")
    .bind(londonDate(now), now.toISOString(), JSON.stringify(clean))
    .run();
  return { saved: clean.length };
}

async function retireListings(db, { seenAt, sources, keys, partly = {} }) {
  if (typeof seenAt !== "string") throw new HttpError(400, "Expected { seenAt }");
  if (sources !== undefined && (!Array.isArray(sources) || !sources.every((s) => typeof s === "string"))) {
    throw new HttpError(400, "Expected sources to be a list of names");
  }
  if (keys !== undefined && (!Array.isArray(keys) || !keys.every((k) => typeof k === "string"))) {
    throw new HttpError(400, "Expected keys to be a list of listing keys");
  }
  // Sources read except for some parts: { source: [key prefixes not checked] }.
  if (!partly || typeof partly !== "object" || Array.isArray(partly) || !Object.values(partly).every((p) => Array.isArray(p) && p.every((k) => typeof k === "string" && k))) {
    throw new HttpError(400, "Expected partly to be { source: [key prefixes] }");
  }
  const result = await db
    .prepare(
      `UPDATE listings SET active = 0 WHERE active = 1 AND (
         (last_seen < ?1 AND (?2 IS NULL OR substr(key, 1, instr(key, ':') - 1) IN (SELECT value FROM json_each(?2))))
         -- Read except for some boards: what's missing has closed, unless it's on
         -- one of those. (listings.key: json_each has a key of its own.)
         OR (last_seen < ?1 AND substr(key, 1, instr(key, ':') - 1) IN (SELECT value FROM json_each(?4))
             AND NOT EXISTS (SELECT 1 FROM json_each(?5) AS part WHERE substr(listings.key, 1, length(part.value)) = part.value))
         -- Closed, or the event has happened, whichever site it's from (even one that didn't load today).
         OR COALESCE(json_extract(data, '$.deadline'), json_extract(data, '$.eventDate')) < substr(?1, 1, 10)
         -- Found closed this run: a dead link, or a posting the job board says has gone.
         OR key IN (SELECT value FROM json_each(?3)))`,
    )
    .bind(seenAt, sources === undefined ? null : JSON.stringify(sources), JSON.stringify(keys ?? []), JSON.stringify(Object.keys(partly)), JSON.stringify(Object.values(partly).flat()))
    .run();
  return { retired: result.meta?.changes ?? 0 };
}

/**
 * { people: [{ email, name?, owner? }] } - adds anyone new (with a fresh
 * link), updates names, and deactivates anyone no longer listed (their
 * progress is kept, in case they're added back). Returns everyone.
 */
async function syncPeople(db, { people }) {
  if (!Array.isArray(people)) throw new HttpError(400, "Expected { people }");
  const rows = people.map((p) => {
    const email = String(p?.email ?? "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, "Invalid email");
    return { email, name: p.name ? String(p.name).slice(0, 100) : null, owner: p.owner ? 1 : 0, token: newToken() };
  });
  const now = new Date().toISOString();
  const list = JSON.stringify(rows);
  await db.batch([
    db
      .prepare(
        `INSERT INTO people (email, name, token, is_owner, active, created_at, confirmed_at)
         SELECT json_extract(value, '$.email'), json_extract(value, '$.name'), json_extract(value, '$.token'),
                json_extract(value, '$.owner'), 1, ?2, ?2
         FROM json_each(?1) WHERE true
         ON CONFLICT (email) DO UPDATE SET
           name = COALESCE(name, excluded.name), is_owner = excluded.is_owner, active = 1,
           confirmed_at = COALESCE(confirmed_at, excluded.confirmed_at)`,
      )
      .bind(list, now),
    db
      .prepare(
        "UPDATE people SET active = 0 WHERE source = 'config' AND email NOT IN (SELECT json_extract(value, '$.email') FROM json_each(?1))",
      )
      .bind(list),
  ]);
  return allPeople(db);
}

/** { firstUpload, firstSeen: { key: ISO time } } for open listings: what's new this week, for weekly emails. */
async function firstSeen(db) {
  const [rows, first] = await Promise.all([
    db.prepare("SELECT key, first_seen FROM listings WHERE active = 1").all(),
    db.prepare("SELECT MIN(first_seen) AS at FROM listings").first(),
  ]);
  return { firstUpload: first?.at ?? null, firstSeen: Object.fromEntries(rows.results.map((r) => [r.key, r.first_seen])) };
}

/** { key: { company, title, url } } for every listing someone has progress on, open or closed: for reminders. */
async function trackedListings(db) {
  const rows = await db.prepare("SELECT key, data FROM listings WHERE key IN (SELECT DISTINCT key FROM progress)").all();
  return Object.fromEntries(
    rows.results.map((r) => {
      const { company, title, url } = JSON.parse(r.data);
      return [r.key, { company, title, url }];
    }),
  );
}

/** index.html with this page's listings filled in; as it is if the database can't be read. */
async function appPage(env, url, request, page) {
  const asset = await env.ASSETS.fetch(new Request(new URL("/", url), request));
  if (!asset.ok || !(asset.headers.get("Content-Type") ?? "").includes("text/html")) return asset;
  const html = await asset.text();
  const headers = new Headers(asset.headers);
  headers.delete("Content-Length");
  headers.delete("ETag");
  headers.set("Cache-Control", "public, max-age=0, must-revalidate");
  let body = html;
  try {
    const data = await openListings(env.DB);
    const memo = await openListingsText(env.DB);
    // The listings for the page's script, packed and escaped once and kept, and the page body kept for the day.
    memo.boot ??= bootText(data);
    memo.pages ??= {};
    body = renderPage(html, page, data, url.origin, memo.boot, memo.pages);
  } catch (err) {
    console.error(err);
    headers.set("Cache-Control", "no-store");
  }
  return new Response(request.method === "HEAD" ? null : body, { status: 200, headers });
}

let kit = null; // the night and the letters the pictures are drawn from, kept while this Worker lives

/** A page drawn inside faq.html's header and footer, like the firm pages: `draw(firms)` gives what inTemplate needs. */
async function framedPage(env, url, request, draw) {
  const asset = await env.ASSETS.fetch(new Request(new URL("/faq", url), request));
  if (!asset.ok) return asset;
  const html = await asset.text();
  const { firms } = await firmsToday(env.DB);
  const headers = new Headers(asset.headers);
  headers.delete("Content-Length");
  headers.delete("ETag");
  headers.set("Content-Type", "text/html; charset=utf-8");
  headers.set("Cache-Control", "public, max-age=0, must-revalidate");
  const page = inTemplate(html, { script: "/firms.js", ...draw(firms) });
  return new Response(request.method === "HEAD" ? null : page, { status: 200, headers });
}

/** The link's picture for a page of days (card.js drawDays): the day's own, so a new address each day. */
const daysPicture = (url, slug, name, what = "a tower for each day, a floor for each programme that closes on it") => ({ url: `${url.origin}/card/${slug}.png?v=${londonDay().replace(/-/g, "")}`, width: CARD_W, height: CARD_H, alt: `${name}: ${what}.` });

/** /closing: what closes in the next few weeks. */
const closingPage = (env, url, request) =>
  framedPage(env, url, request, (firms) => ({ ...closingMeta(firms), url: `${url.origin}/closing`, body: closingBody(firms), image: daysPicture(url, "closing", closingCard(firms).name) }));

/** /opening: what usually opens next. */
const openingPage = (env, url, request) =>
  framedPage(env, url, request, (firms) => ({ ...openingMeta(firms), url: `${url.origin}/opening`, body: openingBody(firms), image: daysPicture(url, "opening", openingCard(firms).name, "a tower for each week, a dark floor for each programme likely to open in it") }));

/** /spring-weeks and the others in lists.js. */
const listPage = (env, url, request, list) =>
  framedPage(env, url, request, (firms) => ({
    ...listMeta(list, firms),
    url: `${url.origin}/${list.slug}`,
    body: listBody(list, firms),
    ld: listCrumbs(list, url.origin),
    image: daysPicture(url, list.slug, `${list.name}, ${closingCard(narrowed(list, firms)).name}`),
  }));

/** /card/<slug>.png: a firm's tower as it is today. If it can't be drawn, the site's own preview picture. */
async function firmPicture(env, url, slug) {
  const { firms } = await firmsToday(env.DB);
  // /card/closing.png: the days' towers, for /closing, and /card/opening.png the weeks', for /opening. (No firm is called either; one would still have its page.)
  const list = listAt(`/${slug}`);
  const days = slug === "closing" || slug === "opening" ? firms : list ? narrowed(list, firms) : null;
  const firm = firms.get(slug);
  if (!days && !hasPage(firm)) return new Response("Not found", { status: 404 });
  try {
    kit ??= Promise.all(["base", "type"].map(async (name) => {
      const res = await env.ASSETS.fetch(new Request(new URL(`/card/${name}.bin`, url)));
      if (!res.ok) throw new Error(`/card/${name}.bin: ${res.status}`);
      return res.arrayBuffer();
    })).then(([base, type]) => cardKit(base, type));
    const { palette, ...rest } = await kit;
    const towers = days && (slug === "opening" ? openingCard(days) : closingCard(days));
    const body = png(days ? drawDays(rest, list ? { ...towers, name: list.name, line: towers.name } : towers) : drawCard(rest, firmCard(firm)), palette);
    return new Response(body, { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=3600" } });
  } catch (err) {
    kit = null;
    console.error(err);
    return new Response(null, { status: 302, headers: { Location: "/og.png", "Cache-Control": "no-store" } });
  }
}

/**
 * /firms and /firms/<slug>: drawn inside faq.html's header and footer. Another
 * spelling of a firm's name ("jpmc") is sent on to its page; a firm with no
 * page gets the 404 page.
 */
async function firmPage(env, url, request, slug) {
  const asset = await env.ASSETS.fetch(new Request(new URL("/faq", url), request));
  if (!asset.ok) return asset;
  const html = await asset.text();
  // Grouped by firm once and kept with the listings in memory (until midnight, when what's past changes).
  const { firms, aliases } = await firmsToday(env.DB);
  if (slug && !firms.has(slug) && aliases.has(slug)) {
    const next = new URL(`/firms/${aliases.get(slug)}`, url);
    next.search = url.search;
    return Response.redirect(next.toString(), 301);
  }
  const firm = slug ? firms.get(slug) : null;
  if (slug && !hasPage(firm)) return notFoundPage(env, url);
  const sharedKey = url.searchParams.get("l");
  const page = firm
    ? { ...firmMeta(firm, { sharedKey }), url: `${url.origin}/firms/${firm.slug}`, body: firmBody(firm, { sharedKey, firms, replies: (await timings(env.DB))[firm.name] ?? null }), ld: breadcrumbs(url.origin, firm), noindex: firm.listings.length === 0, script: "/firms.js", image: { url: `${url.origin}/card/${firm.slug}.png?v=${londonDay().replace(/-/g, "")}`, width: CARD_W, height: CARD_H, alt: `${firm.name} on Ahmad’s Trackr: ${firmCard(firm).line}` } }
    : {
        title: "Spring weeks, internships and placements by firm",
        description: "Every firm with UK spring weeks, internships, placements and insight days, A to Z, with closing dates and how to apply. Checked through the day.",
        url: `${url.origin}/firms`,
        body: firmsIndexBody(firms),
        ld: breadcrumbs(url.origin, null),
        script: "/firms.js",
      };
  const headers = new Headers(asset.headers);
  headers.delete("Content-Length");
  headers.delete("ETag");
  headers.set("Content-Type", "text/html; charset=utf-8");
  headers.set("Cache-Control", "public, max-age=0, must-revalidate");
  const out = inTemplate(html, page);
  return new Response(request.method === "HEAD" ? null : out, { status: 200, headers });
}

/**
 * The one-click "Unsubscribe" button in Gmail and other mail apps (RFC 8058):
 * they POST "List-Unsubscribe=One-Click" to /api/unsubscribe/<key> and the
 * daily or weekly emails stop. Opening the address in a browser (GET) shows
 * a page that offers a weekly email instead, or stopping, rather than
 * changing anything straight away, because link checkers and virus scanners
 * open links in emails by themselves.
 */
async function unsubscribe(request, db, key) {
  const page = (title, text, choices = []) =>
    new Response(
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><link rel="stylesheet" href="/styles.css"></head><body><main class="wrap doc"><h1>${title}</h1><p>${text}</p>${
        choices.length
          ? `<div class="choice-actions">${choices.map(([choice, label, kind]) => `<form method="post"><input type="hidden" name="choice" value="${choice}"><button type="submit" class="${kind}">${label}</button></form>`).join("")}</div>`
          : ""
      }<p><a href="/">Back to Ahmad’s Trackr</a></p></main></body></html>`,
      { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } },
    );
  const person = await db.prepare("SELECT id, emails_off, email_frequency FROM people WHERE unsubscribe_key = ?1 AND active = 1").bind(key).first();
  if (request.method === "POST") {
    const form = new URLSearchParams(await request.text().catch(() => ""));
    // Same answers whether or not the key exists, so keys can't be guessed by trying them.
    if (form.get("choice") === "weekly") {
      if (person) await db.prepare("UPDATE people SET email_frequency = 'weekly', emails_off = 0 WHERE id = ?1").bind(person.id).run();
      return page("Weekly it is", "You’ll get one roundup on Mondays instead of an email every day. You can change it any time in Settings on your tracker.");
    }
    if (person) await turnEmailsOff(db, person.id, form.get("choice") === "stop" ? "unsubscribe page" : "mail app button");
    return page("Emails stopped", "You won’t get the daily or weekly emails any more. You can switch them back on in Settings on your tracker.");
  }
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, POST" } });
  if (person?.emails_off === 1) return page("Emails already off", "You’re not getting the daily or weekly emails. You can switch them back on in Settings on your tracker.");
  if (person?.email_frequency === "weekly") {
    return page("Stop the weekly emails?", "This stops the Monday roundup from Ahmad’s Trackr. Your tracker stays as it is.", [["stop", "Stop the emails", "primary"]]);
  }
  if (person?.email_frequency === "follows") {
    return page("Stop the emails?", "You only get an email when something you follow opens or is about to close, or one of your own dates is near. This stops those too. Your tracker stays as it is.", [["stop", "Stop the emails", "primary"]]);
  }
  return page("Fewer emails?", "You can get one roundup on Mondays instead of an email every day, or stop them altogether. Your tracker stays as it is either way.", [
    ["weekly", "Weekly instead", "primary"],
    ["stop", "Stop all emails", "button quiet"],
  ]);
}

/**
 * Every firm with a page, grouped once and kept with the listings in memory
 * (until midnight, when what's past changes). Includes every company ever
 * listed, so a firm's page doesn't go missing when its last listing closes.
 */
async function firmsToday(db) {
  const listings = (await openListings(db)).listings;
  const memo = await openListingsText(db);
  const day = today();
  if (memo.firmsDay !== day) {
    memo.firms = firmsOf(listings, memo.meta.companies);
    memo.firmsDay = day;
  }
  return memo.firms;
}

async function sitemapResponse(db, url) {
  const [row, firms, reviews] = await Promise.all([
    db.prepare("SELECT MAX(last_seen) AS at FROM listings").first().catch(() => null),
    firmsToday(db).catch(() => null),
    db.prepare("SELECT COUNT(*) AS n FROM reviews WHERE status = 'shown'").first().catch(() => null),
  ]);
  const slugs = firms ? indexedFirms(firms.firms).map((f) => f.slug) : [];
  return new Response(sitemap(url.origin, row?.at ?? null, slugs, { reviews: (reviews?.n ?? 0) > 0, lists: firms ? LISTS.filter((x) => !listMeta(x, firms.firms).noindex).map((x) => `/${x.slug}`) : [] }), {
    // Without the listings (the database failing) it's the bare pages, so not kept anywhere.
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": firms ? "public, max-age=3600" : "no-store" },
  });
}

/** Everyone, with their link token and progress, for the watcher's emails. */
async function allPeople(db) {
  // Anyone added since the last run gets their unsubscribe key here.
  await db.prepare("UPDATE people SET unsubscribe_key = lower(hex(randomblob(24))) WHERE unsubscribe_key IS NULL").run();
  // Dates of stages from the year before last are no use to anyone now.
  await db.prepare("DELETE FROM stage_dates WHERE at < ?1").bind(new Date(Date.now() - KEEP_DAYS * 86_400_000).toISOString()).run();
  const [searches, people, progress] = await Promise.all([
    db.prepare("SELECT person_id, query FROM saved_searches ORDER BY id").all(),
    db
      .prepare(
        "SELECT id, email, name, token, unsubscribe_key, is_owner, active, welcomed_at, source, emails_off, email_frequency, email_types, confirmed_at, university, year_of_study, sectors FROM people ORDER BY id",
      )
      .all(),
    db.prepare("SELECT person_id, key, status, note, next_step, follow, opened_told FROM progress").all(),
  ]);
  // Told by the 6pm email in the last day or two that it had opened: the morning's needn't say so again.
  const lately = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
  return {
    people: people.results.map((p) => ({
      id: p.id,
      email: p.email,
      name: p.name,
      token: p.token,
      unsubscribeKey: p.unsubscribe_key,
      owner: p.is_owner === 1,
      active: p.active === 1,
      welcomedAt: p.welcomed_at,
      source: p.source,
      confirmed: !!p.confirmed_at,
      emailsOn: p.emails_off !== 1,
      frequency: p.email_frequency ?? "daily",
      types: p.email_types ? JSON.parse(p.email_types) : null,
      university: p.university ?? null,
      year: p.year_of_study ?? null,
      sectors: p.sectors ? JSON.parse(p.sectors) : null,
      searches: searches.results.filter((s) => s.person_id === p.id).map((s) => s.query),
      progress: Object.fromEntries(
        progress.results.filter((r) => r.person_id === p.id).map((r) => [r.key, { status: r.status, note: r.note, nextStep: r.next_step, ...(r.follow === 1 ? { follow: true } : {}), ...(r.opened_told >= lately ? { told: true } : {}) }]),
      ),
    })),
  };
}

async function rotateToken(db, id) {
  const token = newToken();
  // The calendar feed's link stops working too; a new one is made when asked for.
  const result = await db.prepare("UPDATE people SET token = ?1, cal_token = NULL WHERE id = ?2").bind(token, id).run();
  if (!result.meta?.changes) throw new HttpError(404, "No such person");
  return { id, token };
}

async function markWelcomed(db, id) {
  await db.prepare("UPDATE people SET welcomed_at = ?1 WHERE id = ?2").bind(new Date().toISOString(), id).run();
  return { id };
}

/**
 * { statuses: { key: status } } - sets statuses for listings this person
 * hasn't touched yet (existing progress always wins). Used once, to move
 * the GitHub checklist's ticks across.
 */
async function importProgress(db, id, { statuses }) {
  if (!statuses || typeof statuses !== "object") throw new HttpError(400, "Expected { statuses }");
  const rows = Object.entries(statuses)
    .filter(([, status]) => STATUSES.includes(status))
    .map(([key, status]) => ({ key, status }));
  if (rows.length === 0) return { imported: 0 };
  const result = await db
    .prepare(
      `INSERT OR IGNORE INTO progress (person_id, key, status, note, updated_at)
       SELECT ?1, json_extract(value, '$.key'), json_extract(value, '$.status'), '', ?2 FROM json_each(?3)
       WHERE json_extract(value, '$.key') IN (SELECT key FROM listings)`,
    )
    .bind(id, new Date().toISOString(), JSON.stringify(rows))
    .run();
  return { imported: result.meta?.changes ?? 0 };
}

/**
 * The install manifest for someone with a personal link: the same as
 * public/manifest.webmanifest, but opening straight into their tracker.
 * (iPhones keep home-screen apps' storage separate from Safari's, so
 * without this the installed app wouldn't know who you are.)
 */
function personalManifest(url) {
  const token = url.searchParams.get("t") ?? "";
  const start = /^[A-Za-z0-9_-]{20,100}$/.test(token) ? `/#t=${token}` : "/";
  const manifest = {
    name: "Ahmad's Trackr",
    short_name: "Trackr",
    description: "Spring weeks, internships and placements, with your applications tracked.",
    start_url: start,
    scope: "/",
    display: "standalone",
    background_color: "#05161c",
    theme_color: "#05161c",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  return new Response(JSON.stringify(manifest), {
    headers: { "Content-Type": "application/manifest+json", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
}

// ----------------------------------------------------------------- helpers

export function listingRow(row) {
  return { ...JSON.parse(row.data), key: row.key, firstSeen: row.first_seen, lastSeen: row.last_seen ?? null, active: row.active === 1 };
}

function bearer(request) {
  return /^Bearer\s+(\S+)$/.exec(request.headers.get("Authorization") ?? "")?.[1] ?? null;
}

function isIsoDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

async function body(request) {
  if (Number(request.headers.get("Content-Length") ?? 0) > MAX_BODY) throw new HttpError(413, "Too big");
  const text = await request.text();
  if (text.length > MAX_BODY) throw new HttpError(413, "Too big");
  try {
    const value = JSON.parse(text);
    if (value && typeof value === "object") return value;
  } catch {
    // fall through
  }
  throw new HttpError(400, "Expected a JSON object");
}

/** 32 random bytes, base64url: the secret part of a personal link. */
function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });
}

/** A page that doesn't exist: the site's own 404 page (public/404.html). */
async function notFoundPage(env, url) {
  const page = await env.ASSETS?.fetch(new URL("/404.html", url)).catch(() => null);
  if (!page?.ok) return json({ error: "Not found" }, 404);
  // Keeps the page's own headers (the security headers from public/_headers).
  const headers = new Headers(page.headers);
  headers.set("Content-Type", "text/html; charset=utf-8");
  return new Response(page.body, { status: 404, headers });
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
