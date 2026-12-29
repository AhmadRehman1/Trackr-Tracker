import { firmName, namesAFirm, slugOf } from "./firms.js";
import { justInPicks, liveNumbers, londonDay, proofLine } from "../app/src/lib/live.js";
import { deadlineStatus, describeWhen, displayTitle, isOpenNow } from "../app/src/lib/dates.js";
import { PRODUCT, RESOURCES } from "../app/src/lib/nav.js";
import { pack } from "../app/src/lib/pack.js";
import { DRILLS } from "../app/src/lib/drills.js";
// What search engines (and anyone without JavaScript) get for the two app
// pages, / and /opportunities: the page's own title, description and
// canonical link, and the listings themselves as plain HTML, filled into
// index.html between <!--ssr--> and <!--/ssr-->. The same listings go in as
// JSON (#boot-data), so the app starts with them instead of fetching them
// again. The app replaces the plain HTML when it starts. Plus /sitemap.xml.
//
// The front page's HTML is the app's own hero (Landing.jsx), with the real
// numbers and the sign-up form, so a visitor sees the page itself at first
// paint, not a blank page or zeros, and the app takes over without anything
// moving. Keep heroHtml in step with Landing.jsx.

const PAGES = {
  home: {
    // Under 60 characters, for the same reason as the description. The name comes first: it's what most people search for.
    title: "Ahmad's Trackr: UK spring weeks, internships and placements",
    // Under 160 characters, so search results show all of it.
    description:
      "Free list of UK spring weeks, internships, placements and insight days, checked through the day. Track your applications and get reminders before they close.",
  },
  opportunities: {
    title: "UK internships, placements and spring weeks open now: Ahmad's Trackr",
    description: (n) =>
      `${n} live UK spring weeks, internships, placements and insight days with closing dates, how to apply and each firm's own page. Updated every morning.`,
  },
};

// Pages listed in the sitemap; the static ones are files in site/public.
const SITEMAP = ["/", "/opportunities", "/closing", "/opening", "/firms", "/how-it-works", "/whats-new", "/test-prep", "/practice", ...DRILLS.map((d) => `/practice/${d.slug}`), "/faq", "/reviews", "/signup", "/privacy", "/terms", "/accessibility"];

export const esc = (text) =>
  String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// One formatter, made once: toLocaleDateString makes a new one for every date,
// which over ~1,500 listings is most of a page's CPU time.
const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
/** "4 Jan 2027", or "" for a date that isn't one: one bad listing mustn't take down the page every visitor sees. */
export const day = (iso) => {
  const at = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(at.getTime()) ? "" : DAY.format(at);
};

/**
 * Taking applications: a closing date still ahead, or rolling. The app's own
 * rule (isOpenNow in site/app/src/lib/dates.js), so every count matches; a
 * listing with no closing date anywhere is "date not confirmed", not open.
 */
export function isOpen(l, today) {
  if (l.deadline && l.deadline < today) return false;
  return isOpenNow(l);
}

// Closed, or an event that has happened: left out of the lists.
export const isPast = (l, today) => (l.deadline ?? l.eventDate ?? "9999") < today;
export const today = () => new Date().toISOString().slice(0, 10);
const currentOf = (listings) => listings.filter((l) => !isPast(l, today()));

export const nextDate = (l) => l.deadline ?? l.eventDate ?? "9999";

function item(l) {
  const title = displayTitle(l);
  const when = l.deadline && day(l.deadline) ? `Closes ${day(l.deadline)}` : l.eventDate ? day(l.eventDate) : null;
  const meta = [l.kind, when, l.details].filter(Boolean).map(esc).join(" · ");
  const link = /^https?:\/\//i.test(l.url ?? "") ? `<a href="${esc(l.url)}" rel="noopener">${esc(title)}</a>` : esc(title);
  const firm = namesAFirm(l.company) && slugOf(firmName(l.company));
  const company = firm ? `<a href="/firms/${firm}"><strong>${esc(l.company)}</strong></a>` : `<strong>${esc(l.company)}</strong>`;
  return `<li>${company}: ${link}${meta ? `<br><span>${meta}</span>` : ""}</li>`;
}

