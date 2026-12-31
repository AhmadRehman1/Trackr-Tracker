// Listings checked by hand in a browser, where the watcher can't tell on its
// own: Workday's job pages (its bot protection turns the watcher away) and
// careers pages that don't say which programmes are open. Each names the
// listing by its title and page (the link without its ?query), whichever
// site lists it, and says what was found:
//   closed: true   the firm has taken it down (or it's closed, or it was never for
//                  university students): it's dropped
//   newUrl         the firm's own advert, where the link went elsewhere: it's replaced
//   company        the firm's real name (a site had it wrong)
//   years          { first, quote }: who the advert says it's for (first
//                  years or not), which wins over what the watcher read
//   kind           what it really is, where a site filed it wrongly
//                  ("Off-cycle internship" listed as a placement)
//   on             the day it was checked, where that isn't its list's day (HAND_CHECKS below)
//   details        what the firm's page says that the site doesn't (where, when,
//                  who it needs): added to the listing's own details
// Checks go stale (firms reopen programmes under the same title and page),
// so they apply until HAND_CHECKED_UNTIL; check again before extending it.
// The newest checks come first and win.
import { CHECKED_5_DEC } from "./hand-checked-dec.js";
import { CDR_PAGES, CHECKED_DATES } from "./checked-dates.js";
import { today as londonToday } from "./dates.js";

export const HAND_CHECKED_UNTIL = "2027-03-31";

// Fixed 7 Dec 2026, from what the 5 Dec check noticed: firms renamed or
// split, links to the wrong firm, and a listing filed as the wrong type.
// Checked on the web: Gunvor became Centalion (2 Oct 2026), Siemens Energy
// became Omterra (1 Dec 2026), GE split into GE Aerospace and GE Vernova
// (whose careers sites list these roles), and Global Infrastructure Advisors
// is gi-advisors.com (global-infra.com is Global Infrastructure Partners).
// "Tide Insurance" links to a boat insurer with no careers page, and no such
// programme could be found anywhere, so its two listings are dropped.
export const FIXED_7_DEC = [
  { firm: "Gunvor", title: "Analytics Intern – Power & Gas Trading", url: "https://gunvorgroup.com/careers/", company: "Centalion (formerly Gunvor)", newUrl: "https://centalion.com/careers/" },
  { firm: "Siemens Energy", title: "Finance Intern (12 Months)", url: "https://www.siemens-energy.com/global/en/home/careers/early-career-programs.html", company: "Omterra (formerly Siemens Energy)", newUrl: "https://www.omterra.com/global/en/home/careers.html" },
  { firm: "General Electric", title: "Capital Markets Intern", url: "https://invent.ge/", company: "GE Vernova", newUrl: "https://careers.gevernova.com/" },
  { firm: "General Electric", title: "GE Vernova - Data Analyst Intern", url: "https://invent.ge/", company: "GE Vernova", newUrl: "https://careers.gevernova.com/" },
  { firm: "General Electric", title: "GE Aerospace Finance - 12 Month Placement", url: "https://invent.ge/", company: "GE Aerospace", newUrl: "https://careers.geaerospace.com/global/en/uk-students-new-grads" },
  { firm: "Global Infrastructure Advisors", title: "Analyst / Analyst Internship", url: "https://www.global-infra.com/careers/", newUrl: "https://gi-advisors.com/careers/" },
  { firm: "Tide Insurance", title: "2027 Summer Placement", url: "https://tideinsurance.com/", closed: true },
  { firm: "Tide Insurance", title: "2027 Year in Industry Placement", url: "https://tideinsurance.com/", closed: true },
  // Sites that no longer exist (found 7 Dec): Liberty Global's careers.libertyglobal.com has
  // gone (libertyglobal.com/careers goes to its job site now), and MKP Advisors' domain went
  // when it became MKI Global Partners (January 2026).
  { firm: "Liberty Global", title: "Women in Finance Insight Week", url: "https://careers.libertyglobal.com/gb/en/home", newUrl: "https://www.libertyglobal.com/careers/", years: { first: true, quote: "open to first-year students" }, on: "2026-12-05" },
  { firm: "Liberty Global", title: "Finance Intern", url: "https://careers.libertyglobal.com/gb/en/home", newUrl: "https://www.libertyglobal.com/careers/" },
  { firm: "Liberty Global", title: "Technology Industrial Placement", url: "https://careers.libertyglobal.com/gb/en/home", newUrl: "https://www.libertyglobal.com/careers/" },
  { firm: "MKI Global Partners", title: "Summer Analyst (Event-Driven/Special Situations)", url: "https://mkpadvisors.com/", newUrl: "https://www.mkiglobal.com/careers" },
  { firm: "Morgan Stanley", title: "2027 Investment Management Off-cycle Internship - Sales & Distribution", url: "https://www.morganstanley.com/people-opportunities/students-graduates", kind: "Off-cycle internship" },
  // Found 7 Dec, from Ahmad's check of the site: P&G's software placement went to
  // its Finance & Accounting page (P&G's IT careers page has its IT placements),
  // and the LSE AIC conference to a third-party apply link (its own site is lseaic.com).
  { firm: "P&G", title: "Software Development Industrial Placement 2027", url: "https://www.pgcareers.com/global/en/finance-and-accounting", newUrl: "https://www.pgcareers.com/global/en/information-technology" },
  // Glencore's Front Office Technology placement is now "Commercial Engineering" on its own board (Ahmad's check, 7 Dec).
  { firm: "Glencore", title: "2027 Industrial Placement Programme – Front Office Technology", url: "https://www.glencore.com/en/careers/early-careers", newUrl: "https://job-boards.eu.greenhouse.io/glencoreuk/jobs/5058411101" },
  { firm: "LSE AIC", title: "LSE Alternative Investments Conference 2027", url: "https://apptrkr.io/lse-aic-2027", newUrl: "https://www.lseaic.com/" },
  // Its sign-up is a ticketing site (getmotive.uk); lseaic.com's own page links to it.
  { firm: "LSE AIC", title: "AIC Startup Competition", url: "https://getmotive.uk/e/v4swmp", newUrl: "https://www.lseaic.com/other-events" },
  // Explore HRT opened (Ahmad, 12 Dec 2026): its own job page, not the campus-recruiting hub.
  { firm: "Hudson River Trading", title: "Explore HRT", url: "https://www.hudsonrivertrading.com/campus-recruiting/", newUrl: "https://www.hudsonrivertrading.com/hrt-job/explore-hrt/", on: "2026-12-12" },
];

