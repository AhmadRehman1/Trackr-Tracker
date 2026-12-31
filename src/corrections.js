// Dates and closures checked on the firm's own page, where a site we read
// had them wrong. The daily run applies these to every copy of the listing,
// whichever site it came from, right after the hand checks
// (src/hand-checked.js), so the fix survives the next scrape. Each names the
// listing by the firm's job posting (a Workday or Marsh McLennan job number,
// see jobPosting in src/filters.js) where it has one, else by its page, or by
// the firm and exact title:
//   deadline   the firm's own closing date ("YYYY-MM-DD"): it replaces the site's
//   closed     the firm says it's closed (or it isn't for students): it's dropped
//   checked    when, and where, it was checked
// A correction stops applying after `until` (default CORRECTIONS_UNTIL), as
// firms reuse titles and pages for next year's round.
import { companyKey, jobPosting } from "./filters.js";
import { today } from "./dates.js";

export const CORRECTIONS_UNTIL = "2027-03-31";

// From the QA pass of 7 Dec 2026 (the firms' own Workday boards, read by hand
// that night: data/workday.json), and Bank of America's own pages.
export const CORRECTIONS = [
  // Barclays' summer internships in Knutsford, Northampton and Manchester say "The closing date for applications is 27 November 2026",
  // but its careers site (search.jobs.barclays) has them live again from 30 November with that text left in, and TargetJobs gives
  // 31 December. Manchester's was dropped here as closed from 7 to 31 Dec by mistake; noted so nobody "closes" them again.
  // "You'll have completed (or be in your final year of) a postgraduate qualification (Master's degree or higher)".
  {
    firm: "Barclays",
    title: "Quantitative Finance Associate Off Cycle Internship Programme 2027 London",
    url: "https://barclays.wd3.myworkdayjobs.com/External_Career_Site_Barclays/job/Canary-Wharf-1-Churchill-Place/Quantitative-Finance-Associate-Off-Cycle-Internship-Programme-2027-London_JR-0000124685",
    closed: "only for people with a master's degree or higher",
    checked: "2026-12-31, Barclays' careers site",
  },
  // "studying for your MSc" and "Be a student at Imperial College London".
  {
    firm: "Lloyds Banking Group",
    title: "Imperial Work Placements - Regional",
    url: "https://lbg.wd3.myworkdayjobs.com/Undergraduate_careers/job/Leeds-Wellington-Place/Imperial-Work-Placements---Regional_166436",
    closed: "only for MSc students at Imperial College London",
    checked: "2026-12-31, Lloyds' Workday board",
  },
  {
    firm: "Lloyds Banking Group",
    title: "Imperial Work Placements",
    url: "https://lbg.wd3.myworkdayjobs.com/Undergraduate_careers/job/London/Imperial-Work-Placements_166432",
    closed: "only for MSc students at Imperial College London",
    checked: "2026-12-31, Lloyds' Workday board",
  },
  // The Trackr said 28 Dec; M&G's Workday advert says 31 Dec 2026.
  {
    firm: "M&G",
    title: "Finance Internship",
    url: "https://mgpru.wd3.myworkdayjobs.com/mandgprudential/job/Edinburgh/Finance-Internship--Edinburgh-_R20812",
    deadline: "2026-12-31",
    checked: "2026-12-07, M&G's Workday board",
  },
  // The Trackr said 4 Jan 2027; M&G's Workday advert says 31 Dec 2026.
  {
    firm: "M&G",
    title: "Technology Internship",
    url: "https://mgpru.wd3.myworkdayjobs.com/mandgprudential/job/London/Technology-Internship--London-_R20891",
    deadline: "2026-12-31",
    checked: "2026-12-07, M&G's Workday board",
  },
  // The Trackr had no date; Oliver Wyman's advert (Marsh McLennan's Workday) says 15 Jan 2027.
  {
    firm: "Oliver Wyman",
    title: "Summer Internship 2027",
    url: "https://careers.marsh.com/global/en/job/R_363389/Oliver-Wyman-Summer-Internship-2027-London",
    deadline: "2027-01-15",
    checked: "2026-12-07, Marsh McLennan's Workday board",
  },
  // MUFG's Markets Engineering summer analyst programme closed on 29 Nov; the site had no date.
  {
    firm: "MUFG",
    title: "2027 Summer Internship Programme: Markets Engineering",
    url: "https://mufgub.wd3.myworkdayjobs.com/en-US/MUFG-EarlyCareers/job/London/XMLNAME-2027-MUFG-UK-Summer-Analyst-Programme--Global-Markets---Markets-Engineering_10080069-WD",
    closed: "closed 29 Nov 2026",
    checked: "2026-12-07, MUFG's Workday board (no longer listed)",
  },
  // The insight day was on 30 Sep 2026 and applications closed on 23 Sep.
  {
    firm: "MUFG",
    title: "2027 MUFG Insight Event - Breaking Barriers: Social Mobility Insight Day (in person)",
    url: "https://mufgub.wd3.myworkdayjobs.com/en-US/MUFG-EarlyCareers/job/London/XMLNAME-2027-MUFG-Insight-Event---Breaking-Barriers--Social-Mobility-Insight-Day--in-person-_10078593-WD",
    closed: "the event was on 30 Sep 2026",
    checked: "2026-12-07, MUFG's Workday board (no longer listed)",
  },
  // For Year 12 and 13 school pupils, not university students.
  {
    firm: "MUFG",
    title: "2027 UK MUFG Work Experience Programme",
    url: "https://mufgub.wd3.myworkdayjobs.com/en-US/MUFG-EarlyCareers/job/London/XMLNAME-2027-UK-MUFG-Work-Experience-Programme_10081210-WD",
    closed: "for Year 12 and 13 school pupils",
    checked: "2026-12-07, MUFG's advert",
  },
  // An apprenticeship, which this site doesn't list: TargetJobs calls it work
  // experience and its advert never says so, so it's named here. It's listed
  // twice (once as Currie & Brown Holdings); the firm and title catch both.
  {
    firm: "Currie & Brown",
    title: "Finance Assistant - Year in Industry placement",
    url: "https://careers.curriebrown.com/vacancies/22654/finance-assistant--year-in-industry-placement.html",
    closed: "an apprenticeship, not a student placement",
    checked: "2026-12-18, reported by the site's owner",
  },
  // Bank of America's London 2027 Spring Insights: aggregators said rolling with
  // no deadline, but BofA's own pages say "Application Deadline December 6 2026.
  // This Program is closed to applications" (checked 7 Dec 2026), so the 6 Dec
  // date was right. Nothing to correct; noted so nobody "fixes" it back.
];

