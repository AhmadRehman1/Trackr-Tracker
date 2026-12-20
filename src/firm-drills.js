// The site's own drills for a firm's online test (site/public/practice), for
// the emails: the morning email's next steps and the evening reminder.
import { FIRMS } from "./firm-tests.js";
import { drillsForFirm, firmSlug } from "../site/app/src/lib/drills.js";

/** The firm's drills on this site, for a test: { firm, slug, count, drills: [{ slug, name }] (up to three) }, or null. */
export function drillsFor(company) {
  const firm = FIRMS.find((f) => f.match.test(company ?? ""));
  const drills = firm ? drillsForFirm(firm) : [];
  if (!drills.length) return null;
  return { firm: firm.name, slug: firmSlug(firm.name), count: drills.length, drills: drills.slice(0, 3).map((d) => ({ slug: d.slug, name: d.name })) };
}