// Checked 24 Nov 2026, one page at a time in a browser.
export const HAND_CHECKED = [
  { firm: "Arch Insurance International", title: "Actuarial Summer Internship - 2027", url: "https://archgroup.wd1.myworkdayjobs.com/en-US/Careers/job/Actuarial-Summer-Internship---2027_R26_1214", closed: true },
  { firm: "Barclays", title: "Summer Internship Programme 2027", url: "https://barclays.wd3.myworkdayjobs.com/External_Career_Site_Barclays?workerSubType=6139d325cdcc1001a72ceb63d5d60001&locations=1ab48a98eb7c1001633eb0711e740000&acm=8736272&alrpm=ALL&ascf=%5B%7B%22key%22%3A%22custom_fields.MultiValueField3%22%2C%22value%22%3A%22Internships+Investment+Banking%22%7D%5D", closed: true },
  { firm: "Crowdstrike", title: "Intelligence Intern - Summer 2027", url: "https://crowdstrike.wd5.myworkdayjobs.com/en-US/crowdstrikecareers/details/Intelligence-Intern_R30591?locationCountry=29247e57dbaf46fb855b224e03170bc7&workerSubType=f79adfd173da01f3129fd137e373b210", closed: true },
  { firm: "Mimecast", title: "Software Engineering Intern", url: "https://mimecast.wd5.myworkdayjobs.com/en-US/Mimecast-Careers", closed: true },
  { firm: "Motorola Solutions", title: "Software Engineering Internship", url: "https://motorolasolutions.wd5.myworkdayjobs.com/Careers", closed: true },
  { firm: "Northern Trust", title: "Summer Internship 2027", url: "https://ntrs.wd1.myworkdayjobs.com/en-US/northerntrust", closed: true },
  { firm: "PIMCO", title: "2027 Summer Intern - Product Analyst", url: "https://pimco.wd1.myworkdayjobs.com/en-US/pimco-careers/jobs?jobFamilies=b27adc21fb8410010c147bdeecc60000&locationCountry=29247e57dbaf46fb855b224e03170bc7", closed: true },
  { firm: "Sailpoint", title: "Software Engineer Intern - Platform Engines", url: "https://sailpoint.wd1.myworkdayjobs.com/en-US/SailPoint/job/Software-Engineer-Intern---Platform-Engines_R014164", closed: true },
  { firm: "Salesforce", title: "Engineering Intern", url: "https://salesforce.wd12.myworkdayjobs.com/en-US/External_Career_Site/details/Engineering-Intern_JR367683?CF_-_REC_-_LRV_-_Job_Posting_Anchor_-_Country_from_Job_Posting_Location_Extended=29247e57dbaf46fb855b224e03170bc7&workerSubType=3a910852b2c31010f48d2cefdccd0000", closed: true },
  { firm: "Triton", title: "Finance Intern", url: "https://tritonpartners.wd3.myworkdayjobs.com/External", closed: true },
  { firm: "Talentbrew", title: "2027 Compliance Analyst Summer Internship Programme", url: "https://barclays.wd3.myworkdayjobs.com/External_Career_Site_Barclays/job/Glasgow-Campus/XMLNAME-2027-Compliance-Analyst-Summer-Internship-Programme-Glasgow_JR-0000129163", closed: true },
  { firm: "Arch Capital Group", title: "Actuarial Summer Internship - 2027", url: "https://archgroup.wd1.myworkdayjobs.com/en-US/Careers/job/London-United-Kingdom/Actuarial-Summer-Internship---2027_R26_1214", closed: true },
  { firm: "Acgl", title: "Actuarial Summer Internship - 2027", url: "https://archgroup.wd1.myworkdayjobs.com/Careers/job/London-United-Kingdom/Actuarial-Summer-Internship---2027_R26_1214", closed: true },
  { firm: "Prudential", title: "PGIM Global Wealth | 2027 Summer Internship", url: "https://pru.wd5.myworkdayjobs.com/en-US/Careers/job/London-United-Kingdom/PGIM-Global-Wealth---2027-Summer-Internship_R-125068-1", closed: true },
  { firm: "Talentbrew", title: "UK Corporate Banking Summer Internship Programme 2027", url: "https://barclays.wd3.myworkdayjobs.com/External_Career_Site_Barclays/job/Birmingham-One-Snow-Hill/UK-Corporate-Banking-Summer-Internship-Programme-2027-Birmingham_JR-0000124204", closed: true },
  { firm: "Barclays", title: "2027 Compliance Analyst Summer Internship Programme - Glasgow", url: "https://barclays.wd3.myworkdayjobs.com/External_Career_Site_Barclays/job/Glasgow-Campus/XMLNAME-2027-Compliance-Analyst-Summer-Internship-Programme-Glasgow_JR-0000129163", closed: true },
  { firm: "Barclays", title: "2027 Public Policy and Corporate Responsibility Analyst Summer Internship Programme - London", url: "https://barclays.wd3.myworkdayjobs.com/External_Career_Site_Barclays/job/Canary-Wharf-1-Churchill-Place/XMLNAME-2027-Public-Policy-and-Corporate-Responsibility-Analyst-Summer-Internship-Programme-London_JR-0000129126", closed: true },
  { firm: "Barclays", title: "2027 Retail, Business and Customer Banking Summer Internship Programme - London", url: "https://barclays.wd3.myworkdayjobs.com/External_Career_Site_Barclays/job/Canary-Wharf-1-Churchill-Place/XMLNAME-2027-Retail--Business-and-Customer-Banking-Summer-Internship-Programme-London_JR-0000129194", closed: true },
  { firm: "Barclays", title: "2027 Finance Analyst Summer Internship Programme - London", url: "https://barclays.wd3.myworkdayjobs.com/External_Career_Site_Barclays/job/Canary-Wharf-1-Churchill-Place/XMLNAME-2027-Finance-Analyst-Summer-Internship-Programme-London_JR-0000129135", closed: true },
  { firm: "Barclays", title: "2027 Risk Analyst Summer Internship Programme - London", url: "https://barclays.wd3.myworkdayjobs.com/External_Career_Site_Barclays/job/Canary-Wharf-1-Churchill-Place/XMLNAME-2027-Risk-Analyst-Summer-Internship-Programme-London_JR-0000129108", closed: true },
  { firm: "Barclays", title: "2027 Internal Audit Analyst Summer Internship Programme - London", url: "https://barclays.wd3.myworkdayjobs.com/External_Career_Site_Barclays/job/Canary-Wharf-1-Churchill-Place/XMLNAME-2027-Internal-Audit-Analyst-Summer-Internship-Programme-London_JR-0000129548", closed: true },
  { firm: "Barclays", title: "2027 Risk Analyst Summer Internship Programme - Glasgow", url: "https://barclays.wd3.myworkdayjobs.com/External_Career_Site_Barclays/job/Glasgow-Campus/XMLNAME-2027-Risk-Analyst-Summer-Internship-Programme-Glasgow_JR-0000129109", closed: true },
  { firm: "TD", title: "2027 Industrial Placement Global Transaction Banking - Corporate Sales", url: "https://td.wd3.myworkdayjobs.com/TD_Bank_Careers/job/London-United-Kingdom/XMLNAME-2027-Industrial-Placement-Global-Transaction-Banking---Corporate-Sales--12-Month-Placement-_R_1517968", closed: true },
  { firm: "Triton Partners", title: "Private Equity Internship", url: "https://tritonpartners.wd3.myworkdayjobs.com/External/job/London/PE-Intern-LDN-Benelux-Q1-2027--Dutch-Speaking-_R1068", closed: true },
  { firm: "Benefact Group", title: "Actuarial Undergraduate Placement", url: "https://careers.benefactgroup.com/jobs/8688072-actuarial-undergraduate-placement", closed: true },
  { firm: "BMW", title: "Finance / Accounting Internship", url: "https://www.bmw.co.uk/en/footer/experience-bmw/careers/student-graduate-opportunities.html", closed: true },
  { firm: "Chatham Financial", title: "Intern, Investment Management", url: "http://cf.com/careers", closed: true },
  { firm: "Checkout.com", title: "Intern, Data Analytics", url: "https://www.checkout.com/jobs", closed: true },
  { firm: "Government Economic Service", title: "Summer Placement Scheme", url: "https://www.gov.uk/guidance/how-to-apply-for-a-government-economic-service-summer-vacation-placement", closed: true },
  { firm: "HDI Global", title: "Actuarial Internship", url: "https://ukcareers.hdi.global/", closed: true },
  { firm: "Howdens", title: "IT Placement Programme", url: "https://careers.howdens.com/", closed: true },
  { firm: "Interpath Advisory", title: "Intern Analyst", url: "http://interpath.com/", closed: true },
  { firm: "Just", title: "Actuarial Summer Intern (July 2027)", url: "http://www.workatjust.co.uk/", closed: true },
  { firm: "McKinsey & Company", title: "Future Black Leaders", url: "https://www.mckinsey.com/careers/students", closed: true },
  { firm: "McKinsey & Company", title: "Future Talent Programme", url: "https://www.mckinsey.com/careers/students", closed: true },
  { firm: "McKinsey & Company", title: "McKinsey Discover", url: "https://www.mckinsey.com/careers/students", closed: true },
  { firm: "Meta", title: "Software Engineer Intern", url: "https://www.metacareers.com/careerprograms/students/", closed: true },
  { firm: "Meta", title: "Security Engineer Intern", url: "https://www.metacareers.com/careerprograms/students/", closed: true },
  { firm: "Morgan Stanley", title: "2027 Technology Summer Analyst Program", url: "https://morganstanley.tal.net/vx/lang-en-GB/mobile-0/brand-2/user-5764832/xf-854c2833f441/candidate/so/pm/1/pl/1/opp/21520-2027-Technology-Summer-Analyst-Programme-London/en-GB", closed: true },
  { firm: "Oak Hill Advisors", title: "Summer Analyst 2027", url: "https://careers-oakhilladvisors.icims.com/", closed: true },
  { firm: "Point72", title: "International Sector Analyst Internship", url: "https://point72.com/point72-academy/", closed: true },
  { firm: "Point72", title: "2027 Cubist Quant Academy – Developers", url: "https://point72.com/point72-academy/", closed: true },
  { firm: "Point72", title: "2027 Summer Internship – Data Engineer, Long/Short Equities", url: "https://point72.com/point72-academy/", closed: true },
  { firm: "Rothschild & Co.", title: "2026 Discover Rothschild & Co Insight Day", url: "https://rothschildandco.tal.net/vx/lang-en-GB/mobile-0/appcentre-1/brand-4/candidate/so/pm/1/pl/1/opp/1050-2026-Discover-Rothschild-Co-Insight-Day/en-GB", closed: true },
  { firm: "Silver 8 Capital", title: "Summer 2027 SWE Internship", url: "https://silver8capital.com/swe-intern-1", closed: true },
  { firm: "Zebra Technologies", title: "2027 Year in Industry - UX Engineering", url: "http://careers.zebra.com/careers", closed: true },
  { firm: "Grant Thornton", title: "Public Sector Audit 12 Month Placement Programme (Summer 2027) - Bristol", url: "https://www.grantthornton.co.uk/careers/early-careers-job-search/public-sector-audit-12-month-placement-programme-summer-2027---bristol_trn27_224/", closed: true },
  { firm: "Antin Infrastructure Partners", title: "Investment | Internship", url: "https://antininfrastructurepartners-1655458195.teamtailor.com/jobs/8072275-investment-internship-london", closed: true },
  { firm: "Morgan Stanley", title: "2027 Internal Audit Summer Analyst Programme", url: "https://morganstanley.tal.net/vx/candidate/so/pm/1/pl/1/opp/21493", closed: true },
  { firm: "Morgan Stanley", title: "2027 Operations Summer Analyst Programme", url: "https://morganstanley.tal.net/vx/candidate/so/pm/1/pl/1/opp/21474", closed: true },
  { firm: "Expedia", title: "Software Development Engineering Intern 2027", url: "https://expedia.wd108.myworkdayjobs.com/en-US/private/details/Applied-Science-Intern---Masters---2027---London_R-110540?workerSubType=c553432013ba103b0b56537ed4c71d12&locations=c553432013ba103bbc5cdb239b2d53be", newUrl: "https://expedia.wd108.myworkdayjobs.com/en-US/private/job/UK---London/Software-Development-Engineering-Intern---June-2027---London_R-110551" },
  { firm: "M&G", title: "Technology Internship", url: "https://mgpru.wd3.myworkdayjobs.com/en-US/mandgprudential?q=Technology+Internship", newUrl: "https://mgpru.wd3.myworkdayjobs.com/en-US/mandgprudential/job/London/Technology-Internship--London-_R20891" },
  { firm: "Cambridge Associates", title: "Cloud Software Engineering Internship (2027 start)", url: "https://www.cambridgeconsultants.com/jobs/cambridgeconsultantslimited/cloud-software-engineering-internship-2027-start/?gh_jid=4988184101", company: "Cambridge Consultants" },
  { firm: "Cambridge Associates", title: "Software Engineering Internship (2027 start)", url: "https://www.cambridgeconsultants.com/jobs/cambridgeconsultantslimited/software-engineering-internship-2027-start/?gh_jid=4995733101", company: "Cambridge Consultants" },
  { firm: "Cambridge Associates", title: "Software Test Engineering Internship (2027 start)", url: "https://www.cambridgeconsultants.com/jobs/cambridgeconsultantslimited/software-test-engineering-internship-2027-start/?gh_jid=4995787101", company: "Cambridge Consultants" },
];

