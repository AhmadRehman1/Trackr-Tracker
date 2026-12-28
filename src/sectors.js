// Which of the site's four lists each listing is in (site/app/src/lib/sectors.js):
// UK Finance, UK Tech, UK Law and UK Engineering (with science). A source says
// what it can ("sectors" on its entries); this adds what the title, firm and
// tags say, and works out the rest.
import { companyKey } from "./filters.js";
import { SECTOR_IDS } from "../site/app/src/lib/sectors.js";

/** The ids in the site's order, without repeats. */
export const inOrder = (ids) => SECTOR_IDS.filter((id) => ids.includes(id));

/** Adds `more` to the lists an entry is in. */
export function addSectors(e, more = []) {
  e.sectors = inOrder([...(e.sectors ?? []), ...more]);
  return e;
}

/**
 * A programme two sites list, or one site lists twice, is in every list
 * either copy is in: found under Engineering on one and Finance on another,
 * it's in both.
 */
export function shareSectors(entries) {
  for (const e of entries) {
    let root = e.duplicateOf;
    for (let hops = 0; root?.duplicateOf && hops < 10; hops++) root = root.duplicateOf;
    if (root && root !== e && e.sectors?.length) addSectors(root, e.sectors);
  }
}

/**
 * A firm's own careers board doesn't say which list its programmes are for,
 * so they go where the other sites put that firm (Lubrizol's: Engineering).
 * A firm no other site has goes where its board was put (`sectors` in BOARDS,
 * src/sources/firm-boards.js), else in UK Finance, which the boards were
 * first chosen for. Run after shareSectors, before the tags.
 */
export function sectorsFromFirms(entries) {
  const byFirm = new Map();
  for (const e of entries) {
    if (!e.sectors?.length) continue;
    const key = companyKey(e.company);
    byFirm.set(key, inOrder([...(byFirm.get(key) ?? []), ...e.sectors]));
  }
  for (const e of entries) {
    if (e.sectors?.length) continue;
    e.sectors = byFirm.get(companyKey(e.company)) ?? inOrder(e.boardSectors ?? ["finance"]);
    e.fromFirm = true;
  }
}

// Jobs in an engineering, science or tech firm that aren't engineering,
// science or tech, which job sites file under every sector the firm ticks.
const OFFICE_JOB =
  /\b(?:marketing|brand|sales|retail|store|hr|human resources|people|talent|recruitment|communications?|pr|events?|customer|business support|procurement|buying|merchandis\w+|branding|apparel|press|membership|bids?|collections|project associate|business (?:capture|development)|government affairs|public affairs|content|pre-launch|management placement|area manager|finance|financial|accounting|accountan\w+|legal|law|market access|commercial|portfolio management|programme management|teaching|graphic|fashion|veterinary|vet|salesforce)\b/i;
const TECH_TITLE =
  /technolog|\btech\b|software|developer|\bdev ?ops\b|\bsre\b|cyber|cloud|\bdata\b|analytics|machine learning|\bml\b|\bai\b|artificial intelligence|comput(?:er|ing)|digital|\bit\b (?:\w+ ){0,2}(?:support|project|placement|intern|internship|risk|relationship|operat\w+|business|service\w*|summer|industrial)|information (?:security|systems|technology)|network(?:ing)? (?:engineer|security)|programmer|full[\s-]*stack|front[\s-]*end|back[\s-]*end|firmware|\bux\b|technical support/i;
/** Whether a title belongs under UK Engineering (and science) when a job site's own sector is all there is to go on. */
export const fitsEngineering = (title) => !OFFICE_JOB.test(title ?? "");
/** The same for UK Tech, which job sites file almost anything under ("Supply Chain Placement"): the title has to say so. */
export const fitsTech = (title) => TECH_TITLE.test(title ?? "") && !OFFICE_JOB.test(title ?? "");
/** The same for UK Law. */
export const fitsLaw = (title) => /\blaw\b|\blegal\b(?!\s*(?:&|and)\s*general)|solicitor|vacation\s*(?:scheme|placement)|paralegal|barrister|intellectual property|patent/i.test(title ?? "");

