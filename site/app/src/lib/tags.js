// The tags a listing can have, in the order the list's filters show them.
// The daily run works them out (src/tags.js) from each listing's title,
// firm and details; the app filters and searches by them, and the Worker's
// "Find programmes for you" searches them too. In a file of its own, with
// nothing that reads the page, so all three can load it.
//
// `also`: other words people search for that tag by ("IB", "M&A"), when
// the tag's own name doesn't have them. A listing with the tag matches them
// in the list's search.
export const TAG_GROUPS = [
  {
    id: "area",
    label: "Area",
    tags: [
      { tag: "Investment banking", also: "ib ibd m&a mergers acquisitions ecm dcm" },
      { tag: "Markets and trading", also: "s&t sales" },
      { tag: "Quant" },
      { tag: "Asset management", also: "funds" },
      { tag: "Hedge funds", also: "hf" },
      { tag: "Private equity", also: "pe" },
      { tag: "Venture capital", also: "vc" },
      { tag: "Wealth management", also: "private banking" },
      { tag: "Corporate banking", also: "commercial banking" },
      { tag: "Research and economics" },
      { tag: "Risk and compliance" },
      { tag: "Audit and accounting", also: "accountancy" },
      { tag: "Tax" },
      { tag: "Deals", also: "transaction services valuations" },
      { tag: "Consulting", also: "strategy" },
      { tag: "Actuarial", also: "actuary" },
      { tag: "Insurance", also: "underwriting" },
      { tag: "Technology", also: "software developer it cyber" },
      { tag: "Data and AI", also: "analytics ml" },
      { tag: "Operations", also: "ops" },
      { tag: "Real estate", also: "property" },
      { tag: "Sustainability", also: "esg climate" },
      { tag: "Marketing" },
      { tag: "Engineering", also: "engineer mechanical electrical civil" },
      { tag: "Science and research", also: "scientist lab laboratory biology chemistry physics r&d" },
      { tag: "Law", also: "legal solicitor lawyer" },
    ],
  },
  {
    id: "firm",
    label: "Firm type",
    tags: [
      { tag: "Bank", also: "bulge bracket" },
      { tag: "Boutique bank" },
      { tag: "Trading firm", also: "prop market maker" },
      { tag: "Hedge fund", also: "hf" },
      { tag: "Asset manager" },
      { tag: "Private equity or VC", also: "pe vc" },
      { tag: "Accountancy firm", also: "mid tier" },
      { tag: "Tech company" },
      { tag: "Big Four", also: "big 4" },
      { tag: "Consultancy", also: "consulting" },
      { tag: "Insurer", also: "insurance broker" },
      { tag: "Law firm", also: "solicitors" },
      { tag: "Fintech" },
      { tag: "Exchange or data firm", also: "ratings" },
      { tag: "Public sector", also: "central bank regulator" },
    ],
  },
  {
    id: "group",
    label: "For",
    tags: [
      { tag: "Women", also: "female" },
      { tag: "Black heritage" },
      { tag: "Ethnic minorities", also: "bame" },
      { tag: "Social mobility", also: "first generation" },
      { tag: "Disability", also: "neurodiverse" },
      { tag: "LGBTQ+" },
    ],
  },
];

/** Every tag, as { tag, also, group }. */
export const TAGS = TAG_GROUPS.flatMap((g) => g.tags.map((t) => ({ ...t, group: g.id })));

const ALSO = new Map(TAGS.map((t) => [t.tag, t.also ?? ""]));

/** A listing's tags as words to search: the tags themselves and what they're also called. */
export function tagWords(tags) {
  return (Array.isArray(tags) ? tags : []).map((t) => `${t} ${ALSO.get(t) ?? ""}`).join(" ");
}

// Internships and placements: whether first years can apply is worked out
// for each (src/years.js). Everything else on the list is for first years,
// unless its own words say it isn't.
export const WIDE_KINDS = ["Summer internship", "Off-cycle internship", "Placement", "Vacation scheme"];

/**
 * Whether first years can apply: "yes", "no" or "unclear". Listings
 * uploaded before the daily run said so count by their kind.
 */
export function firstYearsOf(listing) {
  if (["yes", "no", "unclear"].includes(listing?.firstYears)) return listing.firstYears;
  return WIDE_KINDS.includes(listing?.kind) ? "unclear" : "yes";
}