/** Every check, newest first: a listing checked twice takes the newer answer. */
// Checked 18 Dec 2026 in a browser, from the run's "dead link" and "closed and
// open" lists: where the programme moved, its page now; where the firm's own
// page says it's closed, closed.
export const CHECKED_18_DEC = [
  // Citi's student pages moved to jobs.citi.com; its spring insights are on its events site.
  // (Moved here from the 5 Dec check, which found it's for first years.)
  { firm: "Citi", title: "2027, Spring Insight, 1st Year Programme", url: "https://careers.citigroup.com/students-and-graduates/", newUrl: "https://citi.eightfold.ai/events/open?domain=citi.com&q=Spring+Insight&page=1&eventCategories=Pre-Internship+Program", years: { first: true, quote: "open to first-year students" }, on: "2026-12-05" },
  { firm: "Citi", title: "2027 Citi Summer Insight Programme", url: "https://careers.citigroup.com/students-and-graduates/", newUrl: "https://jobs.citi.com/early-career-programs-pre-internships" },
  // Rede's own page lists every programme as closed; there's no Spring into Rede on it.
  { firm: "Rede Partners", title: "Spring into Rede Insight Programme 2027", url: "https://www.rede-partners.com/join-us/graduate-scheme/", closed: true },
  { firm: "Rede Partners", title: "2027 Summer Intern Programme", url: "https://www.rede-partners.com/join-us/graduate-scheme/", closed: true },
  { firm: "Rede Partners", title: "2027 Industrial Placement Programme", url: "https://www.rede-partners.com/join-us/graduate-scheme/", closed: true },
  // "The application window is now closed", with no 2027 programme announced.
  { firm: "Gneiss Energy", title: "Summer Internship 2027", url: "https://gneiss.energy/about-us/careers", closed: true },
  // bet365's placements page: "Application closed" for its technology placement.
  { firm: "bet365", title: "Technology Industrial Placement", url: "https://www.bet365careers.com/en/graduates/overview", closed: true },
  { firm: "Baker Hughes", title: "Emerging Talent - Finance 2027 Opportunities", url: "https://careers.bakerhughes.com/global/en/early-careers-bh", newUrl: "https://careers.bakerhughes.com/global/en/Early-Careers-BakerHughes" },
  { firm: "Kraft Heinz", title: "1-Year Internship 2027", url: "https://careers.kraftheinz.com/early-careers", newUrl: "https://careers.kraftheinzcompany.com/early-careers" },
  // Knight Frank's early careers site; its internships open on 11 Jan 2027.
  { firm: "Knight Frank", title: "Opening Doors to Property", url: "https://knightfrankearlycareers.com/jobs/opening-doors-to-property/", newUrl: "https://knightfrankearlycareers.com/internships/" },
  // PwC's summer internships still open (jobs.pwc.co.uk): audit in Aberdeen, Bristol, Cardiff
  // and Newcastle; advisory and consulting in Belfast, Cardiff, Leeds and Bristol; strategy in
  // Belfast. Audit in these places isn't there any more.
  ...["Cambridge", "East Midlands", "Leeds", "Southampton", "Reading", "Watford"].map((place) => ({
    firm: "PwC",
    title: `Summer Internship Programme 2027 - Audit & Assurance - ${place}`,
    url: "https://pwc.to/4z906sX",
    closed: true,
  })),
];

