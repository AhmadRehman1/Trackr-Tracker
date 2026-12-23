import { test, after } from "node:test";
import assert from "node:assert/strict";

// http.js picks its proxy when it's first imported.
delete process.env.HTTPS_PROXY;
delete process.env.https_proxy;
const { MockAgent, setGlobalDispatcher, getGlobalDispatcher } = await import("undici");
const { YEARS_RULES, firstYearsOf, firstYearsSince, fromRelevantFor, listingText, pageWords, readYears, readYearsFromPages, shareYears } = await import("../src/years.js");

const original = getGlobalDispatcher();
after(() => setGlobalDispatcher(original));

// Current first years started in September 2026, so they graduate in 2029 (or 2030).
const NOW = new Date("2026-11-29T12:00:00Z");
const says = (text) => readYears(text, NOW)?.first ?? null;

test("readYears: first years let in, in so many words", () => {
  for (const text of [
    "Open to first and second year students.",
    "This internship is open to students in any year of study.",
    "We welcome applications from first-year undergraduates.",
    "No experience needed; open to students of all years",
    "No prior experience required, and first year students are welcome.",
    // "Insight into" isn't another programme.
    "This internship is open to first-year students and offers insight into trading.",
    "Students in their first year at a UK university can apply.",
    "We are looking for students in their first or second year of an undergraduate degree",
    "<p>This is a summer internship for students currently in their <strong>1st year</strong> of university.</p>",
    "Rising sophomores and juniors",
    "Explicitly open for first-year students",
    // Graduating in 2029 or later: a first year.
    "Open to students graduating in 2028 or 2029.",
    "Class of 2029 and 2030 students may apply.",
  ]) {
    assert.equal(says(text), true, text);
  }
});

test("readYears: first years ruled out, or sent to another programme", () => {
  for (const text of [
    "You must be in your penultimate year of study.",
    "This programme is for penultimate year students. First years should apply to our Spring Week instead.",
    "Unfortunately we cannot accept applications from first year students.",
    "First year students are not eligible for this programme.",
    "Candidates graduating in 2028.",
    "2028 graduates only",
    "You'll be a penultimate year student or in the first year of a two-year masters.",
    // A year after graduating is later than graduating.
    "Interns may join our 2029 Graduate Programme. Upon graduation in 2028, offers are made.",
    "MSc students only.",
    "Requires MSc or PhD",
    "You should be entering your final year of university in September 2027.",
    "Apply via email; open to final-year students",
  ]) {
    assert.equal(says(text), false, text);
  }
});

test("readYears: nothing either way, and the sentence that said it", () => {
  for (const text of [
    "During your first year at Goldman Sachs you will rotate across desks.",
    "In the second year of the programme you will lead projects.",
    "You will gain first-hand experience of the markets.",
    "The internship runs for 10 weeks in summer 2027.",
    "",
    null,
  ]) {
    assert.equal(says(text), null, String(text));
  }
  // A sentence letting them in wins over one that doesn't.
  assert.deepEqual(readYears("Most interns are in their penultimate year. We also welcome first year students on four-year courses.", NOW), {
    first: true,
    quote: "We also welcome first year students on four-year courses.",
    from: "listing",
  });
  assert.equal(readYears("x. ".repeat(10) + "Open to penultimate year students. " + "word ".repeat(60), NOW, "trackr").from, "trackr");
  assert.ok(readYears(`Open to first year students ${"and more words ".repeat(30)}`, NOW).quote.length <= 180);
  // TTP's advert: "beginning of second year" is after two years done, not first years. Its quote has no "&#xa0;" left in it.
  assert.deepEqual(readYears("<p>You must have completed at least 2 years of your degree when your internship begins, so students at the beginning of second year are welcome to apply.&#xa0;</p>", NOW), {
    first: false,
    quote: "You must have completed at least 2 years of your degree when your internship begins, so students at the beginning of second year are welcome to apply.",
    from: "listing",
  });
});

