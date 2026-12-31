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

const ON_22_DEC = { on: "2026-12-22", by: "firm" };
// Read in the firm's own words, but in its advert on a job site, not on its own page.
const IN_ADVERT_22_DEC = { on: "2026-12-22", by: "aggregator" };

// Checked 22 Dec 2026 on the pages of listings with "Closing date not confirmed", in the firms' own words.
export const CHECKED_22_DEC_CLOSING = [
  // "Applications for the Analyst position (September 2027 start) will close by 11:59pm GMT 31st December 2026."
  { firm: "Coppett Hill", title: "Analyst - Industrial Placement Scheme, September 2027", url: "https://apply.workable.com/coppett-hill/j/F57DD46557/", deadline: "2026-12-31", verified: ON_22_DEC },
  // Its own site: "5 January 2027: Deadline for the following: Applications close for Bristol Spring Vacation Scheme …
  // Bristol Summer 1 Vacation Scheme and Bristol Summer 2 Vacation Scheme." (The advert once says "Monday 5 January": it's a Tuesday.)
  { firm: "Burges Salmon", title: "Bristol Spring/Summer Vacation Scheme 2027", url: "https://www.efinancialcareers.co.uk/jobs-UK-Bristol-Bristol_SpringSummer_Vacation_Scheme_2027.id24928587", deadline: "2027-01-05", verified: ON_22_DEC },
  // "This role will be closing on Monday 25th January at 9:00am." And its early careers questions page: "We recruit on
  // a rolling basis, and some roles can close quickly due to their popularity." The other three give no date at all.
  { firm: "PA Consulting", title: "2027 Industrial Placement - Consulting (People & Change) - Belfast", url: "https://jobs.smartrecruiters.com/PAConsulting/744000167143160", deadline: "2027-01-25", mayCloseEarly: true, verified: ON_22_DEC },
  { firm: "PA Consulting", title: "2027 Industrial Placement - Consulting (Delivery) - Belfast", url: "https://jobs.smartrecruiters.com/PAConsulting/744000157052508", rolling: true, verified: ON_22_DEC },
  { firm: "PA Consulting", title: "2027 Summer Internship - Communication Networks - London", url: "https://jobs.smartrecruiters.com/PAConsulting/744000156558702", rolling: true, verified: ON_22_DEC },
  { firm: "PA Consulting", title: "2027 Summer Internship - Intellectual Property Analyst - Cambridge", url: "https://jobs.smartrecruiters.com/PAConsulting/744000156514630", rolling: true, verified: ON_22_DEC },
  // "Applications will close at 12pm (noon) on Friday 29th January 2027."
  { firm: "Deloitte", title: "2027 Audit & Assurance Summer Internship Programme - NI", url: "https://www.efinancialcareers.co.uk/jobs-UK-Belfast-2027_Audit__Assurance_Summer_Internship_Programme_-_NI.id25058637", deadline: "2027-01-29", verified: IN_ADVERT_22_DEC },
  // "Closing date - 31st January 2027"
  { firm: "TC Group", title: "Tax Assistant (Placement Year)", url: "https://www.efinancialcareers.co.uk/jobs-UK-Lewes-Tax_Assistant_Placement_Year.id24862838", deadline: "2027-01-31", verified: IN_ADVERT_22_DEC },
  // "Closing Date: 1st February 2027"
  { firm: "WTW", title: "2027 Retirement Actuarial Trainee Consultant Internship Programme, Reigate", url: "https://eedu.fa.em3.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1003/job/202605262", deadline: "2027-02-01", verified: ON_22_DEC },
  { firm: "WTW", title: "2027 Employee Experience Internship Consulting Programme, London", url: "https://eedu.fa.em3.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1003/job/202607816", deadline: "2027-02-01", verified: ON_22_DEC },
  // "Applications open: Monday 11th January 2027. Applications close: 11:59pm on Monday 22nd February 2027."
  { firm: "Knight Frank", title: "4-Week Internship – London - Register your interest", url: "https://targetjobs.co.uk/jobs/4-week-internship-london-register-your-interest-258769", opens: "2027-01-11", deadline: "2027-02-22", verified: IN_ADVERT_22_DEC },
  // "CLOSING DATE: 18th December" and "CLOSING DATE: 13th of November 2026": both past.
  { firm: "Cummins", title: "Placement Student- Product Support", url: "https://fa-espx-saasfaprod1.fa.ocs.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1/job/2441495", deadline: "2026-12-18", verified: ON_22_DEC },
  { firm: "Cummins", title: "Placement Student - Advanced Manufacturing Engineer", url: "https://fa-espx-saasfaprod1.fa.ocs.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1/job/2438973", deadline: "2026-11-13", verified: ON_22_DEC },

  // The firm's own page gave a different date from the site's (Ahmad agreed to these three on 22 Dec).
  // "Application Deadline: January 4th, 2027" (the site had 18 January).
  { firm: "Five Rings", title: "QT Connect 2027", url: "https://job-boards.greenhouse.io/fiveringsllc/jobs/5473153008", deadline: "2027-01-04", verified: ON_22_DEC },
  // "Closing Date: 29th Jan 2027. Please note that we reserve the right to close this vacancy early" (the site had 21 January).
  { firm: "QinetiQ", title: "Data Scientist Year in Industry Placement 2027", url: "https://careers.qinetiq.com/job/Malvern-Data-Scientist-Year-in-Industry-Placement-Malvern-UKI-2027-Engl/1466766633/", deadline: "2027-01-29", mayCloseEarly: true, verified: ON_22_DEC },
  { firm: "QinetiQ", title: "Cyber Year in Industry Placement 2027", url: "https://careers.qinetiq.com/job/Malvern-Cyber-Year-in-Industry-Placement-UKI-2027-Engl/1466777733/", deadline: "2027-01-29", mayCloseEarly: true, verified: ON_22_DEC },

  // Closed. "This program is no longer active."
  { firm: "Morgan Stanley", title: "2027 Off-cycle Internship - Liquidity", url: "https://morganstanley.tal.net/vx/lang-en-GB/mobile-0/brand-2/user-5764832/candidate/so/pm/1/pl/1/opp/22345-2027-Investment-Management-Off-cycle-Internship-Liquidity-London/en-GB", closed: true },
  // "Applications for 2027 GIC Internship Programme are now closed."
  { firm: "GIC", title: "GIC Internship Programme 2027", url: "https://gic.careers/programmes/gic-internship-programme/", closed: true },
  // "This competition has now closed"
  { firm: "GSA Capital", title: "GSA SPARK", url: "https://gsa-spark.com/register", closed: true },
  // "Sorry, we couldn't find the vacancy you are looking for. If you bookmarked this page, this vacancy may have expired."
  { firm: "Arbuthnot Latham", title: "Change and Platform Enablement", url: "https://careers.arbuthnotlatham.co.uk/vacancies/2895/change-and-platform-enablement-one-year-industrial-placement-2027.html", closed: true },
  { firm: "Arbuthnot Latham", title: "Renaissance Asset Finance, Sales Support (One Year Industrial Placement, 2027)", url: "https://careers.arbuthnotlatham.co.uk/vacancies/2894/renaissance-asset-finance-sales-support-one-year-industrial-placement-2027.html", closed: true },
  // Greenhouse has no such job any more ("Job not found"), and sends its link to Tower's error page.
  { firm: "Tower Research Capital", title: "Quantitative Research Internship - 6 Months, Central Execution Research", url: "https://job-boards.greenhouse.io/embed/job_app?for=towerresearchcapital&token=8113986", closed: true },
  // "We are currently not accepting any further applicants for this role."
  { firm: "Scotiabank", title: "2027 UK Finance Summer Internship", url: "https://jobs.scotiabank.com/job/London-(UK)-2027-UK-Finance-Summer-Internship-ENG/607843717/", closed: true },
  { firm: "Scotiabank", title: "2027 UK Treasury Summer Internship", url: "https://jobs.scotiabank.com/job/London-(UK)-2027-UK-Treasury-Summer-Internship-ENG/607844217/", closed: true },
  { firm: "Scotiabank", title: "2027 UK Business Risk Management Summer Internship", url: "https://jobs.scotiabank.com/job/London-(UK)-2027-UK-Business-Risk-Management-Summer-Internship-ENG/607844117/", closed: true },
];