const PWC_LINK = "https://pwc.to/4z906sX";
const PWC_SEARCH = "https://jobs.pwc.co.uk/uk/en/search-results?keywords=Summer%20Internship";

// Checked 20 Dec 2026, from the run's "dead link" and "careers pages that moved" lists.
export const CHECKED_20_DEC = [
  // The listing had PIMCO's students page as its link (a site's mix-up); Pictet's own internships page.
  { firm: "Pictet Asset Management", title: "Equities Business Management Summer Internship 2027", url: "https://www.pimco.co.uk/en-gb/our-firm/careers/students", newUrl: "https://www.pictet.com/ch/en/careers/internship-programmes" },
  // Goldman's programme pages moved under programs-and-internships, which (20 Dec) has no
  // Get Set for GS or any spring insight: shown as not open (src/checked-dates.js).
  { firm: "Goldman Sachs", title: "Get Set for GS Spring Insight Programme", url: "https://www.goldmansachs.com/careers/students/programs/emea/get-set-for-gs-spring-insight-programme.html", newUrl: "https://www.goldmansachs.com/careers/students/programs-and-internships" },
  // Hamilton Lane's entry-level page has gone; its careers page lists the internships.
  { firm: "Hamilton Lane", title: "Summer Intern, Portfolio Management Group", url: "https://www.hamiltonlane.com/en-us/careers/entry-level-programs", newUrl: "https://www.hamiltonlane.com/en-us/careers" },
  // PwC's summer internships (jobs.pwc.co.uk, checked in Chrome 20 Dec): 9 open, each with
  // Apply. Every listing went to one page whose "closed" text is hidden template text. Open
  // ones go to their own job page (or the search, for one that's several places); business
  // areas PwC no longer lists (Audit & Assurance under that name, Finance, Business
  // Application and Customer Consulting) are closed. Audit in Aberdeen, Bristol, Cardiff and
  // Newcastle is now "Audit, Accounting, Tax and Finance".
  ...[
    ["Summer Internship Programme 2027", PWC_SEARCH],
    ["Summer Internship Programme 2027 - Audit, Accounting, Tax and Finance", PWC_SEARCH],
    ["Summer Internship Programme 2027 - Advisory and Consulting", PWC_SEARCH],
    ["Summer Internship Programme 2027 - Strategy", "https://jobs.pwc.co.uk/uk/en/job/768276WD/Summer-Internship-Strategy-Belfast"],
    ["Summer Internship Programme 2027 - Audit & Assurance - Aberdeen", "https://jobs.pwc.co.uk/uk/en/job/EC202643/Summer-Internship-Audit-Accounting-Tax-and-Finance-Aberdeen"],
    ["Summer Internship Programme 2027 - Audit & Assurance - Bristol", "https://jobs.pwc.co.uk/uk/en/job/EC202646/Summer-Internship-Audit-Accounting-Tax-and-Finance-Bristol"],
    ["Summer Internship Programme 2027 - Audit & Assurance - Cardiff", "https://jobs.pwc.co.uk/uk/en/job/EC202648/Summer-Internship-Audit-Accounting-Tax-and-Finance-Cardiff"],
    ["Summer Internship Programme 2027 - Audit & Assurance - Newcastle", "https://jobs.pwc.co.uk/uk/en/job/EC202655/Summer-Internship-Audit-Accounting-Tax-and-Finance-Newcastle"],
  ].map(([title, newUrl]) => ({ firm: "PwC", title, url: PWC_LINK, newUrl })),
  ...[
    "Summer Internship Programme 2027 - Finance Consulting",
    "Summer Internship Programme 2027 - Business Application Consulting",
    "Summer Internship Programme 2027 - Customer Consulting",
    "Summer Internship Programme 2027 - Customer Consulting - Cardiff",
    "Summer Internship Programme 2027 - Customer Consulting - Bristol",
    "Summer Internship Programme 2027 - Audit & Assurance",
  ].map((title) => ({ firm: "PwC", title, url: PWC_LINK, closed: true })),
  // EY's Audit Industrial Placement (ukstudents.ey.com, 21 Dec): "Applications for this role are
  // closed." Only the Northern Ireland intake (Belfast) is open, and that's listed on its own
  // ("Audit Industrial Placement – Northern Ireland – July 2027", closes 3 Jan 2027).
  ...["https://ukstudents.ey.com/", "https://ukstudents.ey.com/page/2/"].map((url) => ({ firm: "EY", title: "Audit Industrial Placement - July 2027", url, closed: true })),
  // Tesco's internships search (Chrome, 20 Dec): 9 internships, none in finance.
  { firm: "Tesco", title: "Finance Internship", url: "https://www.tesco.com/careers/en-GB/our-teams/early-careers/internships", closed: true },
];