/** The lists a job site's sectors come to, once each is checked against the title. UK Finance is taken as it says. */
export function sectorsThatFit(ids, title) {
  return inOrder(ids.filter((id) => id === "finance" || { law: fitsLaw, tech: fitsTech, engineering: fitsEngineering }[id](title)));
}

const LAW_TITLE = /\blaw\b|\blegal\b(?!\s*(?:&|and)\s*general)|solicitor|vacation\s*schemes?\b.*\blaw|paralegal/i;

// Firms in finance, whose software internships are finance as well as tech.
const FINANCE_FIRMS = ["Bank", "Boutique bank", "Trading firm", "Hedge fund", "Asset manager", "Private equity or VC", "Accountancy firm", "Big Four", "Consultancy", "Insurer", "Fintech", "Exchange or data firm"];
// Finance firms with no type of their own in the tags, by name.
const FINANCE_NAME =
  /\b(?:capital|securities|trading|insurance|investments?|asset management|financial|bank|reinsurance|life re)\b|^bgc\b|stonex|\btalos\b|clearwater analytics|addepar|cambridge associates|\bripple\b|blockchain\.com|xantium|trayport|national wealth fund|^cfc\b|aventum|arctic lake|glencore|acturis/i;
// Consultancies of engineers, not of business.
const ENGINEERS = /cambridge consultants|frazer-nash|^ttp\b/i;
const inFinance = (e) => !ENGINEERS.test(e.company ?? "") && (FINANCE_NAME.test(e.company ?? "") || (e.tags ?? []).some((t) => FINANCE_FIRMS.includes(t)));
// Areas that make a role finance wherever it is (Amazon's finance internship).
const FINANCE_AREAS = ["Investment banking", "Markets and trading", "Quant", "Asset management", "Hedge funds", "Private equity", "Venture capital", "Wealth management", "Corporate banking", "Audit and accounting", "Tax", "Deals", "Actuarial", "Insurance"];

/**
 * What a listing's tags and title add, and take away. A bank's software
 * internship is in UK Finance and UK Tech; the same at a tech firm is only
 * in UK Tech, unless The Trackr's own Finance list has it (`financeList`).
 */
export function sectorsFromTags(e) {
  const tags = e.tags ?? [];
  const has = (list) => tags.some((t) => list.includes(t));
  // Only the firm said which lists: what the role is says better. Goldman has
  // tech roles, but its private equity one isn't; Oxford Nanopore's lab roles are science.
  if (e.fromFirm) {
    const role = [has(FINANCE_AREAS) && "finance", has(["Technology", "Data and AI"]) && "tech", has(["Engineering", "Science and research"]) && "engineering"].filter(Boolean);
    if (role.length) e.sectors = inOrder([...role, ...(e.sectors.includes("finance") && inFinance(e) ? ["finance"] : [])]);
    else if (e.sectors.includes("finance") && inFinance(e)) e.sectors = ["finance"];
  }
  // A finance role at a tech firm isn't a tech role.
  if (has(["Technology", "Data and AI"]) || (has(["Tech company"]) && !has(FINANCE_AREAS))) addSectors(e, ["tech"]);
  if (e.sectors?.includes("tech")) {
    if (inFinance(e)) addSectors(e, ["finance"]);
    else if (!e.financeList && !tags.some((t) => FINANCE_AREAS.includes(t))) e.sectors = e.sectors.filter((s) => s !== "finance");
  }
  if (tags.includes("Engineering") || tags.includes("Science and research")) addSectors(e, ["engineering"]);
  // A finance firm's or a finance role a job site also ticked as engineering ("Risk & Compliance" at M&G).
  else if (e.sectors?.includes("finance") && (inFinance(e) || tags.some((t) => [...FINANCE_AREAS, "Risk and compliance", "Research and economics"].includes(t)))) e.sectors = e.sectors.filter((s) => s !== "engineering");
  if (LAW_TITLE.test(e.title ?? "")) addSectors(e, ["law"]);
  return e;
}
