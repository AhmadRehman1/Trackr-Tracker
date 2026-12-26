// The audit of 26 December 2026 (see src/audited.js for the fields).
const FIRM = { on: "2026-12-26", by: "firm" };
const SITES = { on: "2026-12-26", by: "aggregator" };

export const AUDITED = {
  // ---- Dates that were wrong, or missing, and close soon
  "trackr:v54vheoze8": { firm: "Orrick, Herrington & Sutcliffe", title: "Vacation Scheme Summer 2027", open: true, deadline: "2026-12-31", verified: FIRM, newUrl: "https://www.orrick.com/en/Careers/Global-locations/Careers-in-the-UK/London-Office-Read-more", why: "open from 1 September 2026 until 31 December 2026" },
  "trackr:6we0yj0ly5": { firm: "Broadfield", title: "Vacation Scheme", deadline: "2026-12-31", verified: FIRM, newUrl: "https://broadfieldlaw.com/uk/early-careers/vacation-schemes/", details: "Not London, which has closed", why: "close on 31st December 2026. Please note, our London vacation scheme has already closed" },
  "targetjobs:job-266503": { firm: "Uniper", title: "Asset Incomes Industrial Placement", deadline: "2027-01-01", verified: FIRM, why: "Application deadline : 01/01/2027" },
  "targetjobs:job-266493": { firm: "Uniper", title: "Engineering Undergraduate - Project Development", deadline: "2027-01-01", verified: FIRM, why: "Application deadline : 01/01/2027" },
  "targetjobs:job-265983": { firm: "BDO Global", title: "2027 Audit Summer Internship Programme", deadline: "2027-01-03", verified: FIRM, why: "Closing date for applications is Sunday 3rd January 2027" },
  "trackr:xmllaq67ad": { firm: "BDO Global", title: "Explore BDO Insight Programme", deadline: "2027-01-03", verified: FIRM, why: "its Workday board's end date" },
  "trackr:zudbqaphq9": { firm: "Morrison Foerster", title: "Summer Vacation Scheme 2027", open: true, deadline: "2027-01-04", verified: SITES, why: "AllAboutLaw: Application Deadline: 4 January 2027 (the firm's page needs a browser)" },
  "trackr:no2r51vw3s": { firm: "Pinsent Masons", title: "Vacation Placement (Scotland)", deadline: "2027-01-06", verified: FIRM, details: "Closes at 12pm", why: "Applications close: 6th January 2027 at 12pm noon" },
  "trackr:bvtoucggko": { firm: "Vinson & Elkins", title: "Summer 2027 Vacation Scheme", deadline: "2027-01-08", verified: FIRM, years: { first: false, quote: "applicants should be, at a minimum, in the penultimate year of their degree" }, why: "11 June is the autumn and winter scheme's" },
  "trackr:rtt79rsij9": { firm: "Penningtons Manches Cooper", title: "Summer Vacation Scheme 2027", open: true, deadline: "2027-01-11", verified: FIRM, newUrl: "https://www.penningtonslaw.com/careers/early-careers/vacation-schemes/", why: "the deadline has been extended to 11 January" },
  "trackr:ldtf1mugcq": { firm: "Bevan Brittan", title: "Summer Vacation Scheme", deadline: "2027-01-12", verified: FIRM, why: "Apply for our 2027 Vacation Scheme before Tuesday 12 January 2027" },
  "trackr:niup2m52fp": { firm: "Travers Smith", title: "Summer Vacation Scheme 2027", open: true, deadline: "2027-01-15", verified: FIRM, newUrl: "https://www.traverssmith.com/join-us/early-careers/becoming-a-trainee-solicitor", details: "Closes at midday", why: "Applications Open 16 October 2026 – 15 January 2027 (at midday)" },
  "trackr:3oe21wdn4m": { firm: "Cleary Gottlieb Steen & Hamilton", title: "Spring Vacation Scheme 2027", open: true, deadline: "2027-01-29", verified: SITES, newUrl: "https://www.clearygottlieb.com/locations/london/legal-landing-page/vacation-schemes", why: "opened 21 September 2026; TargetJobs and the firm's brochure: 29 January" },
  "trackr:6uvl5l16j8": { firm: "Cleary Gottlieb Steen & Hamilton", title: "Summer Vacation Scheme", open: true, deadline: "2027-01-29", verified: SITES, newUrl: "https://www.clearygottlieb.com/locations/london/legal-landing-page/vacation-schemes", why: "as the spring scheme" },

  // ---- Closed
  "trackr:2nzovkyy0o": { firm: "Mishcon de Reya", title: "Vacation Scheme: Spring 2027", closed: true, why: "Applications close Friday 27 November 2026" },
  "trackr:hasrsjlmhq": { firm: "Mishcon de Reya", title: "Vacation Scheme", closed: true, why: "Applications close Friday 18 December 2026" },
};
