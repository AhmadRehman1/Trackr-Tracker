import { readYears } from "./year-rules.js";

// Shared heuristics for deciding whether a listing is aimed at (or open to)
// first-year undergraduates. Each source applies these to whatever fields it
// has; aggregator searches are fuzzy, so titles are re-checked locally.

// Titles that signal a programme aimed at first years: spring weeks, insight
// days/programmes, discovery/open days, explicit "first year" schemes.
// ("Discover X" as a verb, but "Discovery" only as a programme/day, so that
// e.g. "Customer Insights & Discovery Enablement Lead" doesn't match.)
const FIRST_YEAR_TITLE =
  /spring\s*(week|insight|into|intern|programme|program|scheme|forward|open)|insights?\s*(day|week|programme|program|event|evening|scheme|series)|first[\s-]*year|1st[\s-]*year|\bdiscover\b|discovery\s*(day|programme|program|week|series|scheme|insight|event)|open\s*days?|taster|work\s*experience/i;

// Wording that rules a listing out for first years, even if it also matches
// the above (e.g. "Insight Penultimate Year", "First Year Associate").
const NOT_FIRST_YEAR =
  /penultimate|final[\s-]*year|\bgraduate\b|apprentice|school[\s-]*leaver|sixth[\s-]*form|\byear\s*1[23]\b|first[\s-]*year\s+(associate|analyst|trainee)|\b(manager|director|head of|senior|vice president)\b/i;

// The aggregators mix in teaching, nursing etc.: never listed. Law is only for
// UK Law and clinical research only for UK Engineering (which has science), so
// they're off topic unless the source is reading for that list (`sectors`).
const OFF_TOPIC = /\btrackr academy\b|training contract|pupillage|teaching|nursing/i;
const LAW = /\blaw\b|\blegal\b(?!\s*(?:&|and)\s*general)|solicitor/i;
const CLINICAL = /clinical/i;

function isOffTopic(title, sectors = []) {
  return OFF_TOPIC.test(title) || (LAW.test(title) && !sectors.includes("law")) || (CLINICAL.test(title) && !sectors.includes("engineering"));
}

/** True for a spring week / insight / first-year style title that isn't ruled out. `opts`: as isUnwantedTitle's. */
export function isFirstYearTitle(title, now = new Date(), opts = {}) {
  return FIRST_YEAR_TITLE.test(title) && !isUnwantedTitle(title, now, opts);
}

/**
 * True if the title rules a listing out on its own: not for first years,
 * off-topic, or dated to a month that's already over ("... July 2026").
 * `season` is the year a site says the programme runs in (The Trackr's
 * season 2027): then a stale year in the name ("2026 STEM into Spring")
 * doesn't count against it. `sectors`: the lists it's being read for.
 */
export function isUnwantedTitle(title, now = new Date(), { season = null, sectors = [] } = {}) {
  return NOT_FIRST_YEAR.test(title) || isOffTopic(title, sectors) || mentionsPastMonth(title, now) || (!season && mentionsPastYear(title, now));
}

// Not for someone at university at all, whatever their year.
const NOT_A_STUDENT_ROLE = /apprentice|school[\s-]*leaver|sixth[\s-]*form|\byear\s*1[23]\b|\b(manager|director|head of|senior|vice president)\b/i;

/**
 * The same check for summer internships and placements, which are meant for
 * penultimate-year students (and sometimes other years): "penultimate" in a
 * title is expected there, not a reason to drop it.
 */
export function isUnwantedForAnyYear(title, now = new Date(), { season = null, sectors = [] } = {}) {
  return NOT_A_STUDENT_ROLE.test(title) || isOffTopic(title, sectors) || mentionsPastMonth(title, now) || (!season && mentionsPastYear(title, now));
}

// Internships and placements meant for students, by the words in the title.
const VACATION_SCHEME = /vacation\s*(?:schemes?|placements?)/i;
const OFF_CYCLE = /off[\s-]*cycle/i;
const PLACEMENT = /placement|year\s*in\s*industry|sandwich\s*year|industrial\s*(?:training|year)/i;
const SUMMER = /\bintern(?:ship)?s?\b|summer\s*(?:analyst|programme|program|scheme|vacation)|vacation\s*scheme/i;
// Not a student role, whatever else the title says: graduate schemes (left
// out on purpose), MBA and PhD programmes, and jobs for people with experience.
// Somewhere other than the UK, or a paid programme abroad.
const ABROAD = /\b(?:new york|tokyo|dubai|singapore|hong kong|sydney|toronto|paris|frankfurt|zurich|dublin|madrid|milan|amsterdam|abroad|overseas)\b|\b(?:international|virtual|remote)\s+internships?\b|\bintern\s+group\b/i;
const NOT_A_STUDENT = /\bgraduates?\b|\bgrad\b|\bmba\b|\bph\.?\s?d\b|post[\s-]*doc|summer\s*associate|experienced|full[\s-]*time|permanent|\b(?:lead|principal|associate director)\b/i;

