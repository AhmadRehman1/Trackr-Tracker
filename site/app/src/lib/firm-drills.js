// Which of the site's online test drills train a firm's test, for an
// application at the online test stage. The build fills in __FIRM_DRILLS__
// (vite.config.js) from src/firm-tests.js and lib/drills.js; elsewhere (the
// tests, the prerender) there's none, and this finds nothing.
// { drills: [[slug, name]], firms: [[match source, flags, slug, name, [drill numbers]]] }
const BUILT = typeof __FIRM_DRILLS__ !== "undefined" ? __FIRM_DRILLS__ : { drills: [], firms: [] };
const FIRMS = BUILT.firms.map(([source, flags, slug, name, drills]) => ({
  match: new RegExp(source, flags),
  slug,
  name,
  drills: drills.map((i) => ({ slug: BUILT.drills[i][0], name: BUILT.drills[i][1] })),
}));

/**
 * Your best run of a drill on this device ("34/40"), as the drills save it
 * (site/public/practice/engine.js, "trackr-practice"), or null.
 */
export function bestRun(slug) {
  try {
    const runs = JSON.parse(localStorage.getItem("trackr-practice"))?.[slug];
    if (!runs?.length) return null;
    // By percentage where the run has one: a drill's formats have different maximums.
    const score = (r) => r.p ?? r.s;
    return runs.reduce((a, b) => (score(b) > score(a) ? b : a)).l ?? null;
  } catch {
    return null;
  }
}

/** The firm's drills for a company name: { slug, name, drills: [{ slug, name }] }, or null. */
export function firmDrills(company, firms = FIRMS) {
  return firms.find((f) => f.match.test(company ?? "")) ?? null;
}