function list(listings) {
  return `<ul class="seo-list">\n${listings.map(item).join("\n")}\n</ul>`;
}

/** The site header, as the static pages draw it (Page.jsx SiteHeader): the app draws the same. */
function siteHeader() {
  const group = (id, label, links, two) => `<div class="menu-group"><button type="button" class="nav-link nav-trigger" id="trigger-${id}" aria-expanded="false" aria-controls="menu-${id}">${label}<span class="caret" aria-hidden="true"></span></button>
<div class="nav-panel" id="menu-${id}" hidden><ul class="panel-list${two ? " two" : ""}">${links.map(([href, title, text]) => `<li><a href="${esc(href)}"><strong>${esc(title)}</strong><span>${esc(text)}</span></a></li>`).join("")}</ul></div></div>`;
  return `<header class="top night"><div class="wrap"><div class="brand"><a href="/" class="wordmark-link"><span class="wordmark">Ahmad’s Trackr</span></a>
<nav class="guest-nav" aria-label="Site">${group("product", "Product", PRODUCT, true)}${group("resources", "Resources", RESOURCES, false)}<a href="/signin" class="nav-link" id="sign-in">Sign in</a> <a href="/signup" rel="nofollow" class="button small lift" data-start="">Get started</a> <button type="button" class="nav-link menu-button" id="menu-button" aria-expanded="false" aria-controls="mobile-menu">Menu</button></nav></div></div></header>`;
}

/** "New this week": the first of the listings the app's card goes through (Landing.jsx JustIn). */
function justInHtml(picks) {
  if (!picks.length) return "";
  const pick = picks[0];
  const when = describeWhen(pick);
  const nav =
    picks.length > 1
      ? `<span class="just-in-nav"><button type="button" class="just-in-step press"><span aria-hidden="true">‹</span><span class="visually-hidden">Previous</span></button><span class="just-in-count" aria-live="polite">1 of ${picks.length}</span><button type="button" class="just-in-step press"><span aria-hidden="true">›</span><span class="visually-hidden">Next</span></button></span>`
      : "";
  return `<section class="just-in" aria-roledescription="carousel" aria-label="New this week"><div class="just-in-head"><span class="just-in-label">New this week</span>${nav}</div>
<a class="just-in-body" href="/opportunities?q=${encodeURIComponent(pick.company)}"><strong>${esc(pick.company)}</strong><span class="just-in-title">${esc(displayTitle(pick))}</span>${when ? `<span class="just-in-when${when.urgent ? " urgent" : ""}">${esc(when.label)}</span>` : ""}</a></section>`;
}

/**
 * The front page's hero as the app first draws it (Landing.jsx): the live
 * line, headline, sign-up form with the proof under its button, the
 * product shot and the live numbers, all real and nothing hidden.
 */
