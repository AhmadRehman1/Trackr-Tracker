// Closing dates checked by hand on the firms' own pages, for the deadlines
// that matter most: the ones due by the end of January 2027. Each names a
// listing by its title and page (the link without its ?query), as in
// src/hand-checked.js, and says what the firm's own page says:
//   deadline       the closing date (YYYY-MM-DD): it replaces whatever date a
//                  site had, or the lack of one
//   opened         when applications opened, where the firm's page says
//   opens          when applications will open, for one that isn't open yet
//   mayCloseEarly  the firm reads applications as they arrive and may close
//                  before the deadline
//   notOpenNow     not on the firm's site at all (closed for the year, or not
//                  posted yet): shown as "Not open yet", with no date
//   rolling        no closing date any more ("reviewed on a rolling basis"):
//                  a site's date is cleared, so it isn't hidden as past
//   notRolling     a site says applications are read as they arrive, but the firm's
//                  page doesn't: the listing doesn't say so either
//   eventDate      the day the programme starts (YYYY-MM-DD), where a site has none
//   verified       { on, by }: when the date was checked, and whether on the
//                  firm's own page ("firm") or only on other trackers
//                  ("aggregator": the firm's page didn't say)
//   closed         the firm's page says it has closed: it's dropped
//   open           it's taking applications, though a site we read says not
//                  open yet: it shows as open (with its deadline, if any)
//   notOpen        checked and still not open, though last year it had opened
//                  by now: it says "Opening soon", not "May be open now"
// The site shows the date as checked ("Date checked on the firm's page 7 Dec"),
// so only put "firm" when you read it there yourself.

import { CHECKED_7_DEC } from "./checked-dec-7.js";

const ON_7_DEC = { on: "2026-12-07", by: "firm" };

// Lloyds' Workday board (lbg.wd3.myworkdayjobs.com, read 7 Dec 2026): every
// summer internship closes Sunday 20 December 2026, and "may close early if we
// receive a high number of applications". Several listings had 31 Jan or 1 Feb
// from the job sites, and two placements had dates a few weeks out either way.
const LLOYDS_20_DEC = { deadline: "2026-12-20", mayCloseEarly: true, verified: ON_7_DEC };

// RSM's own job pages (rsmuk.com/careers/jobs/ec358 to ec371) said on 7 Dec
// they'd close on 18 December; on 20 Dec they're still up, with Apply, and say
// "Applications for this opportunity are being reviewed on a rolling basis".
const RSM_TAX_18_DEC = { firm: "RSM", rolling: true, verified: { on: "2026-12-20", by: "firm" } };
const RSM_TAX = [
  ["Preston", 367],
  ["Reading", 370],
  ["Birmingham", 360],
  ["Stoke", 369],
  ["Newcastle", 358],
  ["Bristol", 361],
  ["Milton Keynes", 363],
  ["Hull", 365],
  ["Leeds", 366],
  ["Edinburgh", 368],
  ["London", 364],
  ["Leicester", 362],
  ["Southampton", 371],
  ["Manchester", 359],
].map(([office, n]) => ({
  ...RSM_TAX_18_DEC,
  title: `Tax Internship - ${office === "Southampton" ? "Southampton-" : `${office} -`} June 2027`,
  url: `https://www.rsmuk.com/careers/jobs/ec${n}`,
}));

// CD&R's pages The Trackr has linked "Private Equity Spring Insight 2027" to: its home page
// until it opened, then the application form (22 Dec 2026), which is on the programme's page.
export const CDR_PAGES = [
  "https://www.cdr.com/",
  "https://apptrkr.io/cdr/cdr-spring-insight-programme-2027",
  "https://apptrkr.io/cdr/cdr-spring-insight-programme-2027/private-equity-spring-insight-application-2027",
];

// Checked 22 Dec 2026 on CD&R's application page. "Applications will open here on the 18th
// December 2026"; "Available for 7th to 9th April 2027". It gives no closing date, and says
// nothing of applications being read as they arrive (The Trackr has it as rolling): only that
// they'll be processed "over the coming weeks", with offers "extended in February".
export const CHECKED_22_DEC_DATES = CDR_PAGES.map((url) => ({
  firm: "CD&R",
  title: "Private Equity Spring Insight 2027",
  url,
  opened: "2026-12-18",
  eventDate: "2027-04-07",
  notRolling: true,
}));

