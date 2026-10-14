// Free practice for a listing's online test or video interview: the test
// provider's own practice page when the listing (or The Trackr's notes)
// names one, otherwise general practice for that kind of stage. Every link
// is the provider's official candidate page, checked by hand and weekly by
// `npm run check:links`. Providers with no official practice (url: null)
// get a short tip instead, since general practice wouldn't help with them.

export const PROVIDERS = [
  { name: "HireVue", stage: "Video interview", pattern: /hire\s?vue/i, label: "HireVue interview tips", url: "https://www.hirevue.com/candidates/interview-tips" },
  { name: "SHL", stage: "Online test", pattern: /\bshl\b/i, label: "SHL practice tests", url: "https://www.shl.com/shldirect/en/practice-tests/" },
  { name: "Cappfinity", stage: "Online test", pattern: /cappfinity/i, label: "Cappfinity practice assessments", url: "https://www.cappfinity.com/practice-assessments/" },
  { name: "Watson Glaser", stage: "Online test", pattern: /watson[\s-]*glaser|talentlens/i, label: "Watson Glaser practice (TalentLens)", url: "https://www.talentlens.com/practice-tests.html" },
  { name: "Arctic Shores", stage: "Online test", pattern: /arctic\s*shores/i, label: "Arctic Shores candidate guidance", url: "https://www.arcticshores.com/candidate-guidance" },
  { name: "Sova", stage: "Online test", pattern: /\bsova\b/i, label: "Sova preparation hub", url: "https://www.sovaassessment.com/candidate-preparation-hub" },
  { name: "Saville", stage: "Online test", pattern: /\bsaville\b/i, label: "Saville practice tests", url: "https://www.savilleassessment.com/en-us/practice-tests" },
  { name: "Criteria", stage: "Online test", pattern: /\bccat\b|criteria\s+(corp|cognitive)/i, label: "Criteria practice tests", url: "https://www.criteriacorp.com/candidates/practice-tests" },
  { name: "Clevry", stage: "Online test", pattern: /\bclevry\b/i, label: "Clevry test advice", url: "https://hub.clevry.com/en/job-seekers/psychometric-test-advice" },
  { name: "Codility", stage: "Online test", pattern: /codility/i, label: "Codility practice lessons", url: "https://app.codility.com/programmers/" },
  { name: "HackerRank", stage: "Online test", pattern: /hackerrank/i, label: "HackerRank interview prep", url: "https://www.hackerrank.com/interview/interview-preparation-kit" },
  { name: "Pymetrics", stage: "Online test", pattern: /pymetrics|harver/i, label: "Pymetrics games: there's no official practice. They measure traits, not knowledge, so play naturally and read each game's instructions", url: null },
  { name: "Aon", stage: "Online test", pattern: /cut-e|\baon(['’]s)?\s+(assessment|test|online|numerical|verbal|logical|game)/i, label: "Aon (cut-e) tests: there's no free official practice. The invite usually includes practice questions first, so do those", url: null },
  { name: "Korn Ferry", stage: "Online test", pattern: /korn\s*ferry|talent\s*q\b/i, label: "Korn Ferry tests: practice questions come with the test link, so do them before starting", url: null },
];

// When the stage is known but not the provider. SHL and Cappfinity are the
// most common for UK finance spring weeks.
const GENERAL = {
  "Online test": ["SHL", "Cappfinity"],
  "Video interview": ["HireVue"],
};

/** Names of the test providers mentioned in some text, e.g. ["HireVue", "SHL"]. */
export function detectTests(text) {
  if (!text) return [];
  return PROVIDERS.filter((p) => p.pattern.test(text)).map((p) => p.name);
}

/**
 * Practice links for an application: [{ label, url, named }], where `named`
 * means the listing names that provider (url is null for a tip with no
 * link). General links are only added for stages the application has and
 * no named provider covers.
 */
export function practiceLinks(app) {
  if (!app) return [];
  const named = PROVIDERS.filter((p) => app.tests?.includes(p.name));
  const links = named.map((p) => ({ label: p.label, url: p.url, named: true }));
  // When we know what the firm uses, a general guess would only mislead.
  if (app.firm) return links;
  for (const [stage, names] of Object.entries(GENERAL)) {
    if (!app.stages?.includes(stage) || named.some((p) => p.stage === stage)) continue;
    for (const name of names) {
      const p = PROVIDERS.find((x) => x.name === name);
      links.push({ label: p.label, url: p.url, named: false });
    }
  }
  return links;
}
