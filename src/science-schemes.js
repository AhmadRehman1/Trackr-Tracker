// Summer research placements at UK universities and institutes. They're
// advertised on the institute's own page and hardly ever on a job site, so
// each is checked by hand on that page. Same fields as PROGRAMMES in
// src/sources/firm-boards.js, which lists them. To check one again: read its
// page, then change the dates, `verified` and `until`.
const CHECKED = { on: "2026-12-26", by: "firm" };
const scheme = (s) => ({ kind: "Summer internship", wide: true, sectors: ["engineering"], verified: CHECKED, until: s.deadline, ...s });
const notFirst = (quote) => ({ first: false, quote, from: "hand" });

export const SCIENCE_SCHEMES = [
  scheme({
    id: "john-innes-summer-school-2027",
    company: "John Innes Centre",
    title: "International Undergraduate Summer School 2027 - Plant and Microbial Science Research",
    url: "https://jic.ac.uk/training-careers/summer-schools/international-undergraduate/",
    // "will take place from 28th June – 20th August 2027. Application deadline: 15th January 2027."
    details: "Norwich · 8 weeks from 28 June, with The Sainsbury Laboratory and the Earlham Institute",
    years: notFirst("Undergraduates in the middle year(s) of their degree (i.e. not their first or final year.)"),
    deadline: "2027-01-15",
  }),
  scheme({
    id: "medical-research-scotland-vacation-2027",
    company: "Medical Research Scotland",
    title: "Undergraduate Vacation Scholarships 2027 - Medical Research",
    url: "https://www.medicalresearchscotland.org.uk/",
    // "Closing date for applications is 12 noon, Thursday 28 January 2027."
    details: "Scottish universities · 6 to 8 weeks, paid · Your supervisor applies, so ask one early",
    deadline: "2027-01-28",
  }),
  scheme({
    id: "manchester-mrc-research-placements-2027",
    company: "University of Manchester",
    title: "MRC Undergraduate Research Placements 2027 - Biology, Medicine and Health",
    url: "https://www.bmh.manchester.ac.uk/study/research/projects-programmes-degrees/undergraduateplacements/",
    // "Applications will open on Monday, 4 January 2027 and close at 5pm on Friday, 29 January 2027."
    details: "Manchester · 6 weeks in July and August, paid · Any UK university",
    years: notFirst("be in the middle years of your first degree"),
    opening: { opens: "2027-01-04", lastYear: null },
    deadline: "2027-01-29",
  }),
  scheme({
    id: "oxford-statistics-summer-research-2027",
    company: "University of Oxford",
    title: "Statistics Summer Research Internships 2027 - including Bioinformatics and Genetics",
    url: "https://www.stats.ox.ac.uk/statistics-summer-research-internships",
    // "Applications close: Friday 29 January 2027 at 12 noon ... Monday 5 July 2027 to Friday 27 August 2027"
    details: "Oxford · 8 weeks from 5 July · £4,404 bursary and a college room",
    deadline: "2027-01-29",
  }),
  scheme({
    id: "cambridge-amgen-scholars-2027",
    company: "University of Cambridge",
    title: "Amgen Scholars Programme 2027 - Biomedical Research",
    url: "https://amgenscholars.bio.cam.ac.uk/faqs",
    // "Applications for the Cambridge Programme will close 23:59 GMT 1 February 2027."
    details: "Cambridge · 8 weeks in the summer · Agree a Cambridge supervisor before you apply",
    years: notFirst("enrolled in the second year of a three-year bachelor’s degree (or, second or third year of a four-year integrated program)"),
    deadline: "2027-02-01",
  }),
  scheme({
    id: "crick-summer-students-2027",
    company: "The Francis Crick Institute",
    title: "Summer Student Training Programme 2027 - Biomedical Research",
    url: "https://www.crick.ac.uk/careers-and-study/students/summer-students",
    // "Applications for the 2027 Summer Student Programme will open in early January"; "12:00 (midday, GMT) Tuesday 02 February 2027".
    // Widening participation: Black students, those on enhanced maintenance support, or at a university on its priority list.
    details: "London · 9 weeks · For Black students, students on enhanced maintenance support, or at a university on the Crick’s list",
    opening: { opens: "2027-01-04", lastYear: null },
    deadline: "2027-02-02",
  }),
  scheme({
    id: "leeds-biosciences-vacation-research-2027",
    company: "University of Leeds",
    title: "Biological Sciences Vacation Research Scholarships 2027",
    url: "https://biologicalsciences.leeds.ac.uk/research-innovation/doc/studentship-opportunities",
    // "Closing date: 9am on Tuesday 9th February 2027"
    details: "Leeds · Up to 8 weeks, £270 a week · Any UK university",
    years: notFirst("students currently in their first or final year are NOT eligible to apply"),
    deadline: "2027-02-09",
  }),
  scheme({
    id: "sainsbury-laboratory-cambridge-summer-2027",
    company: "Sainsbury Laboratory Cambridge University",
    title: "Undergraduate Summer Research Projects 2027 - Plant Science",
    url: "https://www.slcu.cam.ac.uk/careers/undergraduates/summer-research-projects",
    // "Applications open: 15 January 2027 / Applications close: 31 March 2027"
    details: "Cambridge · Summer 2027",
    opening: { opens: "2027-01-15", lastYear: null },
    deadline: "2027-03-31",
  }),
  scheme({
    id: "cruk-cambridge-summer-research-2027",
    company: "Cancer Research UK Cambridge Institute",
    title: "Summer Research Programme 2027 - Cancer Research",
    url: "https://www.cruk.cam.ac.uk/students/undergraduate-summer-research-programme/",
    // "Applications for the 2027 Summer Research Programme are expected to open in March 2027." No closing date yet.
    details: "Cambridge · 9 weeks from 5 July, real Living Wage and a free college room",
    opening: { opens: "2027-03-01", lastYear: null },
    deadline: null,
    until: "2027-04-30",
  }),
];