// CD&R's one spring programme, from its own application page (read 22 Dec 2026). Its campaign
// is called "CD&R Spring Insight Programme 2027", the heading on it "Private Equity Spring
// Insight 2027" (The Trackr's name for it), and the form "Private Equity Spring Insight
// Application 2027". Also the page kept by hand in src/sources/firm-boards.js.
export const CDR_SPRING_INSIGHT = {
  title: "Private Equity Spring Insight 2027",
  url: "https://apptrkr.io/cdr/cdr-spring-insight-programme-2027",
  // "Available for 7th to 9th April 2027 (N.B. CD&R will cover travel to London and accommodation costs)";
  // "Minimum of 8 weeks of internship experience completed, or lined-up, in M&A, private equity or consulting".
  details: "Private equity · London, 7–9 April 2027 · Travel and accommodation covered · For students finishing in 2027 or 2028 · Needs 8 weeks of internships, done or lined up",
  years: { first: false, quote: "Students completing their studies (Bachelor’s and Masters’) between 2027 and 2028 with availability for internships in 2028" },
};

// Checked 22 Dec 2026: what CD&R's page says goes onto The Trackr's listing of it, whichever
// of CD&R's pages The Trackr links to. Its home page says nothing about the programme, so
// that link is swapped for the application page.
export const CHECKED_22_DEC = CDR_PAGES.map((url) => ({
  firm: "CD&R",
  title: CDR_SPRING_INSIGHT.title,
  url,
  ...(url === "https://www.cdr.com/" ? { newUrl: CDR_SPRING_INSIGHT.url } : {}),
  years: CDR_SPRING_INSIGHT.years,
  details: CDR_SPRING_INSIGHT.details,
}));