test("Higherin's year groups are the employer's own", () => {
  assert.deepEqual(fromRelevantFor("1st-year and 2nd-year"), { first: true, says: "For 1st and 2nd years", from: "higherin" });
  assert.equal(fromRelevantFor("2nd-year and final-year").first, false);
  assert.equal(fromRelevantFor(null), null);
});

test("firstYearsOf: internships say why; everything else on the list is for first years, unless its own words say not", () => {
  const internship = { kind: "Summer internship", title: "2027 Summer Internship" };
  assert.deepEqual(firstYearsOf({ kind: "Spring week", title: "Spring Week" }, NOW), { firstYears: "yes", firstYearsWhy: null });
  // GP Bullhound's Future Stars, by The Trackr's note; one whose advert says yes, or nothing, needs no reason.
  assert.deepEqual(firstYearsOf({ kind: "Spring week", title: "Future Stars Spring Week", years: { first: false, quote: "Graduating in 2027 or 2028 only", from: "trackr" } }, NOW), {
    firstYears: "no",
    firstYearsWhy: "The Trackr’s note says: “Graduating in 2027 or 2028 only”",
  });
  assert.deepEqual(firstYearsOf({ kind: "Insight day", title: "Insight Day", years: { first: true, quote: "First years.", from: "listing" } }, NOW), { firstYears: "yes", firstYearsWhy: null });
  assert.equal(firstYearsOf(internship, NOW).firstYears, "unclear");
  assert.match(firstYearsOf(internship, NOW).firstYearsWhy, /doesn’t say which years/);
  assert.deepEqual(firstYearsOf({ ...internship, years: { first: true, quote: "Open to all years.", from: "listing" } }, NOW), {
    firstYears: "yes",
    firstYearsWhy: "The listing says: “Open to all years.”",
  });
  assert.deepEqual(firstYearsOf({ ...internship, years: { first: false, quote: "Final-year students only", from: "trackr" } }, NOW), {
    firstYears: "no",
    firstYearsWhy: "The Trackr’s note says: “Final-year students only”",
  });
  assert.deepEqual(firstYearsOf({ ...internship, years: fromRelevantFor("1st-year and 2nd-year") }, NOW), {
    firstYears: "yes",
    firstYearsWhy: "Higherin, where the firm lists it: “For 1st and 2nd years”.",
  });
  // The title wins.
  const penultimate = { kind: "Summer internship", title: "Insight Penultimate Year Talent", years: { first: true, quote: "x", from: "listing" } };
  assert.deepEqual(firstYearsOf(penultimate, NOW), { firstYears: "no", firstYearsWhy: "Its title says “Insight Penultimate Year Talent”." });
  // A placement year comes after second year: never for first years, whatever the listing says.
  assert.equal(firstYearsOf({ kind: "Placement", title: "Industrial Placement 2027" }, NOW).firstYears, "no");
  assert.equal(firstYearsOf({ kind: "Placement", title: "Industrial Placement 2027", years: fromRelevantFor("1st-year") }, NOW).firstYears, "no");
  assert.equal(firstYearsOf({ kind: "Placement", title: "2027 - Risk - Industrial Placement", years: { first: true, quote: "Open to all years of study.", from: "page" } }, NOW).firstYears, "no");
});

test("shareYears: a listing shown under another site's copy passes on what it said", () => {
  const trackr = { key: "trackr:1", kind: "Summer internship" };
  const board = { key: "firm-boards:1", kind: "Summer internship", duplicate: true, duplicateOf: trackr, years: { first: true, quote: "Any year.", from: "listing" } };
  const said = { key: "trackr:2", kind: "Summer internship", years: { first: false, quote: "Penultimate only.", from: "trackr" } };
  const other = { key: "higherin:2", duplicate: true, duplicateOf: said, years: { first: true, quote: "x", from: "listing" } };
  shareYears([trackr, board, said, other]);
  assert.equal(trackr.years.first, true);
  assert.equal(said.years.first, false, "the copy shown keeps what it said itself");
});