export function heroHtml({ listings, firstUpload = null, lastChecked = null }, now = new Date()) {
  const n = liveNumbers(listings, firstUpload);
  const proof = proofLine(n.listed, lastChecked, now) ?? "";
  const stat = (value, label) => `<div class="hero-stat"><dt>${label}</dt><dd>${value.toLocaleString("en-GB")}</dd></div>`;
  return `<div class="landing" id="landing"><div class="city night"><div class="hero-sky" aria-hidden="true"><div class="sky-pin"></div></div>
<section class="hero night" id="hero" aria-labelledby="hero-title">
<div class="hero-head"><p class="kicker live-line"><span>Free for UK students</span>${n.fresh ? `<span class="live-new">${n.fresh} new this week</span>` : ""}</p>
<h1 id="hero-title">Spring weeks, internships and placements, <span class="hero-mark">in one place.</span></h1><p class="hero-intro">Track your applications and get a reminder before deadlines.</p></div>
<div class="hero-copy"><form class="join-form" id="join-form" data-waits="join-note" novalidate><div class="join-field"><label for="join-email">Email address</label><p class="hint" id="join-email-hint">Any email address works</p><input id="join-email" name="email" type="email" inputmode="email" autocomplete="email" placeholder="name@example.com" aria-describedby="join-email-hint" required></div><input class="trap" name="trap" tabindex="-1" autocomplete="off" aria-hidden="true" hidden><button type="submit" id="join-button" class="lift">Get my tracker</button></form>
<p class="join-proof" id="join-proof">${esc(proof)}</p>
<p id="join-note" class="join-note" role="status" aria-live="polite">We’ll email you a link to sign in. No password needed.</p><noscript><p class="join-note error">This form needs JavaScript, which is off in this browser. Turn it on, then reload the page.</p></noscript>
<p class="hint signup-legal">By signing up you agree to our <a href="/terms">terms</a> and <a href="/privacy">privacy policy</a>.</p>
<a class="browse-open" href="/opportunities?type=all${n.taking ? "&amp;open-now=1" : ""}">${n.taking ? `Browse open programmes (${n.taking.toLocaleString("en-GB")})` : "Browse programmes"}</a></div>
<div class="hero-river"><p class="hero-key">Each tower is a firm, each floor a programme: lit if it’s open, red if it closes within a week.</p>
<dl id="hero-stats" class="hero-stats">${stat(n.listed, "listed")}${stat(n.taking, "taking applications")}${stat(n.firms, "firms")}</dl>
${justInHtml(justInPicks(listings, firstUpload))}</div>
</section></div></div>`;
}

/**
 * The page's content as plain HTML, inside a .ssr box the app replaces:
 * the front page's real hero then the listings, or the live list.
 * `data` is what /api/demo returns ({ listings, firstUpload, lastChecked }).
 */
export function pageBody(page, data) {
  const listings = Array.isArray(data) ? data : data.listings;
  const current = currentOf(listings);
  const open = current.filter((l) => isOpen(l, today())).sort((a, b) => nextDate(a).localeCompare(nextDate(b)));
  // Not open: no closing date confirmed (as the app's list has it), or opening later.
  const notOpen = current.filter((l) => !isOpen(l, today())).sort((a, b) => a.company.localeCompare(b.company));
  const unconfirmed = notOpen.filter((l) => deadlineStatus({ ...l, active: true }).id === "unconfirmed");
  const later = notOpen.filter((l) => !unconfirmed.includes(l));
  const header = `<header class="top night"><div class="wrap"><div class="brand"><a href="/" class="wordmark-link"><span class="wordmark">Ahmad's Trackr</span></a>
<nav class="seo-nav" aria-label="Site"><a href="/opportunities">Opportunities</a> <a href="/closing">Closing soon</a> <a href="/opening">Opening next</a> <a href="/firms">Firms</a> <a href="/how-it-works">How it works</a> <a href="/test-prep">Test preparation</a> <a href="/practice">Test practice</a> <a href="/faq">Questions</a> <a href="/signup">Get started</a></nav></div></div></header>`;
  if (page === "home") {
    return `<div class="ssr"><a class="skip" href="#hero">Skip to sign-up</a>
${siteHeader()}
<main class="wrap">
${heroHtml(Array.isArray(data) ? { listings } : data)}
<section class="seo-page" aria-labelledby="ssr-open-title">
<p class="lede">Ahmad's Trackr gathers listings at hundreds of firms from The Trackr, TargetJobs, Higherin, eFinancialCareers and over 200 firms' own careers sites, checked through the day. Keep track of what you've applied to, and get an email before anything closes.</p>
<h2 id="ssr-open-title">Taking applications now</h2>
${list(open.slice(0, 25))}
<p><a href="/opportunities">See all ${liveNumbers(listings).listed} listed opportunities</a> · <a href="/signup">Get your free tracker</a></p>
</section>
</main></div>`;
  }
  const main = `<h1>${liveNumbers(listings).listed.toLocaleString("en-GB")} listed opportunities</h1>
<p class="lede">Every UK spring week, internship, placement and insight day we can find, checked through the day, with closing dates and links to each firm's own page.</p>
<h2>Taking applications (${open.length})</h2>
${list(open)}
${unconfirmed.length ? `<h2>Closing date not confirmed (${unconfirmed.length})</h2>
${list(unconfirmed)}
` : ""}<h2>Opening later (${later.length})</h2>
${list(later)}
<p><a href="/signup">Get your free tracker</a> to save what you apply to and get an email before anything closes.</p>`;
  return `<div class="ssr">${header}\n<main class="wrap seo-page">\n${main}\n</main></div>`;
}