// Checked 22 Dec 2026 on the firms' own pages: for school pupils, not university students, so
// left off the list. PKF Smith Cooper's says "Are you a motivated school or college student eager
// to gain a week of hands-on experience in the world of accounting and advisory services?"
export const FOR_SCHOOLS_22_DEC = [
  { firm: "PKF Smith Cooper", title: "Work Experience 2027", url: "https://pkfsmithcooper.teamtailor.com/jobs/8571164-work-experience-2027", closed: true },
];

// Checked 22 Dec 2026 on the firms' own pages: shown as open to first years, but the firm says otherwise.
export const YEARS_22_DEC = [
  // PwC's own job pages, the ones the 20 Dec check links to ("open to all undergraduates" there is about the subject studied).
  // Advisory and Consulting links to a search: the quote is from its London page (jobs.pwc.co.uk, EC202641).
  { firm: "PwC", title: "Summer Internship Programme 2027 - Audit & Assurance - Aberdeen", url: "https://jobs.pwc.co.uk/uk/en/job/EC202643/Summer-Internship-Audit-Accounting-Tax-and-Finance-Aberdeen", years: { first: false, quote: "You’ll need to be in your penultimate year of an undergraduate or postgraduate degree" } },
  { firm: "PwC", title: "Summer Internship Programme 2027 - Audit & Assurance - Bristol", url: "https://jobs.pwc.co.uk/uk/en/job/EC202646/Summer-Internship-Audit-Accounting-Tax-and-Finance-Bristol", years: { first: false, quote: "You’ll need to be in your penultimate year of an undergraduate or postgraduate degree" } },
  { firm: "PwC", title: "Summer Internship Programme 2027 - Audit & Assurance - Cardiff", url: "https://jobs.pwc.co.uk/uk/en/job/EC202648/Summer-Internship-Audit-Accounting-Tax-and-Finance-Cardiff", years: { first: false, quote: "You’ll need to be in your penultimate year of an undergraduate or postgraduate degree" } },
  { firm: "PwC", title: "Summer Internship Programme 2027 - Audit & Assurance - Newcastle", url: "https://jobs.pwc.co.uk/uk/en/job/EC202655/Summer-Internship-Audit-Accounting-Tax-and-Finance-Newcastle", years: { first: false, quote: "You’ll need to be in your penultimate year of an undergraduate or postgraduate degree" } },
  { firm: "PwC", title: "Summer Internship Programme 2027 - Advisory and Consulting", url: "https://jobs.pwc.co.uk/uk/en/search-results?keywords=Summer%20Internship", years: { first: false, quote: "You’ll need to be in your penultimate year of an undergraduate or postgraduate degree" } },
  { firm: "Talos", title: "Quantitative Analyst Intern", url: "https://jobs.ashbyhq.com/Talos-Trading/d6d0c99a-f281-4efe-89c4-026f7f5edc2b", years: { first: false, quote: "Graduating class of 2028 and 2029 pursuing a Masters or Doctorate degree" } },
  // Its programme page (gic.careers/programmes/gic-inspires-women-mentorship-programme).
  { firm: "GIC", title: "GIC INSPIRES – Women Mentorship Programme", url: "https://gic.careers/", years: { first: false, quote: "Female students graduating with a Bachelor’s or Master’s degree programme from December 2027 – July 2028" }, details: "For women finishing a Bachelor's or Master's between December 2027 and July 2028" },
];

