// UK universities, for "your university" in Settings, and telling which
// university a campus event is at ("Meet PwC at Durham University"). Used
// by the site and by the daily emails (src/personal.js).

export const UNIVERSITIES = [
  "University of Aberdeen",
  "Aston University",
  "University of Bath",
  "University of Birmingham",
  "Birmingham City University",
  "University of Bristol",
  "Brunel University London",
  "University of Cambridge",
  "Cardiff University",
  "City St George's, University of London",
  "Coventry University",
  "Durham University",
  "University of East Anglia",
  "University of Edinburgh",
  "University of Essex",
  "University of Exeter",
  "University of Glasgow",
  "Heriot-Watt University",
  "Imperial College London",
  "King's College London",
  "Lancaster University",
  "University of Leeds",
  "University of Leicester",
  "University of Liverpool",
  "London School of Economics",
  "Loughborough University",
  "University of Manchester",
  "Manchester Metropolitan University",
  "Newcastle University",
  "Northumbria University",
  "University of Nottingham",
  "Nottingham Trent University",
  "University of Oxford",
  "Oxford Brookes University",
  "Queen Mary University of London",
  "Queen's University Belfast",
  "University of Reading",
  "Royal Holloway, University of London",
  "University of Sheffield",
  "University of Southampton",
  "University of St Andrews",
  "University of Strathclyde",
  "University of Surrey",
  "University of Sussex",
  "Swansea University",
  "University College London",
  "University of Warwick",
  "University of York",
];

const ALIASES = { ucl: "college london", lse: "london school economics", qmul: "queen mary london", kcl: "kings london" };

/** A name reduced to what tells universities apart: "University of Exeter" and "Exeter University" are both "exeter". */
export function universityKey(name) {
  const plain = String(name ?? "")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  if (ALIASES[plain]) return ALIASES[plain];
  return plain
    .split(" ")
    .filter((w) => w && !["university", "of", "the", "and"].includes(w))
    .join(" ");
}

export function sameUniversity(a, b) {
  return !!a && !!b && universityKey(a) === universityKey(b);
}

// "Durham University", "University of Leeds", "Queen Mary University of London", "LSE".
const CAMPUS = /\b(?:universit(?:y|ies)|college|school of economics|LSE|UCL)\b/i;

/**
 * The university a campus event is at ("Meet PwC at Durham University"), from
 * its details or the end of its title, or null for everything else.
 */
export function campusOf(l) {
  if (l.kind !== "Event") return null;
  const part = (l.details ?? "").split(" · ").find((p) => CAMPUS.test(p) && p.length < 60);
  const atTitle = /\bat (?:the )?(.+)$/i.exec(l.title)?.[1];
  const name = part ?? (atTitle && CAMPUS.test(atTitle) ? atTitle : null);
  return name ? name.trim().replace(/^the /i, "") : null;
}

/**
 * Whether someone sees a listing, given their university: campus events
 * only at theirs (none until they've chosen one); everything else always.
 */
export function campusAllowed(l, university) {
  const campus = campusOf(l);
  return !campus || sameUniversity(campus, university);
}