export const CHECKED_DATES = [
  ...CHECKED_22_DEC_DATES,
  // TD Securities' Workday job (R_1518241): opened 23 Nov, ends 13 Dec 2026.
  { firm: "TD Securities", title: "2027 Summer Internship - Technology", url: "https://td.wd3.myworkdayjobs.com/TD_Bank_Careers/job/Belfast-United-Kingdom/XMLNAME-2027-Summer-Internship---Technology_R_1518241", deadline: "2026-12-13", opened: "2026-11-23", verified: ON_7_DEC },
  { firm: "TD Bank Group", title: "2027 Summer Internship - Technology", url: "https://www.efinancialcareers.co.uk/jobs-UK-Belfast-2027_Summer_Internship_-_Technology.id25028428", deadline: "2026-12-13", opened: "2026-11-23", verified: ON_7_DEC },

  // Moelis' own page: "Deadline to apply: 4 December 2026 ... This opportunity is
  // closed to applications." The job sites still had 15 Dec.
  { firm: "Moelis & Co", title: "2027 Investment Banking Spring Insight", url: "https://moelis-careers.tal.net/vx/lang-en-GB/mobile-0/appcentre-1/brand-4/candidate/so/pm/1/pl/2/opp/508-2027-Investment-Banking-Spring-Insight-London/en-GB", closed: true },

  ...RSM_TAX,
  // Goldman's UK & Europe programmes page (20 Dec) lists no Get Set for GS or other spring insight.
  // Its link is swapped by the hand check first, so it's named by the new page here.
  { firm: "Goldman Sachs", title: "Get Set for GS Spring Insight Programme", url: "https://www.goldmansachs.com/careers/students/programs-and-internships", notOpenNow: true },
  // Deloitte's job page (20 Dec): "There is no specific deadline for this role" (a site had 10 Dec).
  { firm: "Deloitte", title: "Summer Vacation Scheme", url: "https://apply.deloitte.co.uk/UKEarlyCareers/JobDetail/Tax-Consulting/22650", rolling: true, verified: { on: "2026-12-20", by: "firm" } },

  { firm: "Lloyds Banking Group", title: "Actuarial Intern", url: "https://lbg.wd3.myworkdayjobs.com/en-US/Undergraduate_careers/jobs", ...LLOYDS_20_DEC, opened: "2026-11-27" },
  { firm: "Lloyds Banking Group", title: "Actuarial Intern - Edinburgh", url: "https://lbg.wd3.myworkdayjobs.com/Undergraduate_careers/job/Edinburgh/Actuarial-Intern--Edinburgh-_164912", ...LLOYDS_20_DEC, opened: "2026-11-27" },
  { firm: "Lloyds Banking Group", title: "Actuarial Intern - Bristol", url: "https://lbg.wd3.myworkdayjobs.com/Undergraduate_careers/job/Bristol/Actuarial-Intern--Bristol-_164910", ...LLOYDS_20_DEC, opened: "2026-11-27" },
  { firm: "Lloyds Banking Group", title: "Actuarial Internship - Edinburgh", url: "https://higherin.com/jobs/46950/lloyds-banking-group/actuarial-internship-edinburgh", ...LLOYDS_20_DEC, opened: "2026-11-27" },
  { firm: "Lloyds Banking Group", title: "Actuarial Internship - Bristol", url: "https://higherin.com/jobs/46944/lloyds-banking-group/actuarial-internship-bristol", ...LLOYDS_20_DEC, opened: "2026-11-27" },
  { firm: "Lloyds Banking Group", title: "Consumer Internship - Bristol", url: "https://lbg.wd3.myworkdayjobs.com/Undergraduate_careers/job/Bristol/Consumer-Internship--Bristol-_164881", ...LLOYDS_20_DEC, opened: "2026-11-27" },
  { firm: "Lloyds Banking Group", title: "Consumer Internship - Leeds", url: "https://lbg.wd3.myworkdayjobs.com/Undergraduate_careers/job/Leeds-Wellington-Place/Consumer-Internship--Leeds-_164873", ...LLOYDS_20_DEC, opened: "2026-11-27" },
  { firm: "Lloyds Banking Group", title: "Business & Commercial Banking Internship", url: "https://lbg.wd3.myworkdayjobs.com/Undergraduate_careers/job/Edinburgh/Business---Commercial-Banking-Internship--Edinburgh-_164866", ...LLOYDS_20_DEC, opened: "2026-11-03" },
  // Lloyds' placements: Sunday 13 December (not 3 Jan), and the Imperial Work Placements 7 January (not 18 Dec).
  { firm: "Lloyds Banking Group", title: "Wealth and Insurance Industrial Placement Scheme - Edinburgh", url: "https://lbg.wd3.myworkdayjobs.com/Undergraduate_careers/job/Edinburgh/Wealth---Insurance-Industrial-Placement--Edinburgh-_163481", deadline: "2026-12-13", opened: "2026-11-25", mayCloseEarly: true, verified: ON_7_DEC },
  { firm: "Lloyds Banking Group", title: "Risk Industrial Placement Scheme - Edinburgh", url: "https://lbg.wd3.myworkdayjobs.com/Undergraduate_careers/job/Edinburgh/Risk-Industrial-Placement--Edinburgh-_163442-1", deadline: "2026-12-13", opened: "2026-11-20", mayCloseEarly: true, verified: ON_7_DEC },
  { firm: "Lloyds Banking Group", title: "Imperial Work Placements", url: "https://lbg.wd3.myworkdayjobs.com/Undergraduate_careers/job/Leeds-Wellington-Place/Imperial-Work-Placements---Regional_166436", deadline: "2027-01-07", opened: "2026-11-12", mayCloseEarly: true, verified: ON_7_DEC },
  // No longer on Lloyds' board on 7 Dec (the board lists 23 jobs; these aren't among them).
  { firm: "Lloyds Banking Group", title: "Corporate Banking & Markets Internship", url: "https://lbg.wd3.myworkdayjobs.com/Undergraduate_careers/job/London/Corporate-Banking---Markets-Internship_164781", closed: true },
  { firm: "Lloyds Banking Group", title: "Consumer Internship", url: "https://lbg.wd3.myworkdayjobs.com/Undergraduate_careers/job/London/Consumer-Internship--London-_164876", closed: true },

  // Standard Chartered's job page: "Posting End Date: 31/12/2026".
  { firm: "Standard Chartered", title: "Audit Internship Programme 2027", url: "https://jobs.standardchartered.com/job/Audit-Internship-Programme-UK-2027/66325-en_GB", deadline: "2026-12-31", verified: ON_7_DEC },

  // OC&C's vacancy page: advertising ends 04 Jan 2027, "screened on a rolling basis".
  { firm: "OC&C", title: "Associate Consultant Summer Internship 2027", url: "https://careers.occstrategy.com/vacancies/392/associate-consultant-summer-internship-2027-london-office.html", deadline: "2027-01-04", mayCloseEarly: true, verified: ON_7_DEC },
  // Roland Berger's SmartRecruiters page: "Applications close: Monday 4th January. Late
  // applications will not be considered." (The job sites had 1 Jan.)
  { firm: "Roland Berger", title: "Junior Consultant Summer Internship 2027", url: "https://jobs.smartrecruiters.com/RolandBerger/744000152107209-junior-consultant-summer-internship-2027", deadline: "2027-01-04", verified: ON_7_DEC },

  // Nomura's campus pages: Explore Nomura closes 10 January 2027 and is rolling;
  // Discover Nomura and the Women's Immersion Programme closed on 1 December
  // (the job sites had 10 Jan for all three).
  { firm: "Nomura", title: "2027 - Explore Nomura - SEO Programme", url: "https://nomuracampus.tal.net/vx/lang-en-GB/mobile-0/appcentre-1/brand-4/user-598163/xf-1181ef381c7b/candidate/so/pm/1/pl/1/opp/1476-2027-Explore-Nomura-SEO-Programme-London/en-GB", deadline: "2027-01-10", mayCloseEarly: true, verified: ON_7_DEC },
  { firm: "Nomura", title: "2027 - Discover Nomura Programme - Insight Programme", url: "https://nomuracampus.tal.net/vx/lang-en-GB/mobile-0/appcentre-1/brand-4/user-598163/xf-1181ef381c7b/candidate/so/pm/1/pl/1/opp/1478-2027-Discover-Nomura-Programme-Insight-Programme/en-GB", closed: true },
  { firm: "Nomura", title: "2027 - Women’s Immersion Programme - Global Markets & Investment Banking", url: "https://nomuracampus.tal.net/vx/lang-en-GB/mobile-0/appcentre-1/brand-4/user-598163/xf-1181ef381c7b/candidate/so/pm/1/pl/1/opp/1477-2027-Women-s-Immersion-Programme-Global-Markets-Investment-Banking-London/en-GB", closed: true },

  // McKinsey's job page (Business Analyst Intern, 15275) covers 90 offices and gives no
  // date; 14 January 2027 for London is from other trackers only.
  { firm: "McKinsey & Company", title: "Business Analyst Intern", url: "https://www.mckinsey.com/careers/search-jobs/jobs/businessanalystintern-15275", deadline: "2027-01-14", verified: { on: "2026-12-07", by: "aggregator" } },

  // Fidelity's campus pages: "Our application window closes on Sunday 31st January 2027
  // at 23:55", and the online assessments must be done by then too.
  { firm: "Fidelity International", title: "2027 Spring Insight Programme", url: "https://fidelityinternational.tal.net/vx/lang-en-GB/mobile-0/brand-5/candidate/so/pm/1/pl/1/opp/1451-2027-Spring-Insight-Programme-London-UK/en-GB", deadline: "2027-01-31", verified: ON_7_DEC },
  { firm: "Fidelity International", title: "2027 Women in Investment Management Spring Insight Programme", url: "https://fidelityinternational.tal.net/vx/lang-en-GB/mobile-0/brand-5/candidate/so/pm/1/pl/1/opp/1452-2027-Women-in-Investment-Management-Spring-Insight-Programme-London-UK/en-GB", deadline: "2027-01-31", verified: ON_7_DEC },
  // Explore HRT is taking applications (Ahmad, 12 Dec 2026; last year it opened 6 Feb).
  { firm: "Hudson River Trading", title: "Explore HRT", url: "https://www.hudsonrivertrading.com/campus-recruiting/", open: true, opened: "2026-12-12" },
  // Ahmad's check of the "May be open now" listings (after the firm-page checks above, which win).
  ...CHECKED_7_DEC,
];