test("firstYearsSince: the day each internship was first found to take first years", () => {
  const e = (key, firstYears, extra = {}) => ({ key, kind: "Summer internship", firstYears, firstYearsWhy: "Why.", ...extra });
  const entries = [e("a", "yes"), e("b", "yes"), e("c", "no"), e("d", "yes", { duplicate: true }), { key: "s", kind: "Spring week", firstYears: "yes", firstYearsWhy: null }];
  assert.deepEqual(firstYearsSince(entries, { a: "2026-11-01", gone: "2026-11-02" }, "2026-11-29"), { a: "2026-11-01", b: "2026-11-29" });
  assert.deepEqual(firstYearsSince(entries, undefined, "2026-11-29"), { a: "2026-11-29", b: "2026-11-29" });
});

test("readYearsFromPages: each internship's page is read once, and remembered", async () => {
  const pages = {
    "https://firm.example/jobs/1234-summer-internship": "<p>Open to first and second year students.</p>",
    "https://firm.example/jobs/2345-off-cycle": "<p>A ten-week programme.</p>",
    "https://firm.example/jobs/3456-placement": "<p>Penultimate year students only.</p>",
  };
  const read = [];
  const pageOf = async (url) => {
    read.push(url);
    if (!(url in pages)) throw new Error("down");
    return pages[url];
  };
  const entries = () => [
    { key: "trackr:a", kind: "Summer internship", url: "https://firm.example/jobs/1234-summer-internship" },
    { key: "trackr:b", kind: "Off-cycle internship", url: "https://firm.example/jobs/2345-off-cycle" },
    { key: "trackr:c", kind: "Placement", url: "https://firm.example/jobs/3456-placement" },
    // Not read: a spring week, a site's copy, one a site described, one already known, a careers home page, search results.
    { key: "trackr:d", kind: "Spring week", url: "https://firm.example/jobs/4567-spring" },
    { key: "higherin:e", kind: "Summer internship", duplicate: true, url: "https://firm.example/jobs/5678-copy" },
    { key: "targetjobs:f", kind: "Summer internship", described: true, url: "https://firm.example/jobs/6789-described" },
    { key: "trackr:g", kind: "Summer internship", url: "https://firm.example/jobs/7890-known", years: { first: false, quote: "x", from: "trackr" } },
    { key: "trackr:h", kind: "Summer internship", url: "https://firm.example/careers" },
    { key: "trackr:i", kind: "Summer internship", url: "https://firm.example/jobs?keyword=intern" },
    { key: "trackr:j", kind: "Summer internship", url: "https://firm.example/jobs/9012-down" },
  ];
  const first = entries();
  const memory = await readYearsFromPages(first, {}, { pageOf, now: NOW });
  assert.deepEqual(read.sort(), [
    "https://firm.example/jobs/1234-summer-internship",
    "https://firm.example/jobs/2345-off-cycle",
    "https://firm.example/jobs/3456-placement",
    "https://firm.example/jobs/9012-down",
  ]);
  assert.deepEqual(first[0].years, { first: true, quote: "Open to first and second year students.", from: "page" });
  assert.equal(first[1].years, undefined);
  assert.equal(first[2].years.first, false);
  assert.deepEqual(memory, {
    "trackr:a": { at: "2026-11-29", first: true, quote: "Open to first and second year students.", v: YEARS_RULES },
    "trackr:b": { at: "2026-11-29", first: null, v: YEARS_RULES },
    "trackr:c": { at: "2026-11-29", first: false, quote: "Penultimate year students only.", v: YEARS_RULES },
  });

  // The next day: what was found is used without reading again; only the page that was down is tried.
  read.length = 0;
  const second = entries();
  const next = await readYearsFromPages(second, memory, { pageOf, now: new Date("2026-11-30T12:00:00Z") });
  assert.deepEqual(read, ["https://firm.example/jobs/9012-down"]);
  assert.equal(second[0].years.first, true);
  assert.deepEqual(next, memory);

  // A page that said nothing is read again after 30 days; listings gone from the list are forgotten.
  read.length = 0;
  const later = await readYearsFromPages(entries().slice(0, 2), memory, { pageOf, now: new Date("2027-01-05T12:00:00Z") });
  assert.deepEqual(read, ["https://firm.example/jobs/2345-off-cycle"]);
  assert.deepEqual(Object.keys(later).sort(), ["trackr:a", "trackr:b"]);

  // At most `limit` pages a run.
  read.length = 0;
  await readYearsFromPages(entries(), {}, { pageOf, now: NOW, limit: 2 });
  assert.equal(read.length, 2);
});

