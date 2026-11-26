// A firm's page address, shared by the app (links and share links) and the
// Worker (which serves /firms/<slug>): "J.P. Morgan" -> "jp-morgan",
// "Crédit Agricole" -> "credit-agricole", "M&G" -> "m-and-g". The Worker
// sends other spellings of a firm's name on to its one page.

export function slugOf(name) {
  return String(name ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[.'’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

// Company names that are really a job title ("Summer Analyst",
// "Seasonal/Off-cycle Internship"), from a job site's mix-up. No researched
// firm's name (src/firm-tests.js) matches: test/site-worker.test.js checks.
const JOB_TITLE = /\b(internships?|analysts?|placements?|programmes?|graduates?|off-cycle|seasonal|insights?|apprentices?)\b/i;

/**
 * Whether a company name names a firm. A job site sometimes gives an ID
 * instead: a careers board's number ("3173", from 3173.pinpointhq.com), so
 * no letters at all, or a UUID. Or a job title ("Summer Analyst"). The
 * watcher's own "Unknown company" names no firm either. None of these gets
 * a firm page or a link to one: the Worker's pages, the plain HTML list and
 * the app all ask this.
 */
export function namesAFirm(name) {
  const n = String(name ?? "").trim();
  return /\p{L}/u.test(n) && !/^[0-9a-f]{8}(-?[0-9a-f]{4}){3}-?[0-9a-f]{12}$/i.test(n) && !/^unknown company$/i.test(n) && !JOB_TITLE.test(n);
}

/** The firm's page, or a share link to one of its listings (`key`). */
export function firmPath(company, key) {
  const slug = namesAFirm(company) ? slugOf(company) : "";
  if (!slug) return null;
  return key ? `/firms/${slug}?l=${encodeURIComponent(key)}` : `/firms/${slug}`;
}
