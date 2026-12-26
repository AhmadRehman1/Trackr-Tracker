// A full-size list for the speed checks (playwright.perf.config.js): 2,200
// listings from about 600 firms, close to what the live site carries
// (about 1,460 from 680 firms in November 2026). Made up, but the same every
// run: the same mix of types, closing dates, details and application notes,
// so timings compare from one run to the next. It goes into the perf run's
// own database, never the main tests' (they count what's in each tab).
import { FIRMS } from "../src/firm-tests.js";
import { tagsFor } from "../src/tags.js";

export const COUNT = 2200;
const port = Number(process.env.PERF_PORT ?? 8798);
const base = `http://127.0.0.1:${port}`;

/** YYYY-MM-DD, `days` from today. */
const day = (days) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

// A small seeded random number generator (mulberry32), so every run gets the same list.
function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Roughly the live mix of types (November 2026).
const KINDS = [
  ["Summer internship", 34],
  ["Placement", 20],
  ["Spring week", 16],
  ["Off-cycle internship", 8],
  ["Insight programme", 8],
  ["Insight day", 4],
  ["Event", 6],
  ["Work experience", 4],
];
const AREAS = ["Global Markets", "Investment Banking", "Technology", "Risk", "Audit", "Tax", "Actuarial", "Asset Management", "Operations", "Data Science", "Software Engineering", "Corporate Finance", "Equity Research", "Sales and Trading", "Consulting", "Quant Research"];
const PLACES = ["London", "Edinburgh", "Manchester", "Birmingham", "Leeds", "Glasgow", "Bristol", "Belfast", "Canary Wharf", "Online"];
const NAMES_A = ["North", "Harbour", "Stone", "Ash", "Kings", "Bridge", "Oak", "River", "Silver", "Thames", "Cedar", "Grey", "Albion", "Mill", "Crown", "Iron", "Lark", "Vale", "Hale", "Wren"];
const NAMES_B = ["gate", "field", "wood", "brook", "ford", "ley", "mont", "worth", "hurst", "wick"];
const NAMES_C = ["Capital", "Partners", "Advisory", "Group", "Securities", "Asset Management", "Consulting", "Bank", "Investments", "& Co"];

function pick(rand, weighted) {
  const total = weighted.reduce((n, [, w]) => n + w, 0);
  let r = rand() * total;
  for (const [value, w] of weighted) if ((r -= w) < 0) return value;
  return weighted.at(-1)[0];
}

/** The 2,200 listings, as the daily run uploads them (src/site.js toListing). */
export function largeListings() {
  const rand = random(2027);
  const any = (list) => list[Math.floor(rand() * list.length)];
  // The researched firms (more listings each, as on the live site), then made-up ones.
  const firms = FIRMS.map((f) => f.name);
  for (const a of NAMES_A) for (const b of NAMES_B) for (const c of NAMES_C.slice(0, 3)) firms.push(`${a}${b} ${c}`);
  const listings = [];
  for (let i = 0; i < COUNT; i++) {
    const company = i < FIRMS.length * 5 ? firms[i % FIRMS.length] : any(firms.slice(FIRMS.length));
    const kind = pick(rand, KINDS);
    const area = any(AREAS);
    const source = any(["trackr", "trackr", "targetjobs", "higherin", "efinancialcareers", "workday"]);
    const later = rand() < 0.3;
    const event = kind === "Event";
    listings.push({
      key: `${source}:perf-${i}`,
      company,
      title: event ? `${area} insight evening` : `2027 ${area} ${kind}`,
      url: `https://example.com/${source}/${i}`,
      kind,
      deadline: event || later ? null : day(1 + Math.floor(rand() * 150)),
      eventDate: event ? day(1 + Math.floor(rand() * 90)) : null,
      details: [later ? "Not open yet" : null, any(PLACES)].filter(Boolean).join(" · "),
      notOnTrackr: source !== "trackr" && rand() < 0.4,
      via: source === "trackr" ? null : source === "targetjobs" ? "TargetJobs" : source === "higherin" ? "Higherin" : null,
      apply:
        rand() < 0.55
          ? {
              applyWith: any(["CV", "CV · Cover letter", "CV · Cover letter (optional) · Written answers"]),
              then: any([null, "Online test → Interview", "Online test → Video interview → Assessment centre"]),
              assessment: rand() < 0.5 ? "An online situational judgement test, then reasoning tests and a recorded video interview." : null,
              flags: rand() < 0.4 ? [{ text: "Rolling: reviewed as they arrive, so apply early", tone: "rolling" }] : [],
              practice: [],
              note: null,
              inferred: false,
              credit: null,
            }
          : null,
    });
  }
  // Tags as the daily run gives them, and for internships and placements
  // whether first years can apply, with a reason as long as a real one. Their
  // own random numbers, so the list above stays the same as before they were added.
  const more = random(2028);
  const WIDE = ["Summer internship", "Off-cycle internship", "Placement"];
  for (const l of listings) {
    const tags = tagsFor(l);
    if (tags.length) l.tags = tags;
    if (!WIDE.includes(l.kind)) continue;
    const r = more();
    l.firstYears = r < 0.15 ? "yes" : r < 0.6 ? "no" : "unclear";
    l.firstYearsWhy =
      l.firstYears === "yes"
        ? "The listing says: “We welcome applications from first and second year students on any degree course.”"
        : l.firstYears === "no"
          ? "The listing says: “You should be in the penultimate year of an undergraduate degree, graduating in 2028.”"
          : "The listing doesn’t say which years can apply. Most summer and off-cycle internships are for penultimate-year students, so check with the firm.";
  }
  return listings;
}

async function admin(path, body) {
  const res = await fetch(base + path, {
    method: "POST",
    headers: { Authorization: "Bearer e2e-admin", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`POST ${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

export default async function seed() {
  const listings = largeListings();
  const seenAt = new Date().toISOString();
  // In batches, as the daily run uploads them (a request is capped at 1 MB).
  for (let i = 0; i < listings.length; i += 50) await admin("/api/admin/listings", { listings: listings.slice(i, i + 50), seenAt });
}