test("listingText reads a job board's own API, else the page's JobPosting or its text", async () => {
  const agent = new MockAgent();
  agent.disableNetConnect();
  setGlobalDispatcher(agent);
  agent
    .get("https://acme.wd3.myworkdayjobs.com")
    .intercept({ path: "/wday/cxs/acme/Early_Careers/job/London/Summer-Internship_R123", method: "GET" })
    .reply(200, { jobPostingInfo: { jobDescription: "<p>Open to all years.</p>" } }, { headers: { "content-type": "application/json" } });
  agent
    .get("https://boards-api.greenhouse.io")
    .intercept({ path: "/v1/boards/acme/jobs/987", method: "GET" })
    .reply(200, { content: "First year students welcome." }, { headers: { "content-type": "application/json" } });
  agent
    .get("https://acme.tal.net")
    .intercept({ path: "/opp/55-summer-internship", method: "GET" })
    .reply(200, '<html><script type="application/ld+json">{"@type":"JobPosting","description":"Penultimate year students."}</script><body>Other words</body></html>');
  assert.equal(await listingText("https://acme.wd3.myworkdayjobs.com/en-GB/Early_Careers/job/London/Summer-Internship_R123"), "<p>Open to all years.</p>");
  assert.equal(await listingText("https://job-boards.greenhouse.io/acme/jobs/987"), "First year students welcome.");
  assert.equal(await listingText("https://acme.tal.net/opp/55-summer-internship"), "Penultimate year students.");
  // No JobPosting: the page's words, without its scripts and menus.
  const words = pageWords("<html><nav>Menu for first years</nav><script>var x='first year'</script><main><p>Open to second years.</p></main></html>");
  assert.doesNotMatch(words, /Menu|var x/);
  assert.equal(readYears(words, NOW).first, false);
});

test("readYearsFromPages: an answer read with older rules is judged again from its quote, and its page read again", async () => {
  const read = [];
  const pageOf = async (url) => {
    read.push(url);
    return "<p>Freshmen, sophomores, and seniors will not be considered.</p>";
  };
  const memory = {
    // Saved as a yes before the rules learnt that this "not" covers the list.
    "trackr:old": { at: "2026-11-01", first: true, quote: "freshmen, sophomores, and seniors will not be considered." },
    "trackr:new": { at: "2026-11-29", first: true, quote: "Open to first-year students.", v: YEARS_RULES },
  };
  const entries = [
    { key: "trackr:old", kind: "Summer internship", url: "https://firm.example/jobs/1234-intern" },
    { key: "trackr:new", kind: "Summer internship", url: "https://firm.example/jobs/5678-intern" },
  ];
  const kept = await readYearsFromPages(entries, memory, { pageOf, now: NOW });
  assert.deepEqual(read, ["https://firm.example/jobs/1234-intern"]);
  assert.equal(entries[0].years.first, false);
  assert.equal(kept["trackr:old"].v, YEARS_RULES);
  assert.equal(entries[1].years.first, true);
});

test("readYears: a master's first year, 'not' after a list, events, and four-year degrees aren't first years", () => {
  const now = new Date("2026-12-11T12:00:00Z");
  const says = (text) => readYears(text, now)?.first ?? null;
  assert.equal(says("A penultimate year undergraduate/junior or 1st year master's or PhD student"), false);
  assert.equal(says("Freshmen, sophomores, and seniors will not be considered."), false);
  assert.equal(says("Pre-internship events range from one day to a few weeks and are meant for college freshman, sophomores and juniors."), null);
  assert.equal(says("Candidates must be studying an undergraduate degree, which includes a placement with an expected graduation year of 2029."), false);
  assert.equal(says("Applicants on a sandwich degree. Expected graduation in 2029."), false);
  assert.equal(says("Expected graduation in 2029."), true);
  assert.equal(says("First years are welcome to apply, though places are not guaranteed."), true);
  assert.equal(says("Be an undergraduate: first-year applications are welcome"), true);
});