const ON_24_DEC = { on: "2026-12-24", by: "firm" };

// Checked 24 Dec 2026 on the firms' own adverts, which give the closing date in the details they
// publish for search engines (JobPosting's validThrough), though not in the words on the page.
export const CHECKED_24_DEC_CLOSING = [
  // "2026-12-29T23:59", and the page says it "will close in 6 days at 23:59".
  { firm: "Energia", title: "Treasury Placement Student", url: "https://energiagroup.current-vacancies.com/Jobs/Advert/4409042", deadline: "2026-12-29", verified: ON_24_DEC },
  // "2027-01-15T23:59:59+00:00" on both. "We reserve the right to close a vacancy earlier than the advertised date."
  { firm: "Lidl", title: "Corporate Social Responsibility Placement Programme", url: "https://careers.lidl.co.uk/jobs/corporate-social-responsibility-placement-programme-london-780769", deadline: "2027-01-15", mayCloseEarly: true, verified: ON_24_DEC },
  { firm: "Lidl", title: "Real Estate Placement Programme", url: "https://careers.lidl.co.uk/jobs/real-estate-placement-programme-london-780773", deadline: "2027-01-15", mayCloseEarly: true, verified: ON_24_DEC },
  // "2027-01-07". "Broadstone reserves the right to close our vacancies early".
  { firm: "Broadstone Corporate Benefits", title: "Summer Internship Programme (Actuarial)", url: "https://broadstonepeople.my.salesforce-sites.com/recruit/fRecruit__ApplyJob", deadline: "2027-01-07", mayCloseEarly: true, verified: ON_24_DEC },
];