const page = (url) => (url ?? "").split(/[?#]/)[0].replace(/\/$/, "").replace(/\/en-[a-z]{2}(?=\/)/i, "").toLowerCase();
const words = (title) => (title ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** The correction for this listing, if any: the same job posting, page and title, or firm and title. */
export function correctionFor(e, corrections = CORRECTIONS) {
  const job = jobPosting(e.url);
  return (
    corrections.find((c) => {
      const theirs = jobPosting(c.url);
      if (job && theirs) return job === theirs;
      if (page(c.url) === page(e.url) && words(c.title) === words(e.title)) return true;
      return companyKey(c.firm) === companyKey(e.company) && words(c.title) === words(e.title);
    }) ?? null
  );
}

/**
 * Applies the corrections to every source's listings: a closed one is
 * dropped, a wrong date replaced with the firm's own. Returns
 * { dropped, redated } for the run's log.
 */
export function applyCorrections(results, { corrections = CORRECTIONS, now = new Date() } = {}) {
  const day = today(now);
  const live = corrections.filter((c) => day <= (c.until ?? CORRECTIONS_UNTIL));
  const dropped = [];
  const redated = [];
  if (live.length === 0) return { dropped, redated };
  for (const r of results) {
    if (r.error) continue;
    r.entries = r.entries.filter((e) => {
      const c = correctionFor(e, live);
      if (!c) return true;
      if (c.closed) {
        dropped.push(e);
        return false;
      }
      if (c.deadline && e.deadline !== c.deadline) {
        e.deadline = c.deadline;
        redated.push(e);
      }
      return true;
    });
  }
  return { dropped, redated };
}