/**
 * What the site is, for search engines (schema.org, as JSON-LD): its name and
 * the other ways people type it, so a search for "ahmads trackr" finds it,
 * and that it's a free web app. Only on the front page.
 */
export function structuredData(origin) {
  const home = `${origin}/`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${home}#website`,
        name: "Ahmad's Trackr",
        alternateName: ["Ahmads Trackr", "Ahmad's Tracker", "Ahmads Tracker"],
        url: home,
        description: PAGES.home.description,
        inLanguage: "en-GB",
        publisher: { "@id": `${home}#organization` },
      },
      {
        "@type": "Organization",
        "@id": `${home}#organization`,
        name: "Ahmad's Trackr",
        url: home,
        logo: `${origin}/icon-512.png`,
        email: "info@ahmadstrackr.me",
      },
      {
        "@type": "WebApplication",
        name: "Ahmad's Trackr",
        url: home,
        applicationCategory: "EducationalApplication",
        operatingSystem: "Any",
        description: PAGES.home.description,
        offers: { "@type": "Offer", price: "0", priceCurrency: "GBP" },
      },
    ],
  };
}

/**
 * index.html with this page's title, description and canonical link, its
 * content in place of the loading skeleton, and the listings as JSON for
 * the app. `data` is what /api/demo returns.
 */
export function renderPage(html, page, data, origin, dataText = null, kept = null) {
  const listings = data.listings;
  const info = PAGES[page];
  const description = typeof info.description === "function" ? info.description(liveNumbers(listings).listed) : info.description;
  const url = `${origin}${page === "home" ? "/" : "/opportunities"}`;
  // In a <script type="application/json"> block, "</script>" must never appear.
  // `dataText` is `data` already packed and written out (bootText), so it isn't written out again.
  const json = dataText ?? bootText(data);
  const ld = page === "home" ? `<script type="application/ld+json">${JSON.stringify(structuredData(origin)).replace(/</g, "\\u003c")}</script>\n` : "";
  return html
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(info.title)}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(description)}">`)
    .replace("</head>", `<link rel="canonical" href="${esc(url)}">\n<meta property="og:url" content="${esc(url)}">\n${ld}</head>`)
    // `kept`: somewhere to keep the page's body for the day (the same listings make the same body).
    // Kept per day in London, so the proof's "today" is never a day out.
    .replace(/<!--ssr-->[\s\S]*<!--\/ssr-->/, () => `<!--ssr-->\n${kept ? (kept[`${page}:${today()}:${londonDay()}`] ??= pageBody(page, data)) : pageBody(page, data)}\n<!--/ssr-->`)
    .replace("</body>", () => `<script type="application/json" id="boot-data">${json}</script>\n</body>`);
}

/** The listings as the page's #boot-data: packed (app/src/lib/pack.js) and safe inside a <script>. */
export function bootText(data) {
  return JSON.stringify(pack(data)).replace(/</g, "\\u003c");
}

/** /sitemap.xml: the site's pages, with the listing pages dated by the last daily update. */
export function sitemap(origin, listingsUpdated, firmSlugs = [], { reviews = false, lists = [] } = {}) {
  const lastmod = listingsUpdated ? `<lastmod>${listingsUpdated.slice(0, 10)}</lastmod>` : "";
  const live = (path) => path === "/" || path === "/opportunities" || path === "/closing" || path === "/opening" || path.startsWith("/firms") || lists.includes(path);
  // /reviews only once there's a review on it.
  const urls = [...SITEMAP.filter((path) => reviews || path !== "/reviews"), ...lists, ...firmSlugs.map((slug) => `/firms/${slug}`)].map(
    (path) => `  <url><loc>${esc(origin + path)}</loc>${live(path) ? `${lastmod}<changefreq>daily</changefreq>` : ""}</url>`,
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}
