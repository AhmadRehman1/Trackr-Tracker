import { firmName, namesAFirm, slugOf } from "./firms.js";
// What search engines (and anyone without JavaScript) get for the two app
// pages, / and /opportunities: the page's own title, description and
// canonical link, and the listings themselves as plain HTML, filled into
// index.html between <!--ssr--> and <!--/ssr-->. The same listings go in as
// JSON (#boot-data), so the app starts with them instead of fetching them
// again. The app replaces the plain HTML when it starts. Plus /sitemap.xml.

const PAGES = {
  home: {
    title: "Ahmad's Trackr: free UK spring week, internship and placement tracker",
    // Under 160 characters, so search results show all of it.
    description:
      "Ahmad's Trackr is a free tracker for UK spring weeks, internships, placements and insight days. Track your applications and get an email before deadlines.",
  },
  opportunities: {
    title: "Spring weeks and insight days open now: Ahmad's Trackr",
    description: (n) =>
      `All ${n} UK spring weeks, internships, placements and insight days, live: closing dates, how to apply and each firm's own page. Updated every morning.`,
  },
};

// Pages listed in the sitemap; the static ones are files in site/public.
const SITEMAP = ["/", "/opportunities", "/firms", "/how-it-works", "/test-prep", "/faq", "/reviews", "/signup", "/privacy", "/terms", "/accessibility"];

export const esc = (text) =>
  String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// One formatter, made once: toLocaleDateString makes a new one for every date,
// which over ~1,500 listings is most of a page's CPU time.
const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const day = (iso) => DAY.format(new Date(`${iso}T00:00:00Z`));

/** Open now: not closed, not marked "Not open yet", "Opens 3 Nov" or "Register interest" (as the app decides). */
export function isOpen(l, today) {
  if (l.deadline && l.deadline < today) return false;
  // The same as the app's isOpenNow (site/app/src/lib/dates.js) and the daily run's REGISTER_INTEREST (src/filters.js).
  return !/^(Not open yet|Opens \d|Register interest)/.test(l.details ?? "") && !/^\s*register\s+(?:your\s+)?interest\s*[-–:]\s*/i.test(l.title ?? "");
}

// Closed, or an event that has happened: left out of the lists.
export const isPast = (l, today) => (l.deadline ?? l.eventDate ?? "9999") < today;
export const today = () => new Date().toISOString().slice(0, 10);
const currentOf = (listings) => listings.filter((l) => !isPast(l, today()));

export const nextDate = (l) => l.deadline ?? l.eventDate ?? "9999";

function item(l) {
  const title = (l.title ?? "").replace(/^\s*register\s+(?:your\s+)?interest\s*[-–:]\s*/i, "");
  const when = l.deadline ? `Closes ${day(l.deadline)}` : l.eventDate ? day(l.eventDate) : null;
  const meta = [l.kind, when, l.details].filter(Boolean).map(esc).join(" · ");
  const link = /^https?:\/\//i.test(l.url ?? "") ? `<a href="${esc(l.url)}" rel="noopener">${esc(title)}</a>` : esc(title);
  const firm = namesAFirm(l.company) && slugOf(firmName(l.company));
  const company = firm ? `<a href="/firms/${firm}"><strong>${esc(l.company)}</strong></a>` : `<strong>${esc(l.company)}</strong>`;
  return `<li>${company}: ${link}${meta ? `<br><span>${meta}</span>` : ""}</li>`;
}

function list(listings) {
  return `<ul class="seo-list">\n${listings.map(item).join("\n")}\n</ul>`;
}

/** The page's content as plain HTML: a header with the site's links, then the listings. */
export function pageBody(page, listings) {
  const current = currentOf(listings);
  const open = current.filter((l) => isOpen(l, today())).sort((a, b) => nextDate(a).localeCompare(nextDate(b)));
  const later = current.filter((l) => !isOpen(l, today())).sort((a, b) => a.company.localeCompare(b.company));
  const header = `<header class="top"><div class="wrap"><div class="brand"><a href="/" class="wordmark-link"><span class="wordmark">Ahmad's <span class="struck">Trackr</span></span></a>
<nav class="seo-nav" aria-label="Site"><a href="/opportunities">Opportunities</a> <a href="/firms">Firms</a> <a href="/how-it-works">How it works</a> <a href="/test-prep">Test preparation</a> <a href="/faq">Questions</a> <a href="/signup">Get started</a></nav></div></div></header>`;
  const main =
    page === "home"
      ? `<p class="kicker">For UK university students. Free.</p>
<h1>Spring weeks, internships and placements, in one place.</h1>
<p class="lede">Ahmad's Trackr gathers listings from The Trackr, TargetJobs, Higherin and over 100 firms' own careers sites, checked every morning. Keep track of what you've applied to, and get an email before anything closes.</p>
<h2>Taking applications now</h2>
${list(open.slice(0, 25))}
<p><a href="/opportunities">See all ${current.length} opportunities</a> · <a href="/signup">Get your free tracker</a></p>`
      : `<h1>All ${current.length} opportunities, live</h1>
<p class="lede">Every UK spring week, internship, placement and insight day we can find, checked every morning, with closing dates and links to each firm's own page.</p>
<h2>Taking applications (${open.length})</h2>
${list(open)}
<h2>Opening later (${later.length})</h2>
${list(later)}
<p><a href="/signup">Get your free tracker</a> to save what you apply to and get an email before anything closes.</p>`;
  return `${header}\n<main class="wrap seo-page">\n${main}\n</main>`;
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
  const description = typeof info.description === "function" ? info.description(currentOf(listings).length) : info.description;
  const url = `${origin}${page === "home" ? "/" : "/opportunities"}`;
  // In a <script type="application/json"> block, "</script>" must never appear.
  // `dataText` is `data` already written out (and escaped), so it isn't written out again.
  const json = dataText ?? JSON.stringify(data).replace(/</g, "\\u003c");
  const ld = page === "home" ? `<script type="application/ld+json">${JSON.stringify(structuredData(origin)).replace(/</g, "\\u003c")}</script>\n` : "";
  return html
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(info.title)}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(description)}">`)
    .replace("</head>", `<link rel="canonical" href="${esc(url)}">\n<meta property="og:url" content="${esc(url)}">\n${ld}</head>`)
    // `kept`: somewhere to keep the page's body for the day (the same listings make the same body).
    .replace(/<!--ssr-->[\s\S]*<!--\/ssr-->/, () => `<!--ssr-->\n${kept ? (kept[`${page}:${today()}`] ??= pageBody(page, listings)) : pageBody(page, listings)}\n<!--/ssr-->`)
    .replace("</body>", () => `<script type="application/json" id="boot-data">${json}</script>\n</body>`);
}

/** /sitemap.xml: the site's pages, with the listing pages dated by the last daily update. */
export function sitemap(origin, listingsUpdated, firmSlugs = []) {
  const lastmod = listingsUpdated ? `<lastmod>${listingsUpdated.slice(0, 10)}</lastmod>` : "";
  const live = (path) => path === "/" || path === "/opportunities" || path.startsWith("/firms");
  const urls = [...SITEMAP, ...firmSlugs.map((slug) => `/firms/${slug}`)].map(
    (path) => `  <url><loc>${esc(origin + path)}</loc>${live(path) ? `${lastmod}<changefreq>daily</changefreq>` : ""}</url>`,
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}