const ON_28_DEC = { on: "2026-12-28", by: "firm" };

// Checked 28 Dec 2026 on the firms' own pages.
export const CHECKED_28_DEC_CLOSING = [
  // The date is in the details its advert publishes for search engines ("2027-01-31T23:59"), and the page says it "will close
  // in a month at 23:59 GMT". "We reserve the right to close posts at any time, once we have received sufficient applications."
  { firm: "Energia Group", title: "Positive Energy Hub - Placement Student", url: "https://energiagroup.current-vacancies.com/Jobs/Advert/4379816", deadline: "2027-01-31", mayCloseEarly: true, verified: ON_28_DEC },
  // "Applications for our 2027 Placement Schemes open on 1st October 2026 and close 12pm midday 5th January 2027", in England and in
  // Scotland. The Trackr has both as not open yet, on a page that's gone: src/hand-checked.js swaps the link, and runs after this.
  { firm: "Addleshaw Goddard", title: "Easter Work Placement 2027", url: "https://www.addleshawgoddard.com/en/careers/", open: true, opened: "2026-10-01", deadline: "2027-01-05", eventDate: "2027-04-05", verified: ON_28_DEC },
  { firm: "Addleshaw Goddard", title: "Legal Summer Vacation Scheme 2027", url: "https://www.addleshawgoddard.com/en/careers/", open: true, opened: "2026-10-01", deadline: "2027-01-05", verified: ON_28_DEC },
];

const ON_31_DEC = { on: "2026-12-31", by: "firm" };
const BARCLAYS_DATA = "https://barclays.wd3.myworkdayjobs.com/External_Career_Site_Barclays/job/";