/**
 * "Summer internship", "Off-cycle internship" or "Placement" for a title
 * that's a student internship or placement year, else null. These are
 * mostly for penultimate-year students; first-year schemes (a "Spring
 * Internship") are caught before this by isFirstYearTitle.
 */
/** True for a graduate, MBA, PhD or experienced role, or one abroad: never listed as an internship. */
export function notForStudents(title) {
  return NOT_A_STUDENT.test(title) || ABROAD.test(title);
}

export function studentRoleKind(title, now = new Date(), opts = {}) {
  if (!title || NOT_A_STUDENT.test(title) || ABROAD.test(title) || isUnwantedForAnyYear(title, now, opts)) return null;
  // Law firms' week or two inside the firm (Deloitte and EY call some summer internships this too).
  if (opts.sectors?.includes("law") && VACATION_SCHEME.test(title)) return "Vacation scheme";
  if (OFF_CYCLE.test(title)) return "Off-cycle internship";
  if (PLACEMENT.test(title)) return "Placement";
  if (SUMMER.test(title)) return "Summer internship";
  return null;
}

const N = String.raw`(?:9|1[0-5]|nine|ten|eleven|twelve|thirteen|fourteen|fifteen)`;
// About a year, said of the role itself: "12-month placement", "Intern (12 months)", "a 13 month fixed term contract".
const YEAR_LONG = new RegExp(
  String.raw`\b${N}[\s-]*months?(?:['’]|\b)[\s-]*(?:(?:paid|long|fixed[\s-]*term|full[\s-]*time|industrial|university|undergraduate|student|contract)[\s-]*){0,3}(?:placement|internship|industrial|programme|program|contract|role|ftc)|\b(?:placement|internship|intern)s?\b[^.;]{0,25}\b${N}[\s-]*months?\b|\b(?:sandwich|placement) (?:year|course)|\byear[\s-]*(?:long|out)\b|\byear in industry\b`,
  "i",
);
const SUMMER_ROLE = /\bsummer\s*(?:20\d\d\s*)?(?:placements?|intern(?:ship)?s?|vacation)|\b(?:[6-9]|1[0-3]|six|seven|eight|nine|ten|eleven|twelve)[\s-]*weeks?\b/i;
const MONTHS_LONG = /\b(?:[3-6]|three|four|five|six)\s*(?:-|–|to|or)\s*(?:[5-7]|five|six|seven)[\s-]*months?\b|\b(?:[4-7]|four|five|six|seven)[\s-]*months?[\s-]*(?:paid |long )?(?:placement|internship)\b/i;
const HALF_YEAR = /\blong[\s-]*term internship|\b[4-7]\s*(?:-|–|to|or)?\s*[5-7]?[\s-]*months?\b/i;

/**
 * An internship's or placement's kind by how long it lasts, where its title
 * or advert says: firms call a year's placement an "Intern (12 months)", and
 * nine weeks of summer a "Summer Placement". The title counts first; the
 * advert only when it says one thing. Otherwise the kind it had.
 */
export function kindByLength(kind, title, advert = "") {
  if (!["Summer internship", "Placement"].includes(kind)) return kind;
  const t = String(title ?? "");
  if (/\bsummer\s*(?:20\d\d\s*)?(?:placements?|intern(?:ship)?s?)\b/i.test(t) && !/\bindustrial\b/i.test(t)) return "Summer internship";
  if (YEAR_LONG.test(t)) return "Placement";
  if (kind === "Summer internship" && HALF_YEAR.test(t) && !/\bsummer\b/i.test(t)) return "Off-cycle internship";
  if (kind === "Summer internship" && !/\bsummer\b/i.test(t)) {
    const text = String(advert ?? "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ");
    if (SUMMER_ROLE.test(text)) return kind;
    if (YEAR_LONG.test(text)) return "Placement";
    if (MONTHS_LONG.test(text)) return "Off-cycle internship";
  }
  return kind;
}

/**
 * Only for people doing a master's or PhD: the advert asks for one and has
 * nothing for undergraduates.
 */