// Each of these reads one more way of saying who can apply (22 Dec 2026), with
// wording close to it that has to stay as it was.
const DEC = new Date("2026-12-22T12:00:00Z");
const reads = (text) => readYears(text, DEC)?.first ?? null;

test("readYears: open to every subject isn't open to every year", () => {
  // PwC's summer internships, which are for penultimate years.
  const pwc = "Most opportunities are open to all undergraduates, no matter the degree discipline or subject you are studying.";
  assert.equal(reads(pwc), null);
  assert.equal(readYears(`${pwc} To apply for one our Summer Internships, you’ll need to be in the penultimate year of a degree.`, DEC).first, false);
  assert.equal(reads("Open to all students regardless of background."), null);
  assert.equal(reads("Open to all students of any degree discipline."), null);
  for (const text of [
    "Open to all undergraduates.",
    "Open to students from any year of any course.",
    "Open to all students from any year of any course.",
    "Open to all students, regardless of their year or degree subject.",
    "Open to all undergraduates, no matter your year or subject.",
    "Open to all students of any degree discipline and any year of study.",
    "Open to all undergraduates, and we welcome any degree subject.",
  ]) {
    assert.equal(reads(text), true, text);
  }
});

test("readYears: a master's or doctorate finishing in 2029 isn't today's first years", () => {
  // Talos's Quantitative Analyst Intern.
  assert.equal(reads("Graduating class of 2028 and 2029 pursuing a Masters or Doctorate degree in Computer Science or related field"), false);
  assert.equal(reads("Studying for an MSc and graduating in 2029."), false);
  assert.equal(reads("Pursuing a Bachelor’s or Master’s degree and graduating in 2029."), true);
  assert.equal(reads("Undergraduates or those pursuing a Master's degree, graduating in 2029 or 2030."), true);
  assert.equal(reads("Currently enrolled on an integrated master's degree, graduating in 2030."), true);
  assert.equal(reads("Pursuing a Master's degree in finance."), null, "no date: nothing new is read into it");
});

test("readYears: a degree expected, completed or obtained by a date is a graduation date", () => {
  // Point72, Citi's HR analysts in Belfast.
  assert.equal(reads("Bachelor’s degree in Economics or related discipline expected between Autumn 2027 and Spring 2028;"), false);
  assert.equal(reads("You will obtain a Bachelor's degree in Summer 2028"), false);
  // Bank of America: the end of the range is what a first year needs.
  assert.equal(reads("Pursuing a Bachelor’s or Master’s degree with a completion time frame between September 2028 and July 2029."), true);
  assert.equal(reads("You will obtain a degree in Economics in Summer 2029"), true);
  for (const text of [
    "A good degree is expected and the internship runs in June 2027.",
    "A degree is expected. You start in June 2027.",
    "Completion date for applications: January 2027.",
    "You will complete a project in Summer 2027.",
    // Nationwide's: today's first years on a four-year course go on placement in September 2028, so it isn't a no.
    "Be starting your final university year in September 2027 or have an undergraduate placement year starting in September 2028.",
  ]) {
    assert.equal(reads(text), null, text);
  }
});