// Checked 22 Dec 2026, from its advert: a US job (Lenox), not one for the UK. "Candidates must have
// permanent, unrestricted U.S. work authorization."
export const NOT_UK_22_DEC = [
  { firm: "Oliver Wyman", title: "Oliver Wyman Actuarial - Internship - Summer 2027", url: "https://mmc.wd1.myworkdayjobs.com/careers/job/New-York---1166/Oliver-Wyman-Actuarial---Internship---Summer-2027_R_356561-1", closed: true },
];

// Checked 24 Dec 2026 on the firm's own page, as a visitor sees it: "Sorry - this vacancy is no longer
// available", and that it closed at 23:59 the day before. (Its pages carry those words hidden while a
// job is open too, so the watcher can't tell.)
export const CHECKED_24_DEC = [
  { firm: "Energia", title: "Trading Placement", url: "https://energiagroup.current-vacancies.com/Jobs/Advert/4377746", closed: true },
  // Its page (optiver.com, FutureFocus: Quants 2027): "Applications for UK and Republic of Ireland university
  // applicants are now closed." The deadline it shows, 1 February, is for everyone else.
  { firm: "Optiver", title: "FutureFocus: Quants 2027", url: "https://grnh.se/z8d26oow2us", closed: true },
];

// Checked 28 Dec 2026 on the firms' own pages, from the morning run's "dead link" list.
const AG_SCHEMES = "https://earlycareers.addleshawgoddard.com/careers/placement-schemes-internships/";
// In England; Scotland's are for "third or fourth year LLB students", or graduates.
const AG_YEARS = { first: false, quote: "Candidates who are within their penultimate year of a law degree or final year of a non-law degree, or beyond" };
export const CHECKED_28_DEC = [
  // Addleshaw Goddard's careers page became a site of its own, so both were dropped while open (dates in src/checked-dates.js).
  { firm: "Addleshaw Goddard", title: "Easter Work Placement 2027", url: "https://www.addleshawgoddard.com/en/careers/", newUrl: AG_SCHEMES, years: AG_YEARS, details: "London and Edinburgh/Glasgow, 5–9 April 2027 · Closes at midday" },
  { firm: "Addleshaw Goddard", title: "Legal Summer Vacation Scheme 2027", url: "https://www.addleshawgoddard.com/en/careers/", newUrl: AG_SCHEMES, years: AG_YEARS, details: "Leeds, London, Manchester and Edinburgh/Glasgow, two weeks in June or July 2027 · Closes at midday" },
  // Moved, and not open yet: each page describes the programme, and none was advertised on 28 December.
  { firm: "Aston Martin", title: "Manufacturing Operations Intern 2027", url: "https://www.astonmartin.com/en/corporate/careers/early-careers", newUrl: "https://astonmartincareers.com/industrial-placements" },
  { firm: "Pell Frischmann", title: "Placement Engineer 2027", url: "https://www.pellfrischmann.com/careers/", newUrl: "https://pellfrischmann.com/our-careers/work-placements/" },
  // The same move as its finance programme (18 Dec, below).
  { firm: "Baker Hughes", title: "Baker Hughes Intern Programme 2027", url: "https://careers.bakerhughes.com/global/en/early-careers-bh", newUrl: "https://careers.bakerhughes.com/global/en/Early-Careers-BakerHughes" },
  // "Applications for our September 2027 cohort are open from 28 September to 18 October 2026." (careers.mclaren.com/early-careers)
  { firm: "McLaren Automotive", title: "Engineering Intern Scheme 2027", url: "https://cars.mclaren.com/uk_en/careers/early-careers", closed: true },
  // Its London summer vacation scheme: "Applications close: Monday 9th November 2026" (careers.aoshearman.com/en/london-vacation-schemes).
  // Belfast's: "Not currently accepting applications."
  { firm: "A&O Shearman", title: "Summer Internship 2027", url: "https://www.aoshearman.com/en/careers", closed: true },
];

// Checked 31 Dec 2026: what a student reading the firm's page needs to know first (dates in src/checked-dates.js).
const OLD_DATE = "Its page still gives an old closing date, 25 September";
const BARCLAYS_DATA_YEARS = { first: false, quote: "you must be in your penultimate year of university" };
export const CHECKED_31_DEC = [
  { firm: "Barclays", title: "2027 Customer and Digital - Data Science Summer Internship Programme Glasgow", url: "https://barclays.wd3.myworkdayjobs.com/External_Career_Site_Barclays/job/Glasgow-Campus/XMLNAME-2027-Customer-and-Digital---Data-Science-Summer-Internship-Programme-Glasgow_JR-0000129291", years: BARCLAYS_DATA_YEARS, details: `Advertised again on 8 December · ${OLD_DATE}` },
  { firm: "Barclays", title: "2027 Customer and Digital - Data Science Summer Internship Programme London", url: "https://barclays.wd3.myworkdayjobs.com/External_Career_Site_Barclays/job/Canary-Wharf-1-Churchill-Place/XMLNAME-2027-Customer-and-Digital---Data-Science-Summer-Internship-Programme-London_JR-0000129301", years: BARCLAYS_DATA_YEARS, details: `Advertised again on 15 December · ${OLD_DATE}` },
  // Lloyds' own adverts for the two Higherin has under a slightly different title, so each is listed once.
  { firm: "Lloyds Banking Group", title: "Software Engineer Industrial Placement - Bristol", url: "https://higherin.com/jobs/44408/lloyds-banking-group/software-engineer-industrial-placement-bristol", newUrl: "https://lbg.wd3.myworkdayjobs.com/Undergraduate_careers/job/Bristol/Software-Engineering-Industrial-Placement--Bristol-_163354-1" },
  { firm: "Lloyds Banking Group", title: "Software Engineer Industrial Placement - Edinburgh", url: "https://higherin.com/jobs/44406/lloyds-banking-group/software-engineer-industrial-placement-edinburgh", newUrl: "https://lbg.wd3.myworkdayjobs.com/Undergraduate_careers/job/Edinburgh/Software-Engineering-Industrial-Placement---Edinburgh-_163359-1" },
  // "You will either be in the final year of your undergraduate studies, or a current Master's or PhD student in Economics", and "Students
  // in the 2nd year of their undergraduate studies should apply the following academic year". Most summer internships are for that year.
  { firm: "NERA", title: "Summer Internship 2027", url: "https://careers.marsh.com/global/en/job/R_363208/NERA-Summer-Intern-2027-London", years: { first: false, quote: "in the final year of your undergraduate studies" }, details: "For final-year undergraduates, or master’s and PhD students in economics" },
];

