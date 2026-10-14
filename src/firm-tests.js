// What each firm's application asks you to sit, for its early-careers
// programmes, from the firm's own careers pages where they say (else a
// reputable careers site), with the firm's own preparation pages. Listings
// rarely say this themselves, so it's added by firm. Firms change their
// tests from year to year, so it's shown as "usually" and the invite wins.
//
// Each entry: match (tested against the company name), tests (provider names
// from src/practice.js, or "own" for the firm's own test or game), what (one
// plain sentence), prep ([{ label, url }] official pages), source (URLs).
// Every URL is checked weekly by `npm run check:links`.

export const FIRMS = [];

/** The entry for a firm, or null. */
export function firmTests(company) {
  if (!company) return null;
  return FIRMS.find((f) => f.match.test(company)) ?? null;
}

/**
 * Adds what the firm usually asks for to a listing's application (making
 * one if the listing had none): the providers it uses, for practice links,
 * and a one-line description with its own preparation pages.
 */
export function withFirmTests(application, company) {
  const firm = firmTests(company);
  if (!firm) return application;
  const app = application ?? {
    basis: "firm",
    materials: [],
    stages: [],
    noProcess: false,
    rolling: null,
    conversion: null,
    acceptance: null,
    note: null,
    tests: [],
  };
  const providers = firm.tests.filter((t) => t !== "own");
  return {
    ...app,
    tests: [...new Set([...(app.tests ?? []), ...providers])],
    firm: { what: firm.what, prep: firm.prep },
  };
}