export function forPostgraduatesOnly(advert) {
  const text = String(advert ?? "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
  // "Interested in pursuing a PhD", or a page about someone who did one, isn't who it's for.
  if (/interested in (?:pursuing|studying)|\b(?:his|her) (?:master|ph)|undergrad|bachelor|penultimate|\bb\.?sc\b|\bb\.?eng\b|\bm\.?eng\b|\bmsci\b|integrated master|first[\s-]*degree|any degree|degree programme|(?:finish\w*|complet\w*) your degree|(?:first|second|third) year|(?:placement|sandwich) year|year in industry|accredited master|\bnot\b[^.;]{0,60}\b(?:master|ph\.?\s?d|post[\s-]*grad)|\b(?:bs|ba)\b\s*[,/]/i.test(text)) return false;
  return /\b(?:pursuing|enrolled (?:in|on)|studying(?: for| towards)?|working towards|completing|complet(?:ed|e)|hold(?:ing)?|have|designed for|for|expecting to attain|from those studying)\b[^.;]{0,60}\b(?:ph\.?\s?d|doctora(?:l|te)|master['’]?s?(?: degree)?|post[\s-]*graduate (?:students?|degree|qualification))\b/i.test(text);
}

/**
 * Dated to a year that's over ("London Open House 2025"), or to this year's
 * spring once spring is over ("2026 STEM into Spring" in October 2026).
 * A title that also names a later year ("2026/27") is kept.
 */
function mentionsPastYear(title, now) {
  const thisYear = now.getUTCFullYear();
  // An academic year ("2025/26", "2026-27") is over once its September has passed.
  // Only a real academic year: the second part is the next year ("2027 - 24 March" isn't one).
  const range = /\b20(\d\d)\s*[/–-]\s*(?:20)?(\d\d)\b/.exec(title);
  if (range && Number(range[2]) === Number(range[1]) + 1) {
    const end = 2000 + Number(range[2]);
    return end < thisYear || (end === thisYear && now.getUTCMonth() >= 8);
  }
  const years = [...title.matchAll(/\b(20\d\d)\b/g)].map((m) => Number(m[1]));
  if (years.length === 0) return false;
  const latest = Math.max(...years);
  if (latest < thisYear) return true;
  return latest === thisYear && /spring/i.test(title) && now.getUTCMonth() >= 5;
}

const MONTHS = "janfebmaraprmayjunjulaugsepoctnovdec";
// Whole month names or abbreviations only, so "Markets 2026" isn't March.
const MONTH_YEAR =
  /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b\.?,?\s+(20\d\d)\b/gi;

function mentionsPastMonth(title, now) {
  const thisMonth = now.getUTCFullYear() * 12 + now.getUTCMonth();
  for (const m of title.matchAll(MONTH_YEAR)) {
    const month = Number(m[2]) * 12 + MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) / 3;
    if (month < thisMonth) return true;
  }
  return false;
}

/**
 * Academic year (by its starting calendar year) that current first years are
 * in. Recruiting for the next spring's programmes opens over the summer, so
 * the switch-over is August rather than September.
 */
export function academicStartYear(now = new Date()) {
  return now.getUTCMonth() >= 7 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
}

/**
 * True if an eligibility note like "Class of 2028", "2027/28 Grads" or
 * "Final Year" rules out current first years, who graduate in
 * academicStartYear + 3 (or + 4 on a four-year course).
 */
export function eligibilityExcludesFirstYears(eligibility, now = new Date()) {
  if (!eligibility) return false;
  if (/penultimate|final[\s-]*year/i.test(eligibility)) return true;
  if (!/class|grad/i.test(eligibility)) return false;

  const years = [];
  for (const m of eligibility.matchAll(/\b20(\d\d)(?:\s*\/\s*(\d\d))?\b/g)) {
    years.push(2000 + Number(m[1]));
    if (m[2]) years.push(2000 + Number(m[2]));
  }
  if (years.length === 0) return false;
  const firstYearGraduation = academicStartYear(now) + 3;
  return years.every((y) => y < firstYearGraduation);
}

// Programmes for women: listed like any other, with "Women" in the details
// (as The Trackr's "Black Heritage" ones are), so people can find them.
const FOR_WOMEN = /\bwom[ae]n['’]?s?\b|\bfemales?\b|\bgirls?\b/i;

/** True for a programme for women ("Women in Trading Spring Week", eligibility "Female"). */
export function isForWomen(title, eligibility = null) {
  return FOR_WOMEN.test(title) || FOR_WOMEN.test(eligibility ?? "");
}

/**
 * True when a listing says it's open to first years: its title ("Spring
 * Week", "Step into Summer", "2029 Grads"), what its eligibility or notes
 * say, read sentence by sentence as a description is (src/years.js: "Not
 * open to first years" and "1st year master's" don't count), or a title
 * naming a summer two years away (first years apply now for summer 2028).
 * A graduation year ("graduating 2028") counts only as readYears reads it,
 * and an academic year ("Placement 2027/28") by the year it starts.
 */
export function hasFirstYearSignal(title, extra = "", now = new Date()) {
  if (isFirstYearTitle(title, now)) return true;
  const said = readYears([title, extra].filter(Boolean).join(". "), now);
  if (said) return said.first;
  if (/\bstep into\b|\bimmersion\b/i.test(title)) return true;
  // A summer or internship two years away, named in the title (not a graduation year, which readYears has had).
  if (/grad|class of|leavers?/i.test(title)) return false;
  const start = academicStartYear(now);
  const years = [...String(title).matchAll(/\b(20\d\d)(?:\s*[/–-]\s*(?:20)?\d\d)?\b/g)].map((m) => Number(m[1]));
  return years.some((y) => y >= start + 2);
}

// Before the title or after it, always set apart by a dash or colon. As the website's (site/app/src/lib/dates.js).
const REGISTER_INTEREST = /^\s*register\s+(?:your\s+)?interest\s*[-–:]\s*|\s*[-–:]\s*register\s+(?:your\s+)?interest\s*$/i;

/**
 * "Register Your Interest - Discover EY Insight Programme 2027" or "Audit
 * Placement - Register your interest": the title without those words, or null
 * if it hasn't got them. These aren't open yet.
 */
export function registerInterestTitle(title) {
  return REGISTER_INTEREST.test(title ?? "") ? title.replace(REGISTER_INTEREST, "") || null : null;
}

/** Short type label for the email, from the title when a site has no type field. */
export function kindFromTitle(title, fallback = "Programme") {
  if (/work\s*experience|micro[\s-]*intern|\baccelerator\b|virtual\s*(experience|internship)/i.test(title)) return "Work experience";
  // A competition ("Central Bank Challenge") is a one-off event, not a spring week.
  if (/\bchallenge\b|\bcompetition\b|case[\s-]*study\s+(challenge|competition)/i.test(title)) return "Event";
  // Summer internships, vacation schemes and the like (some sites file
  // these with spring weeks), but not a "Spring Internship" or a short
  // "Micro-Internship".
  if (
    /\bintern(ship)?s?\b|summer|vacation\s*scheme|placement|off[\s-]*cycle/i.test(title) &&
    !/spring\s*(week|insight|intern)|micro[\s-]*intern|insight|open\s*days?|discover/i.test(title)
  ) {
    return "Internship";
  }
  // A single day, even in spring, is an insight day.
  if (/insight\s*day\b|open\s*day\b/i.test(title)) return "Insight day";
  // Before "event": "Spring Insight Event" is a multi-day programme.
  if (/spring/i.test(title)) return "Spring week";
  if (/\bevent|evening|webinar|networking|showcase|masterclass|master class/i.test(title)) return "Event";
  if (/insight\s*days?\b|open\s*days?|discovery\s*days?/i.test(title)) return "Insight day";
  if (/insight|discover/i.test(title)) return "Insight programme";
  return fallback;
}

// Places with a UK name elsewhere, taken out before looking for UK ones:
// "Sydney, New South Wales" isn't in Wales, nor "London, Ontario" in London.
const UK_LOOKALIKES =
  /\bnew south wales\b|\bnew england\b|\bnew york\b|\bnew jersey\b|\bnew hampshire\b|\b(?:london|cambridge|birmingham|manchester|reading|oxford|bristol|richmond|portsmouth|plymouth|durham|lancaster|york|worcester|newcastle|perth|halifax|lincoln|hamilton|boston)\b,?\s*(?:ontario|on\b|canada|ky\b|kentucky|ma\b|mass(?:achusetts)?\b|al\b|alabama|nh\b|ct\b|connecticut|pa\b|pennsylvania|oh\b|ohio|ms\b|mississippi|tn\b|tennessee|nc\b|north carolina|va\b|virginia|ri\b|me\b|maine|nsw\b|wa\b|western australia|australia|nova scotia|ns\b|nebraska|ne\b|new zealand)/gi;

const UK_PLACE = new RegExp(
  [
    String.raw`united kingdom|\bu\.?k\.?\b|great britain|\bbritain\b|\bengland\b|\bscotland\b|\bwales\b|northern ireland`,
    // Cities and towns with firms' offices and students' placements.
    String.raw`\b(?:london|edinburgh|glasgow|manchester|birmingham|leeds|bristol|belfast|cambridge|oxford|newcastle|cardiff|nottingham|reading|sheffield|liverpool|stirling|aberdeen|dundee|inverness|swansea|newport|leicester|coventry|southampton|portsmouth|brighton|bournemouth|exeter|plymouth|bath|cheltenham|gloucester|swindon|basingstoke|milton keynes|northampton|peterborough|norwich|ipswich|chelmsford|colchester|luton|watford|st albans|slough|guildford|woking|crawley|canterbury|maidstone|chester|warrington|bolton|preston|blackpool|lancaster|hull|york|harrogate|bradford|huddersfield|wakefield|sunderland|middlesbrough|durham|derby|stoke|wolverhampton|telford|worcester|hereford|knutsford|solihull|edinburgh park|canary wharf|the city of london|bracknell|farnborough|crewe|chorley)\b`,
    // Counties, and a postcode ("EC2M 4AA").
    String.raw`\b(?:surrey|kent|essex|sussex|hampshire|berkshire|hertfordshire|buckinghamshire|oxfordshire|cheshire|lancashire|yorkshire|merseyside|midlands|cumbria|devon|cornwall|dorset|somerset|wiltshire|norfolk|suffolk|northumberland|lanarkshire|fife|lothian)\b`,
    String.raw`\b[A-Z]{1,2}\d[A-Z\d]?\s+\d[A-Z]{2}\b`,
  ].join("|"),
  "i",
);

// Somewhere else: countries, US states and the cities firms recruit in most.
const ABROAD_PLACE = new RegExp(
  [
    String.raw`\b(?:united states|usa|u\.s\.a?\.?|america|canada|(?<!northern )ireland|france|germany|deutschland|netherlands|holland|belgium|luxembourg|switzerland|spain|italy|portugal|poland|sweden|norway|denmark|finland|austria|czech(?:ia| republic)?|slovakia|hungary|romania|bulgaria|greece|cyprus|malta|turkey|estonia|latvia|lithuania|ukraine|india|china|hong kong|singapore|japan|korea|taiwan|malaysia|indonesia|thailand|vietnam|philippines|australia|new zealand|south africa|nigeria|kenya|egypt|morocco|uae|united arab emirates|saudi arabia|qatar|bahrain|kuwait|israel|brazil|mexico|argentina|chile|colombia|peru)\b`,
    String.raw`\b(?:new york|nyc|boston|chicago|san francisco|los angeles|seattle|houston|dallas|austin|miami|atlanta|denver|philadelphia|charlotte|washington,? d\.?c\.?|toronto|montreal|vancouver|calgary|dublin|cork|galway|paris|lyon|frankfurt|munich|berlin|hamburg|düsseldorf|dusseldorf|cologne|stuttgart|amsterdam|rotterdam|the hague|brussels|zurich|zürich|geneva|basel|lausanne|madrid|barcelona|milan|rome|lisbon|porto|warsaw|krakow|kraków|wroclaw|prague|budapest|bucharest|vienna|stockholm|oslo|copenhagen|helsinki|athens|istanbul|tallinn|mumbai|bangalore|bengaluru|hyderabad|pune|chennai|delhi|gurgaon|gurugram|gandhinagar|gift city|noida|kolkata|shanghai|beijing|shenzhen|tokyo|seoul|taipei|kuala lumpur|jakarta|bangkok|manila|sydney|melbourne|brisbane|auckland|johannesburg|cape town|dubai|abu dhabi|sofia|bratislava|la jolla|san diego|cleveland|baltimore|pittsburgh|detroit|minneapolis|salt lake city|greenwich,? ct|palo alto|menlo park|mountain view|cupertino|riyadh|doha|tel aviv|sao paulo|são paulo|mexico city|buenos aires)\b`,
  ].join("|"),
  "i",
);
// US states written as the two-letter code after a city ("Cambridge, MA").
const US_STATE = /,\s*(?:A[KLRZ]|C[AOT]|D[CE]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY])\b(?!\s*\d[A-Z]{2})/;

/**
 * "uk", "abroad" or "unknown" for a listing's location text. A UK place
 * anywhere in it wins ("London; New York" is open in London). It's abroad
 * when it names somewhere else (a country, a US state, a city) and nowhere
 * in the UK. Empty, or only somewhere vague ("EMEA", "Europe", "Remote",
 * "Multiple locations", or a UK town not known here) is unknown.
 */
export function locationCountry(location) {
  const text = String(location ?? "").trim();
  if (!text) return "unknown";
  const rest = text.replace(UK_LOOKALIKES, " ");
  if (UK_PLACE.test(rest)) return "uk";
  if (rest !== text || ABROAD_PLACE.test(rest) || US_STATE.test(rest)) return "abroad";
  return "unknown";
}

/**
 * True unless a listing's location is somewhere other than the UK (see
 * locationCountry): UK, pan-European, remote and unknown locations are kept,
 * since the sites are searched for UK listings to begin with.
 */
export function isUkLocation(location) {
  return locationCountry(location) !== "abroad";
}

// "Candidates must have permanent, unrestricted U.S. work authorization": asked
// for outright, not "for our US offices" or "if you'd like to work in the US".
const US = String.raw`(?:the )?(?:us|usa|united states(?: of america)?)`;
const US_WORK_PERMIT = new RegExp(
  [
    String.raw`\b(?:must|required to|need to|needs to|have to|only)\b[^.;]{0,60}\b${US} (?:work authori[sz]ation|work permit|employment authori[sz]ation)\b`,
    String.raw`\b(?:must|required to|need to|needs to|have to|only)\b[^.;]{0,60}\b(?:(?:authori[sz]ed|eligible|permitted|legally able|right) to work|able to (?:legally work|work legally))(?: \w+){0,3} in ${US}\b(?!\s*(?:or|and|\/|,)\s*(?:the )?(?:uk|united kingdom|eu)\b)`,
    String.raw`\b${US} (?:work|employment) authori[sz]ation (?:is )?(?:required|essential)\b`,
  ].join("|"),
);
// The sentence is about some of the applicants, or about the UK as well.
const SOME_APPLICANTS = /\bif\b|\bfor (?:our |the |all |any )?(?:us|usa|united states|american?)\b|\b(?:us|united states|new york)[\s-]+(?:based )?(?:roles?|positions?|offices?|locations?|applicants?|candidates?|internships?)\b|\bfor (?:roles?|positions?|internships?|applicants?|candidates?|those)\b|\b(?:uk|united kingdom)\b|\bnot (?:be )?required\b/;

/**
 * True when an advert asks everyone for permission to work in the US: a job
 * there, however a site listed it (Oliver Wyman's actuarial internship, "Lenox",
 * on TargetJobs). One that only mentions the US, or asks it for the firm's US
 * roles, isn't.
 */
export function needsUsWorkPermit(text) {
  const plain = String(text ?? "")
    .replace(/<[^>]+>|&nbsp;/g, " ")
    .replace(/\bu\.\s?s\.(?:\s?a\.)?/gi, "US")
    .toLowerCase();
  return plain.split(/(?<=[.!?;])\s+|\n+/).some((s) => US_WORK_PERMIT.test(s) && !SOME_APPLICANTS.test(s));
}

/**
 * Reduces a company name to comparable words, so "JPMorgan Chase & Co." and
 * "J.P. Morgan" or "Rothschild & Co" and "Rothschild & Co." line up.
 */
export function companyKey(name) {
  const key = (name ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/\b(the|and|co|company|group|plc|llp|llc|ltd|limited|inc|lp|holdings)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return SAME_FIRM[key] ?? key;
}

// Other spellings sites use for the same firm, as companyKey reduces them,
// so they're one firm: listed under one name, and their copies of the same
// programme found.
const SAME_FIRM = {
  "financial conduct authority": "fca",
  "financial conduct authority fca": "fca",
  "mufg bank": "mufg",
  "bny mellon": "bny",
  "bank of new york mellon": "bny",
  "bank of new york mellon corporation": "bny",
  td: "td securities",
  "td bank": "td securities",
  "td bank securities": "td securities",
  "capgemini uk": "capgemini",
  "alpha sights": "alphasights",
  sw: "s w",
  "s w uk": "s w",
  "qube rt": "qube research technologies",
  qrt: "qube research technologies",
  // Found 7 Dec 2026: one firm under two names on the site.
  jpmorganchase: "j p morgan",
  jpmorgan: "j p morgan",
  "jpmorgan chase": "j p morgan",
  "jp morgan chase": "j p morgan",
  "j p morgan chase": "j p morgan",
  "jp morgan": "j p morgan",
  jpmc: "j p morgan",
  "aon corporation": "aon",
  "aon uk": "aon",
  "quadrature capital": "quadrature",
  "paragon banking": "paragon",
  "paragon bank": "paragon",
  // Amazon Web Services' UK branch is how some sites name Amazon's own adverts (amazon.jobs).
  "aws emea sarl uk branch": "amazon",
  "aws emea sarl": "amazon",
  "amazon uk services": "amazon",
  "knorr bremse rail systems uk": "knorr bremse",
  "knorr bremse rail systems": "knorr bremse",
  "national energy system operator": "neso",
  "national energy system operator neso": "neso",
  "lane clark peacock": "lcp",
  // Found 26 Dec 2026, reading for UK Tech, Law and Engineering: names TargetJobs makes from a firm's board.
  mbdacareers: "mbda",
  "american honda motor": "honda motor europe",
  lockheedmartin: "lockheed martin",
  "ncratleos ext intern emea": "ncr atleos",
  "amey information services": "amey",
  "abbott newark pressure vessels": "abbott",
  "agilent technologies lda uk": "agilent technologies",
  "surbana jurong private": "robert bird",
  "wartsila oyj abp": "wartsila",
  "semtech semtechcareers": "semtech",
  "takeda pharmaceuticals": "takeda",
  "palantir technologies": "palantir",
  "keysight technologies": "keysight",
  "severn trent water": "severn trent",
  "westinghouse electric": "westinghouse",
  "exl service": "exl",
  analog: "analog devices",
  "farrans recruitment team": "farrans construction",
  legalandgeneral: "legal general",
  "fritz egger og": "egger",
  "fritz egger gmbh og": "egger",
  "pg global": "p g",
  "pg 1000": "p g",
  "procter gamble": "p g",
  stemtech: "semtech",
  "allianz technology se": "allianz insurance",
  "hitachi capital": "hitachi europe",
};

// The one name a firm is shown under, whichever spelling a site used, by its
// companyKey ("MUFG Bank, Ltd." and "MUFG" are both MUFG).
const FIRM_NAMES = {
  mufg: "MUFG",
  bny: "BNY",
  "td securities": "TD Securities",
  capgemini: "Capgemini",
  alphasights: "AlphaSights",
  "s w": "S&W",
  "qube research technologies": "Qube Research & Technologies",
  "j p morgan": "J.P. Morgan",
  aon: "Aon",
  quadrature: "Quadrature",
  paragon: "Paragon",
  amazon: "Amazon",
  "knorr bremse": "Knorr-Bremse",
  "platinum peak": "Platinum Peak",
  neso: "NESO",
  lcp: "LCP",
  // How the firms write their own names.
  crowdstrike: "CrowdStrike",
  bp: "BP",
  hubspot: "HubSpot",
  mbda: "MBDA",
  "honda motor europe": "Honda Motor Europe",
  "lockheed martin": "Lockheed Martin",
  "ncr atleos": "NCR Atleos",
  amey: "Amey",
  abbott: "Abbott",
  "agilent technologies": "Agilent Technologies",
  "robert bird": "Robert Bird Group",
  wartsila: "Wärtsilä",
  semtech: "Semtech",
  takeda: "Takeda",
  palantir: "Palantir",
  keysight: "Keysight",
  "severn trent": "Severn Trent",
  westinghouse: "Westinghouse",
  exl: "EXL",
  "legal general": "Legal & General",
  "p g": "P&G",
  "allianz insurance": "Allianz Insurance",
  "hitachi europe": "Hitachi Europe",
  "analog devices": "Analog Devices",
  "farrans construction": "Farrans Construction",
  "mccain foods": "McCain Foods",
};

// Legal endings ("Ltd.", ", Inc", "(UK Branch)") that aren't how a firm is known.
const LEGAL_ENDING = /(?:,?\s+(?:ltd\.?|limited|inc\.?|llc|gmbh|s\.?a\.?r\.?l\.?|\(uk(?: branch)?\)|uk branch)|\s+\(uk(?: branch)?\))+\s*$/i;

/** A firm's name without its legal ending: "PRGX Global, Inc" -> "PRGX Global", "Upvest GmbH" -> "Upvest". */
export function tidyFirmName(name) {
  const tidy = String(name ?? "").trim().replace(LEGAL_ENDING, "").trim();
  return tidy || String(name ?? "").trim();
}

/** The name a firm is always shown under, by its companyKey, or null to keep the first site's spelling. */
export function firmDisplayName(key) {
  return FIRM_NAMES[key] ?? null;
}

/**
 * True if two listings look like the same programme, as posted on different
 * sites: same firm, and titles sharing most of their words once years and
 * filler are dropped ("2027 Spring Insight Event - EMEA" vs "Spring Insight
 * Event - EMEA 2027").
 */
/**
 * A job board's own job, the same whichever site links to it or how: for
 * Workday, the tenant and the job's number (".../job/London/Actuarial-
 * Summer-Internship---2027_R26_1214" with or without "/en-US", the
 * location or a ?query is "archgroup R26_1214"); for Greenhouse, its job's
 * number (.../jobs/6152695004 on either of its sites, the form a site embeds,
 * or ?gh_jid=6152695004 on the firm's own page); for Oracle, the board and
 * the job's number, whichever of the firm's sites it's on. Null for anything else,
 * where the same page can hold many programmes (a careers page).
 */
export function jobPosting(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase();
  // Goldman Sachs: higher.gs.com/roles/170901 is its Oracle board's .../job/170901.
  const gs = host === "higher.gs.com" ? /^\/roles\/(\d+)/.exec(u.pathname) : /^hdpc\.fa\.[^.]+\.oraclecloud\.com$/.test(host) ? /\/job\/(\d+)/.exec(u.pathname) : null;
  if (gs) return `goldman ${gs[1]}`;
  // Marsh McLennan's own careers site, in front of its Workday board ("mmc"): .../job/R_363208/NERA-Summer-Intern-2027-London.
  const mmc = host === "careers.marsh.com" ? /\/job\/(R_\d+)/i.exec(u.pathname) : null;
  if (mmc) return `mmc ${mmc[1].toLowerCase()}`;
  const inPath = /(?:^|\.)greenhouse\.io$/.test(host) ? (/\/jobs\/(\d+)/.exec(u.pathname)?.[1] ?? u.searchParams.get("token")) : null;
  const greenhouse = inPath ?? u.searchParams.get("gh_jid");
  if (/^\d{5,}$/.test(greenhouse ?? "")) return `greenhouse ${greenhouse}`;
  const oracle = /\.oraclecloud\.com$/.test(host) ? /\/job\/(\d+)/.exec(u.pathname) : null;
  if (oracle) return `${host} ${oracle[1]}`;
  const tenant = /^([^.]+)\.wd\d+\.myworkdayjobs\.com$/i.exec(u.hostname)?.[1];
  if (!tenant) return null;
  const parts = u.pathname.split("/").filter(Boolean);
  if (parts.at(-1) === "apply") parts.pop();
  const i = parts.findIndex((p) => p === "job" || p === "details");
  const last = i >= 0 ? parts.at(-1) : null;
  // "..._R_363208-2" is the same job posted again (another office, the same programme).
  const id = last?.includes("_") ? last.slice(last.indexOf("_") + 1).replace(/-\d{1,2}$/, "") : null;
  return id ? `${tenant.toLowerCase()} ${id.toLowerCase()}` : null;
}

export function isSameProgramme(a, b, { strict = false } = {}) {
  if (!isKnownCompany(a.company, new Set([companyKey(b.company)]))) return false;
  // Different years are different programmes ("Spring Insight 2025" isn't "Spring Insight 2027").
  const yearsOf = (t) => new Set((t.match(/\b20\d\d\b/g) ?? []).map(Number));
  const ya = yearsOf(a.title);
  const yb = yearsOf(b.title);
  if (ya.size && yb.size && ![...ya].some((y) => yb.has(y))) return false;
  // "Spring Insights at JPMorganChase" on one site is "Spring Insights" on another.
  const keys = [companyKey(a.company), companyKey(b.company)];
  const isFirmWord = (w) =>
    keys.some((k) => {
      const squashed = k.replace(/ /g, "");
      return k.split(" ").includes(w) || (w.length > 3 && (w.includes(squashed) || squashed.includes(w)));
    });
  const notFirm = (words) => new Set([...words].filter((w) => !isFirmWord(w)));
  const ta = notFirm(titleWords(a.title));
  const tb = notFirm(titleWords(b.title));
  if (ta.size === 0 || tb.size === 0) return false;
  const shared = [...ta].filter((w) => tb.has(w)).length;
  // Strict (used to drop closed programmes everywhere): near-identical titles only.
  return shared / (ta.size + tb.size - shared) >= (strict ? 0.9 : 0.75);
}

// Most programmes are in London, so sites differ on whether they say so.
const FILLER_WORDS = new Set(["the", "a", "an", "and", "of", "in", "at", "for", "to", "with", "uk", "london", "emea"]);

export function titleWords(title) {
  return new Set(
    title
      .toLowerCase()
      // "Spring Insight (2027) (via Wiser)": who posted it isn't part of the programme.
      .replace(/\(via [^)]*\)/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .split(" ")
      .map((w) => w.replace(/^program$/, "programme").replace(/(insight|day|week|event|programme)s$/, "$1"))
      .filter((w) => w.length > 1 && !/^\d+$/.test(w) && !FILLER_WORDS.has(w)),
  );
}

/**
 * True if `name` is the same firm as one of `knownKeys` (from companyKey):
 * an exact match ignoring spaces, one name continuing the other ("MUFG" /
 * "MUFG Bank", "JP Morgan" / "JPMorgan Chase"), but not a short name that
 * merely starts another word ("IG" / "Ignite").
 */
/** True if, ignoring spaces, `text`'s first `n` letters end at the end of a word. */
function wordEndsAt(text, n) {
  let letters = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === " ") continue;
    letters++;
    if (letters === n) return i === text.length - 1 || text[i + 1] === " ";
  }
  return false;
}

export function isKnownCompany(name, knownKeys) {
  const key = companyKey(name);
  if (!key) return true; // nothing to compare, so don't flag it
  if (knownKeys.has(key)) return true;
  const compact = key.replace(/ /g, "");
  for (const known of knownKeys) {
    const knownCompact = known.replace(/ /g, "");
    if (compact === knownCompact) return true;
    const [shorter, longer] = known.length < key.length ? [known, key] : [key, known];
    if (`${longer} `.startsWith(`${shorter} `)) return true;
    // "JP Morgan" / "JPMorgan Chase": the shorter name, run together, then a
    // new word ("Marsh" isn't "Marshall Wace", nor "Citi" "Citizens Advice").
    const [shortK, longK] = known.length < key.length ? [known, key] : [key, known];
    const shortC = shortK.replace(/ /g, "");
    if (shortC.length >= 4 && longK.replace(/ /g, "").startsWith(shortC) && wordEndsAt(longK, shortC.length)) return true;
  }
  return false;
}