test("readYears: a programme for pupils still at school says so, and one that only mentions school doesn't", () => {
  for (const text of [
    // Rothschild's two, PKF Smith Cooper's and MUFG's.
    "Eligibility: This programme is aimed at female students in year 13",
    "Rothschild & Co's Pioneer Work Experience Programme is aimed at year 13 students who are considering a career in financial advisory.",
    "Are you a motivated school or college student eager to gain a week of hands-on experience in the world of accounting and advisory services?",
    "The programme is tailored for individuals in Year 12 and 13, with a keen interest in financial services.",
    "This work experience is for sixth form students.",
  ]) {
    assert.deepEqual([readYears(text, DEC)?.first, readYears(text, DEC)?.pupils], [false, true], text);
  }
  for (const text of [
    // CFC's internship and BDO's insight programme take both.
    "This is a paid internship scheme, and is suitable for students in year 13 through to those in their final year of university.",
    "We’re looking for Year 13 students and university students from their second through to final year.",
    "To apply, you’ll need to be a Year 12 or Year 13 student, or a university student who attended a UK state school.",
    "Open to school or university students.",
    "Three A-levels at grade B or above, or 112 UCAS points.",
    "You must have completed Year 13.",
    "Our interns help with schools outreach, running workshops designed for Year 12 students.",
    "We also run work experience open to Year 12 and 13 students.",
    "Holding a degree from a business school or university.",
    "Are you a business school or college student?",
    "Are you a high school or college student?",
    "This is not open to Year 13 students.",
    "Outstanding achievement throughout school and university.",
    // Said about another programme, in an advert for university students.
    "Spring week for first-year undergraduates. Our work experience week is for sixth form students.",
    "Insight day for undergraduates. Our work experience week is for sixth form students.",
  ]) {
    assert.ok(!readYears(text, DEC)?.pupils, text);
  }
});

test("firstYearsOf: a hand check shows the advert's words only when it has them, and the day only when it's given", () => {
  const intern = (years) => firstYearsOf({ kind: "Summer internship", title: "2027 Summer Internship", years: { from: "hand", ...years } }, DEC).firstYearsWhy;
  assert.equal(intern({ first: true, quote: "all years are welcome to apply" }), "The firm’s advert says (checked by hand): “all years are welcome to apply”");
  assert.equal(intern({ first: true, quote: "all years are welcome to apply", on: "2026-12-05" }), "The firm’s advert says (checked by hand, 5 Dec 2026): “all years are welcome to apply”");
  // The 5 December check's own note, not the firm's words (24 listings).
  assert.equal(intern({ first: true, quote: "open to first-year students" }), "Checked by hand on the firm’s advert: first years can apply.");
  assert.equal(intern({ first: true, on: "2026-12-05" }), "Checked by hand on the firm’s advert, 5 Dec 2026: first years can apply.");
  assert.equal(intern({ first: false }), "Checked by hand on the firm’s advert: first years can’t apply.");
  // Any other source's words are quoted as they are.
  assert.match(firstYearsOf({ kind: "Summer internship", title: "2027 Summer Internship", years: { first: true, quote: "open to first-year students", from: "listing" } }, DEC).firstYearsWhy, /says: “open to first-year students”$/);
});

test("readYears: a long sentence is quoted where it says it, not where it starts", () => {
  // Addepar's and TD Securities' adverts, each run together as one sentence.
  const addepar = readYears("Currently pursuing a Bachelor's or Master's degree in Data Science, Computer Science, Finance, Mathematics, or a related field (penultimate or final year ideal, though all years are welcome to apply)", DEC);
  assert.equal(addepar.first, true);
  assert.match(addepar.quote, /^….*all years are welcome to apply\)$/);
  const td = readYears(`How you will contribute: ${"Research and analyse clients' financial situations, industry and market data ".repeat(4)}Who we are looking for: Pursuing a bachelor's degree with an anticipated graduation date between December 2027 and June 2028.`, DEC);
  assert.equal(td.first, false);
  assert.match(td.quote, /between December 2027 and June 2028\.$/);
  for (const y of [addepar, td]) {
    assert.ok(y.quote.length <= 181, y.quote);
    assert.equal(readYears(y.quote, DEC).first, y.first, "the quote says the same on its own");
  }
  // One that says it early on is still quoted from its start.
  const early = readYears(`Open to first-year students who enjoy ${"solving hard problems with other people and ".repeat(6)}learning.`, DEC);
  assert.match(early.quote, /^Open to first-year students .*…$/);
});