export const HAND_CHECKS = [
  ["2026-12-31", CHECKED_31_DEC],
  ["2026-12-28", CHECKED_28_DEC],
  ["2026-12-24", CHECKED_24_DEC],
  ["2026-12-22", [...CHECKED_22_DEC, ...FOR_SCHOOLS_22_DEC, ...YEARS_22_DEC, ...NOT_UK_22_DEC]],
  ["2026-12-20", CHECKED_20_DEC],
  ["2026-12-18", CHECKED_18_DEC],
  ["2026-12-07", FIXED_7_DEC],
  ["2026-12-05", CHECKED_5_DEC],
  ["2026-11-24", HAND_CHECKED],
].flatMap(([on, checks]) => checks.map((check) => ({ on, ...check })));

const page = (url) => (url ?? "").split(/[?#]/)[0].replace(/\/$/, "").toLowerCase();
const words = (title) => (title ?? "").toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Applies the hand checks: drops the listings found closed, swaps moved
 * links, corrects firms' names and says who each is for (`years`, from
 * "hand": src/years.js puts it first). Then the closing dates checked on
 * the firms' own pages (src/checked-dates.js), which win over any site's.
 * Returns what was dropped. Nothing applies after HAND_CHECKED_UNTIL.
 */
export function applyHandChecks(results, { checks = HAND_CHECKS, dates = CHECKED_DATES, until = HAND_CHECKED_UNTIL, now = new Date() } = {}) {
  if (londonToday(now) > until) return [];
  const matches = (e) => (c) => words(c.title) === words(e.title) && page(c.url) === page(e.url);
  const find = (e) => checks.find(matches(e));
  const dropped = [];
  for (const r of results) {
    if (r.error) continue;
    r.entries = r.entries.filter((e) => {
      const dated = dates.find(matches(e));
      if (dated?.closed) {
        dropped.push(e);
        return false;
      }
      if (dated) applyDate(e, dated);
      const check = find(e);
      if (!check) return true;
      if (check.closed) {
        dropped.push(e);
        return false;
      }
      if (check.newUrl) e.url = check.newUrl;
      if (check.company) e.company = check.company;
      if (check.kind) {
        e.kind = check.kind;
        e.wide = true;
      }
      // Added once: the checks run twice, before and after the links are tidied.
      if (check.details && !e.details?.includes(check.details)) e.details = [e.details, check.details].filter(Boolean).join(" · ");
      if (check.years) e.years = { first: check.years.first, quote: check.years.quote, from: "hand", ...(check.on ? { on: check.on } : {}) };
      return true;
    });
  }
  return dropped;
}

/** A date checked on the firm's own page, onto its listing (see src/checked-dates.js). */
export function applyDate(e, d) {
  // No closing date any more ("reviewed on a rolling basis"): a site's old date would hide it.
  if (d.rolling) {
    e.deadline = null;
    e.mayCloseEarly = true;
    if (e.application) e.application = { ...e.application, rolling: true };
  }
  // The firm's page doesn't say it reads applications as they arrive, though a site does.
  if (d.notRolling && e.application) e.application = { ...e.application, rolling: null };
  if (d.deadline) e.deadline = d.deadline;
  if (d.eventDate) e.eventDate = d.eventDate;
  if (d.opened) e.opened = d.opened;
  if (d.opens) e.opening = { ...e.opening, opens: d.opens };
  if (d.mayCloseEarly) e.mayCloseEarly = true;
  if (d.verified) e.verified = { ...d.verified };
  // Open after all: not "not open yet" any more (the note settleLinks wrote from it goes too).
  // Marked as found by hand, so it isn't announced as "just opened": it may have opened weeks ago.
  if (d.open) {
    e.opening = null;
    e.checkedOpen = true;
    if (e.details) e.details = e.details.replace(/^(?:Not open yet[^·]*|Opens \d[^·]*)(?:\s*·\s*)?/, "") || null;
  }
  if (d.notOpen) e.checkedNotOpen = true;
  // Not on the firm's site at all now (closed for this year, or not posted yet):
  // "Not open yet", with no date and nothing saying it's taking applications.
  if (d.notOpenNow) {
    e.deadline = null;
    e.mayCloseEarly = false;
    e.checkedNotOpen = true;
    if (e.application) e.application = { ...e.application, rolling: null };
    const rest = (e.details ?? "").split(" · ").filter((part) => !/^(?:Rolling|Not open yet|Opens \d|Applications? (?:just )?open)/i.test(part));
    e.details = ["Not open yet", ...rest].join(" · ");
  }
}