// Checked 31 Dec 2026: the Workday boards Ahmad read in Chrome that day (data/workday.json), and the firms' own careers sites.
export const CHECKED_31_DEC_CLOSING = [
  // Lloyds' page for each placement (lloydsbankinggrouptalent.com/our-opportunities/undergraduates). Software: "10th January for
  // Edinburgh and Bristol". Products: "close 10th January, aside from London which will close on 8th November". Wealth: "Edinburgh
  // will close on 10th January" (it was 13 December). The adverts' own text still says 8 November, and TargetJobs
  // 3 January. "May close early if we receive a high number of applications".
  ...[
    ["Software Engineering Industrial Placement (Bristol)", "Bristol/Software-Engineering-Industrial-Placement--Bristol-_163354-1"],
    ["Software Engineering Industrial Placement (Edinburgh)", "Edinburgh/Software-Engineering-Industrial-Placement---Edinburgh-_163359-1"],
    ["Wealth & Insurance Industrial Placement (Edinburgh)", "Edinburgh/Wealth---Insurance-Industrial-Placement--Edinburgh-_163481"],
    ["Wealth and Insurance Industrial Placement Scheme - Edinburgh", "Edinburgh/Wealth---Insurance-Industrial-Placement--Edinburgh-_163481"],
    ["Product & Partnerships Industrial Placement (Leeds)", "Leeds-Wellington-Place/Product---Partnerships-Industrial-Placement---Leeds-_163483-1"],
    ["Product & Partnerships Industrial Placement (Cardiff)", "Cardiff-John-Street/Product---Partnerships-Industrial-Placement---Cardiff-_163479-1"],
    ["Product & Partnerships Industrial Placement (Chester)", "Chester/Product---Partnerships-Industrial-Placement---Chester-_163488-1"],
    ["Product & Partnerships Industrial Placement (Manchester)", "Manchester/Product---Partnerships-Industrial-Placement---Manchester-_163467-1"],
  ].map(([title, job]) => ({ firm: "Lloyds Banking Group", title, url: `https://lbg.wd3.myworkdayjobs.com/Undergraduate_careers/job/${job}`, deadline: "2027-01-10", mayCloseEarly: true, verified: ON_31_DEC })),
  // Barclays' adverts give two dates. "The closing date for applications is 25 September 2026" is the first round's: its careers site
  // (search.jobs.barclays) has Glasgow's live again from 8 December and London's from 15 December, and these are their new end dates.
  { firm: "Barclays", title: "2027 Customer and Digital - Data Science Summer Internship Programme Glasgow", url: `${BARCLAYS_DATA}Glasgow-Campus/XMLNAME-2027-Customer-and-Digital---Data-Science-Summer-Internship-Programme-Glasgow_JR-0000129291`, deadline: "2027-01-15", mayCloseEarly: true, verified: ON_31_DEC },
  { firm: "Barclays", title: "2027 Customer and Digital - Data Science Summer Internship Programme London", url: `${BARCLAYS_DATA}Canary-Wharf-1-Churchill-Place/XMLNAME-2027-Customer-and-Digital---Data-Science-Summer-Internship-Programme-London_JR-0000129301`, deadline: "2027-02-26", mayCloseEarly: true, verified: ON_31_DEC },
  { firm: "Citi", title: "Technology - Application Development, Placement Analyst, Belfast 2027", url: "https://citi.wd5.myworkdayjobs.com/2/job/Belfast--United-Kingdom/Technology---Application-Development--Placement-Analyst--Belfast-2027_261002927", deadline: "2027-01-08", verified: ON_31_DEC },
  // No closing date: applications are read as they arrive.
  { firm: "Citi", title: "Banking, Financing, Summer Analyst, London - United Kingdom 2027", url: "https://citi.wd5.myworkdayjobs.com/2/job/London--United-Kingdom/Banking--Financing--Summer-Analyst--London---United-Kingdom-2027_26993182", rolling: true, verified: ON_31_DEC },
  { firm: "Citi", title: "Investment Banking, Real Estate, Summer Analyst, 2027", url: "https://citi.wd5.myworkdayjobs.com/2/job/London--United-Kingdom/Banking--Investment-Banking--Real-Estate--Summer-Analyst--London--United-Kingdom-2027_26998422", rolling: true, verified: ON_31_DEC },
];

export const CHECKED_DATES = [
  ...CHECKED_31_DEC_CLOSING,
  ...CHECKED_28_DEC_CLOSING,
  ...CHECKED_24_DEC_CLOSING,
  ...CHECKED_22_DEC_DATES,
  ...CHECKED_22_DEC_CLOSING,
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
  // Lloyds' placements: Sunday 13 December (not 3 Jan). Its Wealth and Insurance one was extended since (CHECKED_31_DEC_CLOSING).
  { firm: "Lloyds Banking Group", title: "Risk Industrial Placement Scheme - Edinburgh", url: "https://lbg.wd3.myworkdayjobs.com/Undergraduate_careers/job/Edinburgh/Risk-Industrial-Placement--Edinburgh-_163442-1", deadline: "2026-12-13", opened: "2026-11-20", mayCloseEarly: true, verified: ON_7_DEC },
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
