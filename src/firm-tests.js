// What each firm's application asks you to sit, for its early-careers
// programmes, from the firm's own careers pages where they say (else a
// reputable careers site), with the firm's own preparation pages. Listings
// rarely say this themselves, so it's added by firm. Firms change their
// tests from year to year, so it's shown as "usually" and the invite wins.
//
// Each entry: match (tested against the company name), name (as shown on
// the test preparation page), tests (provider names
// from src/practice.js, or "own" for the firm's own test or game), what (one
// plain sentence), prep ([{ label, url }] official pages), source (URLs).
// Every URL is checked weekly by `npm run check:links`.

import { PROVIDERS } from "./practice.js";

export const FIRMS = [
  // Banks and advisory firms (researched October 2026).
  {
    match: /goldman/i,
    name: "Goldman Sachs",
    tests: ["HireVue", "HackerRank"],
    what: "A HireVue video interview of about 30 minutes after you apply; engineering applicants also take a HackerRank coding test.",
    prep: [
      { label: "Goldman Sachs: how to prepare", url: "https://www.goldmansachs.com/careers/students/prepare" },
    ],
    source: ["https://www.goldmansachs.com/careers/students/prepare"],
  },
  {
    match: /j\.?\s?p\.?\s?morgan|jpmorgan/i,
    name: "J.P. Morgan",
    tests: ["HireVue", "HackerRank"],
    what: "The first round is a recorded HireVue video interview. Technology applicants also get a HackerRank coding test.",
    prep: [
      { label: "JPMorganChase: how we hire (FAQs)", url: "https://www.jpmorganchase.com/careers/how-we-hire/faqs" },
      { label: "JPMorganChase: application and interview handbook (PDF)", url: "https://www.jpmorganchase.com/content/dam/jpmorganchase/documents/careers/jpmc-digital-handbook.pdf" },
    ],
    source: ["https://www.jpmorganchase.com/careers/how-we-hire/faqs"],
  },
  {
    match: /morgan stanley/i,
    name: "Morgan Stanley",
    tests: ["HireVue"],
    what: "Usually a recorded HireVue video interview before live interviews. Morgan Stanley doesn't publish its UK test steps, so check your invite.",
    prep: [
      { label: "Morgan Stanley: interview preparation", url: "https://www.morganstanley.com/people-opportunities/students-graduates/resources/interview-preparation" },
      { label: "Morgan Stanley: video interview tips", url: "https://www.morganstanley.com/articles/tips-for-video-interviews" },
    ],
    source: ["https://www.morganstanley.com/articles/tips-for-video-interviews"],
  },
  {
    match: /^citi(\b|group)/i,
    name: "Citi",
    tests: [],
    what: "After you apply, an online skills survey (technology roles get a coding test), then a one-to-one interview.",
    prep: [
      { label: "Citi: early careers application process", url: "https://jobs.citi.com/early-careers" },
    ],
    source: ["https://jobs.citi.com/early-careers"],
  },
  {
    match: /bank of america|\bbofa\b/i,
    name: "Bank of America",
    tests: ["HireVue"],
    what: "Your application and a HireVue video interview must both be done by the deadline. Do the practice questions first.",
    prep: [
      { label: "Bank of America: application process and video interview tips", url: "https://careers.bankofamerica.com/en-us/students/application-process" },
    ],
    source: ["https://careers.bankofamerica.com/en-us/students/application-process"],
  },
  {
    match: /barclays/i,
    name: "Barclays",
    tests: [],
    what: "Two short interactive online assessments you can do on your phone, with practice tests on Barclays' own platform.",
    prep: [
      { label: "Barclays: application process", url: "https://search.jobs.barclays/internship-graduate-application" },
      { label: "Barclays: hints and tips", url: "https://search.jobs.barclays/hints-and-tips" },
    ],
    source: ["https://search.jobs.barclays/internship-graduate-application"],
  },
  {
    match: /deutsche bank/i,
    name: "Deutsche Bank",
    tests: [],
    what: "An online situational judgement test, then reasoning tests and a recorded video interview: two minutes to prepare, two to answer, one attempt.",
    prep: [
      { label: "Deutsche Bank: let's prepare", url: "https://careers.db.com/students-graduates/your-application/" },
      { label: "Deutsche Bank: application FAQs", url: "https://careers.db.com/students-graduates/your-application/faq/" },
    ],
    source: ["https://careers.db.com/students-graduates/your-application/"],
  },
  {
    match: /^ubs\b/i,
    name: "UBS",
    tests: ["Aon"],
    what: "Online reasoning tests and a Culture Match test within seven days (no retakes), then a recorded video interview.",
    prep: [
      { label: "UBS: early careers FAQs", url: "https://www.ubs.com/global/en/careers/early-careers/faqs-university-students.html" },
      { label: "UBS: video interview tips", url: "https://www.ubs.com/global/en/careers/about-us/stories/2017/10-tips-for-video-interview-success.html" },
    ],
    source: ["https://www.ubs.com/global/en/careers/early-careers/faqs-university-students.html"],
  },
  {
    match: /^hsbc/i,
    name: "HSBC",
    tests: ["Cappfinity"],
    what: "One online assessment of about 40 minutes with short written and video answers.",
    prep: [
      { label: "HSBC: application guide", url: "https://www.hsbc.com/careers/students-and-graduates/application-guide" },
      { label: "HSBC: Practice Zone", url: "https://hsbc.preparationplus.com" },
    ],
    source: ["https://www.hsbc.com/careers/students-and-graduates/application-guide"],
  },
  {
    match: /nomura/i,
    name: "Nomura",
    tests: ["Aon"],
    what: "Aon online assessments within five days of the invite, then a phone interview.",
    prep: [
      { label: "Nomura: application process", url: "https://www.nomura.com/careers/early-careers/application-process/" },
      { label: "Nomura: interview tips", url: "https://www.nomura.com/careers/early-careers/interview-tips/" },
    ],
    source: ["https://www.nomura.com/careers/early-careers/application-process/"],
  },
  {
    match: /bnp paribas/i,
    name: "BNP Paribas",
    tests: ["Aon"],
    what: "Spring insight applicants send a CV and take Aon online tests, then have an interview.",
    prep: [
      { label: "BNP Paribas UK: FAQs", url: "https://careers.bnpparibas.co.uk/faqs/" },
    ],
    source: ["https://careers.bnpparibas.co.uk/spring-insights/"],
  },
  {
    match: /^lloyds banking|^lloyds bank\b/i,
    name: "Lloyds Banking Group",
    tests: ["Cappfinity"],
    what: "A 60-minute online assessment, then a job insight assessment with video and written answers.",
    prep: [
      { label: "Lloyds Banking Group: application process", url: "https://www.lloydsbankinggrouptalent.com/our-opportunities/undergraduates/summer-internship-application-process/" },
      { label: "Lloyds Banking Group: Assessment Practice Zone", url: "https://lbg.preparationplus.com/" },
    ],
    source: ["https://www.lloydsbankinggrouptalent.com/our-opportunities/undergraduates/summer-internship-application-process/"],
  },
  {
    match: /santander/i,
    name: "Santander",
    tests: [],
    what: "Some roles use three short online games and a recorded video interview of 4 to 5 questions, done within 7 days.",
    prep: [
      { label: "Santander UK: application process", url: "https://www.santander.com/en/careers/uk-careers/the-application-process" },
      { label: "Santander UK: tips and advice", url: "https://www.santander.com/en/careers/uk-careers/the-application-process/tips-advice" },
    ],
    source: ["https://www.santander.com/en/careers/uk-careers/the-application-process"],
  },
  {
    match: /standard chartered/i,
    name: "Standard Chartered",
    tests: [],
    what: "A Skills Insight Assessment (behaviour and reasoning), then a recorded Workplace Scenarios video interview.",
    prep: [
      { label: "Standard Chartered: application hints and tips", url: "https://www.sc.com/en/global-careers/early-careers/apply/hints-and-tips/" },
      { label: "Standard Chartered: Skills Insight Assessment", url: "https://www.sc.com/en/global-careers/candidate-experience/skills-insight-assessment/" },
    ],
    source: ["https://www.sc.com/en/global-careers/early-careers/apply/"],
  },
  {
    match: /scotiabank/i,
    name: "Scotiabank",
    tests: [],
    what: "Apply with a CV, then a recorded video interview, a virtual panel interview and an assessment centre.",
    prep: [],
    source: ["https://jobs.scotiabank.com/"],
  },
  {
    match: /macquarie/i,
    name: "Macquarie",
    tests: [],
    what: "An online psychometric test (your recruiter sends a practice link), then a recorded video interview.",
    prep: [
      { label: "Macquarie: graduate and intern recruitment process", url: "https://www.macquarie.com/uk/en/careers/graduates-and-interns/recruitment-process.html" },
    ],
    source: ["https://www.macquarie.com/uk/en/careers/graduates-and-interns/recruitment-process.html"],
  },
  {
    match: /^lazard/i,
    name: "Lazard",
    tests: ["Criteria"],
    what: "About 35 to 40 minutes of Criteria tests: a 15-minute aptitude test (no calculator), a behavioural questionnaire and a recorded video.",
    prep: [
      { label: "Lazard: UK early careers assessment process", url: "https://www.lazard.com/about-lazard/locations/united-kingdom/careers-in-the-united-kingdom/early-career-programmes-in-the-uk/" },
    ],
    source: ["https://www.lazard.com/about-lazard/locations/united-kingdom/careers-in-the-united-kingdom/early-career-programmes-in-the-uk/"],
  },
  {
    match: /rothschild/i,
    name: "Rothschild & Co",
    tests: [],
    what: "An untimed online assessment arrives within 3 working days of applying and must be finished by the deadline. No extensions.",
    prep: [
      { label: "Rothschild & Co: students and graduates FAQs", url: "https://www.rothschildandco.com/en/careers/students-and-graduates/faqs/" },
    ],
    source: ["https://www.rothschildandco.com/en/careers/students-and-graduates/faqs/"],
  },
  {
    match: /pjt partners/i,
    name: "PJT Partners",
    tests: [],
    what: "A Suited online assessment, linked in the job description, as part of your application.",
    prep: [
      { label: "PJT Partners: students", url: "https://www.pjtpartners.com/careers/students" },
    ],
    source: ["https://www.pjtpartners.com/careers/students"],
  },
  {
    match: /moelis/i,
    name: "Moelis",
    tests: [],
    what: "A 30-minute Suited assessment. You take it once and can share the result with other firms that use Suited.",
    prep: [
      { label: "Moelis: application process and Suited FAQ", url: "https://www.moelis.com/careers/explore-opportunities/" },
    ],
    source: ["https://www.moelis.com/careers/explore-opportunities/"],
  },
  {
    match: /houlihan lokey/i,
    name: "Houlihan Lokey",
    tests: [],
    what: "No online test is listed: a phone interview after you apply, then in-person interviews.",
    prep: [
      { label: "Houlihan Lokey: how to apply", url: "https://hl.com/careers/early-careers/how-to-apply/" },
    ],
    source: ["https://hl.com/careers/early-careers/how-to-apply/"],
  },
  {
    match: /perella weinberg/i,
    name: "Perella Weinberg",
    tests: [],
    what: "No online test when you apply. The final assessment day includes verbal and numerical tests, interviews and a case study.",
    prep: [
      { label: "Perella Weinberg: intern and graduate recruitment", url: "https://pwpartners.com/careers/intern-graduate-recruitment/" },
    ],
    source: ["https://pwpartners.com/careers/intern-graduate-recruitment/"],
  },
  {
    match: /piper sandler/i,
    name: "Piper Sandler",
    tests: ["HireVue"],
    what: "A recorded HireVue video interview first (with prep time and a re-record), then live interviews.",
    prep: [
      { label: "Piper Sandler: how we hire", url: "https://www.pipersandler.com/careers/how-we-hire" },
    ],
    source: ["https://www.pipersandler.com/careers/how-we-hire"],
  },
  // Consulting, accountancy, asset managers, trading firms and others.
  {
    match: /^pwc\b/i,
    name: "PwC",
    tests: ["SHL"],
    what: "A two-part SHL online test (a behavioural profile, then a timed thinking test), then an on-demand video interview on SHL.",
    prep: [],
    source: ["https://targetjobs.co.uk/careers-advice/cvs-applications-and-tests/pwc-graduate-application-process-explained"],
  },
  {
    match: /deloitte/i,
    name: "Deloitte",
    tests: ["Cappfinity"],
    what: "An immersive online assessment, then a job simulation with recorded video answers. Spring into Deloitte ends after the job simulation.",
    prep: [
      { label: "Deloitte: early careers assessment process", url: "https://www.deloitte.com/uk/en/careers/early-careers/early-careers-assessment.html" },
      { label: "Deloitte: Candidate Zone practice", url: "https://deloitte.preparationplus.com/" },
    ],
    source: ["https://www.deloitte.com/uk/en/careers/early-careers/early-careers-assessment.html"],
  },
  {
    match: /^ey\b|ernst\s*&?\s*young/i,
    name: "EY",
    tests: ["Cappfinity"],
    what: "Online assessments: a realistic job preview, then a behavioural skills test. Practise first in the prep hub in EY's portal.",
    prep: [
      { label: "EY: student application process", url: "https://www.ey.com/en_uk/careers/students/application-process" },
    ],
    source: ["https://www.ey.com/en_uk/careers/students/application-process"],
  },
  {
    match: /^kpmg/i,
    name: "KPMG",
    tests: ["Cappfinity", "SHL"],
    what: "Two online assessments (about 60 minutes in total) sent after you apply, then a recorded video interview of six questions.",
    prep: [
      { label: "KPMG: applying to KPMG", url: "https://www.kpmgcareers.co.uk/undergraduate/applying-to-kpmg" },
      { label: "KPMG: application tips and practice test", url: "https://www.kpmgcareers.co.uk/undergraduate/applying-to-kpmg/application-advice/" },
    ],
    source: ["https://www.kpmgcareers.co.uk/undergraduate/applying-to-kpmg"],
  },
  {
    match: /mckinsey/i,
    name: "McKinsey",
    tests: [],
    what: "Solve, McKinsey's own problem-solving game (about 70 minutes, on a PC or Mac), usually sent after you apply.",
    prep: [],
    source: ["https://www.myconsultingcoach.com/problem-solving-test"],
  },
  {
    match: /^bcg\b|boston consulting/i,
    name: "BCG",
    tests: [],
    what: "Usually Casey, BCG's own chatbot case (about 25 to 35 minutes, ending with a short recorded recommendation). Some offices use other tests.",
    prep: [],
    source: ["https://managementconsulted.com/bcg-online-case/"],
  },
  {
    match: /^bain\b/i,
    name: "Bain",
    tests: ["Sova"],
    what: "A digital assessment of about 30 to 40 minutes on Sova or TestGorilla; your invite says which. London candidates usually get Sova.",
    prep: [
      { label: "Bain: digital assessment guide", url: "https://www.bain.com/careers/hiring-process/digital-assessment/" },
    ],
    source: ["https://www.bain.com/careers/hiring-process/digital-assessment/"],
  },
  {
    match: /forvis mazars|^mazars/i,
    name: "Forvis Mazars",
    tests: [],
    what: "A five-minute strengths assessment that needs no preparation, then a live video interview with the recruitment team at a time you book.",
    prep: [
      { label: "Forvis Mazars: selection process", url: "https://careers-uk.forvismazars.com/jobs/selection-process/" },
    ],
    source: ["https://careers-uk.forvismazars.com/jobs/selection-process/"],
  },
  {
    match: /^bdo\b/i,
    name: "BDO",
    tests: ["Arctic Shores"],
    what: "A puzzle-style assessment that needs no revision, then a recorded video interview with scenario questions and a practice question first.",
    prep: [
      { label: "BDO: early careers recruitment process", url: "https://careers.bdo.co.uk/recruitment-process-early-career" },
      { label: "BDO: interview hints and tips", url: "https://careers.bdo.co.uk/interview-hints-and-tips" },
    ],
    source: ["https://careers.bdo.co.uk/recruitment-process-early-career"],
  },
  {
    match: /pkf/i,
    name: "PKF",
    tests: [],
    what: "A numerical and verbal reasoning online test after you apply, then a phone interview.",
    prep: [],
    source: ["https://www.pkf-l.com/careers/early-careers/graduates/"],
  },
  {
    match: /^zs\b/i,
    name: "ZS",
    tests: [],
    what: "Some roles have an online reasoning assessment, then case and behavioural interviews. Practise with ZS's own sample cases.",
    prep: [
      { label: "ZS: interview process", url: "https://www.zs.com/careers/interview-process" },
      { label: "ZS: case interview practice", url: "https://www.zs.com/careers/interview-process/case-interview-practice" },
    ],
    source: ["https://www.zs.com/careers/interview-process"],
  },
  {
    match: /frontier economics/i,
    name: "Frontier Economics",
    tests: [],
    what: "No online test or video interview: after shortlisting, one case-study interview, with background material sent beforehand.",
    prep: [
      { label: "Frontier Economics: interns", url: "https://www.frontier-economics.com/uk/en/careers/interns" },
    ],
    source: ["https://www.frontier-economics.com/uk/en/careers/interns"],
  },
  {
    match: /blackrock/i,
    name: "BlackRock",
    tests: ["HireVue"],
    what: "A recorded pre-interview assessment (HireVue) sent after you apply. Applications aren't considered until it's done.",
    prep: [
      { label: "BlackRock: early careers process and tips", url: "https://careers.blackrock.com/en/early-careers" },
    ],
    source: ["https://careers.blackrock.com/en/early-careers"],
  },
  {
    match: /fidelity international/i,
    name: "Fidelity International",
    tests: [],
    what: "Thinking tests and/or a personality questionnaire (20 to 30 minutes, within 5 days), then a first-round video interview.",
    prep: [
      { label: "Fidelity International: our hiring process", url: "https://careers.fidelityinternational.com/working-here-overview/our-hiring-process/" },
    ],
    source: ["https://careers.fidelityinternational.com/working-here-overview/our-hiring-process/"],
  },
  {
    match: /schroders/i,
    name: "Schroders",
    tests: [],
    what: "Three online stages: a thinking test, a motivation questionnaire, then workplace scenarios with a short recorded video answer.",
    prep: [
      { label: "Schroders: graduate FAQs", url: "https://www.schroders.com/en-gb/uk/individual/about-us/careers/graduates/faqs/" },
    ],
    source: ["https://www.schroders.com/en-gb/uk/individual/about-us/careers/graduates/faqs/"],
  },
  {
    match: /^m\s*&\s*g\b/i,
    name: "M&G",
    tests: ["Cappfinity"],
    what: "An untimed Cappfinity online assessment (allow 45 minutes, 5 days to finish), then a Cappfinity video interview.",
    prep: [
      { label: "M&G: early careers FAQs", url: "https://group.mandg.com/careers/routes-into-mandg/faqs" },
      { label: "M&G: Candidate Preparation Zone", url: "https://mandg.preparationplus.com/" },
    ],
    source: ["https://group.mandg.com/careers/routes-into-mandg/faqs"],
  },
  {
    match: /pimco/i,
    name: "PIMCO",
    tests: [],
    what: "After the CV screen, a one-way video interview and assessment, then live video interviews.",
    prep: [],
    source: ["https://jobs.workable.com/jobs/4f737215-8334-4b5e-824a-1c16d5a683de.md"],
  },
  {
    match: /jane street/i,
    name: "Jane Street",
    tests: [],
    what: "Phone or video interviews rather than an online test. Use Jane Street's free guides to practise probability and mental maths.",
    prep: [
      { label: "Jane Street: interviewing", url: "https://www.janestreet.com/join-jane-street/interviewing/" },
      { label: "Jane Street: probability and markets guide (PDF)", url: "https://www.janestreet.com/static/pdfs/trading-interview.pdf" },
    ],
    source: ["https://www.janestreet.com/join-jane-street/interviewing/"],
  },
  {
    match: /optiver/i,
    name: "Optiver",
    tests: [],
    what: "Optiver's own online assessments, starting with a timed mental maths test (no calculator). You can only sit them once every 8 months.",
    prep: [
      { label: "Optiver: EU campus recruiting FAQ", url: "https://optiver.com/working-at-optiver/career-hub/optiver-eu-campus-recruiting-qa/" },
    ],
    source: ["https://optiver.com/working-at-optiver/career-hub/optiver-eu-campus-recruiting-qa/"],
  },
  {
    match: /^imc\b/i,
    name: "IMC",
    tests: [],
    what: "An assessment after the CV review that varies by role. Ask your recruiter for the format, then prepare.",
    prep: [
      { label: "IMC: recruitment process (Europe)", url: "https://www.imc.com/eu/careers/recruitment-process" },
    ],
    source: ["https://www.imc.com/eu/careers/recruitment-process"],
  },
  {
    match: /g-?research/i,
    name: "G-Research",
    tests: [],
    what: "Quant research interns take an online quantitative aptitude test; engineering interns take an online skills test. Then interviews.",
    prep: [],
    source: ["https://www.gresearch.com/graduates/"],
  },
  {
    match: /hudson river|^hrt\b/i,
    name: "Hudson River Trading",
    tests: ["HackerRank", "Codility"],
    what: "A timed coding test, usually on HackerRank or Codility, before phone screens and interviews.",
    prep: [
      { label: "HRT: how to prepare for your interview", url: "https://www.hudsonrivertrading.com/hrtbeat/interview-at-hrt/" },
    ],
    source: ["https://www.hudsonrivertrading.com/student-opportunities/"],
  },
  {
    match: /^drw\b/i,
    name: "DRW",
    tests: ["Codility"],
    what: "A timed challenge at home: a Codility coding test for software roles, or a probability and logic test for quant and trading.",
    prep: [
      { label: "DRW: preparing for the technical challenge", url: "https://www.drw.com/updates/insights/gearing-up-for-the-technical-challenge" },
      { label: "DRW: intern hiring process", url: "https://www.drw.com/work-at-drw/interns" },
    ],
    source: ["https://www.drw.com/work-at-drw/interns"],
  },
  {
    match: /da vinci/i,
    name: "Da Vinci",
    tests: [],
    what: "A one-minute video introduction, then Da Vinci's own trading challenge, then technical and final interviews.",
    prep: [],
    source: ["https://job-boards.eu.greenhouse.io/davinciderivatives/jobs/4196845101"],
  },
  {
    match: /capula/i,
    name: "Capula",
    tests: [],
    what: "No online test mentioned: a video interview with the talent team, then technical and trading-team rounds.",
    prep: [],
    source: ["https://capulaglobal.com/working-at-capula"],
  },
  {
    match: /^bp\b/i,
    name: "bp",
    tests: [],
    what: "Short online exercises (numerical, logical or situational), then an on-demand recorded video interview.",
    prep: [
      { label: "bp: application process", url: "https://careers.bp.com/application-process" },
    ],
    source: ["https://careers.bp.com/application-process"],
  },
  {
    match: /^sky\b/i,
    name: "Sky",
    tests: ["Cappfinity"],
    what: "Cappfinity online assessments (an immersive assessment and job simulation), a video interview, and sometimes numerical or coding tests.",
    prep: [
      { label: "Sky: Prep Hub", url: "https://sky.preparationplus.com/" },
      { label: "Sky: application journey", url: "https://careers.sky.com/application-journey" },
    ],
    source: ["https://careers.sky.com/earlycareers/graduates"],
  },
  {
    match: /^p\s*&\s*g\b|procter/i,
    name: "P&G",
    tests: [],
    what: "P&G's own online tests: the PEAK Performance Assessment (about 20 minutes) and an Interactive Assessment (about 30 minutes), by role.",
    prep: [
      { label: "P&G: assessment overview", url: "https://www.pgcareers.com/assessment-overviews" },
    ],
    source: ["https://www.pgcareers.com/assessment-overviews"],
  },
  {
    match: /british airways/i,
    name: "British Airways",
    tests: [],
    what: "Complete the Discover and Prep hub, apply, take an online assessment, then a video interview on motivation and fit.",
    prep: [
      { label: "British Airways: graduates and interns", url: "https://careers.ba.com/graduates-bps-and-interns" },
    ],
    source: ["https://careers.ba.com/graduates-bps-and-interns"],
  },
];

/** The entry for a firm, or null. */
export function firmTests(company) {
  if (!company) return null;
  return FIRMS.find((f) => f.match.test(company)) ?? null;
}

/**
 * Adds what the firm usually asks for to a listing's application (making
 * one if the listing had none): the providers it uses, for practice links,
 * and a one-line description with its own preparation pages.
 */
export function withFirmTests(application, company) {
  const firm = firmTests(company);
  if (!firm) return application;
  const app = application ?? {
    basis: "firm",
    materials: [],
    stages: [],
    noProcess: false,
    rolling: null,
    conversion: null,
    acceptance: null,
    note: null,
    tests: [],
  };
  // Only providers with practice links (src/practice.js) feed the practice list.
  const providers = firm.tests.filter((t) => PROVIDERS.some((p) => p.name === t));
  return {
    ...app,
    tests: [...new Set([...(app.tests ?? []), ...providers])],
    firm: { what: firm.what, prep: firm.prep },
  };
}
