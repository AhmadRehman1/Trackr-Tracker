import { test } from "node:test";
import assert from "node:assert/strict";
import { readInvite, noteFor } from "../site/app/src/lib/invite.js";

// Reading an email from a firm (site/app/src/lib/invite.js). The emails are
// written for this test in the shapes firms and their test systems use; none
// is a real person's.

const NOW = new Date(2026, 11, 22, 10, 0); // Tuesday 22 December 2026
const firm = (key, company, title, kind = "Spring week") => ({ key, company, title, kind, active: true, url: "https://example.com" });
const LISTINGS = [
  firm("gs-spring", "Goldman Sachs", "2027 Spring Programme"),
  firm("gs-summer", "Goldman Sachs", "2027 Summer Analyst Programme", "Summer internship"),
  firm("jpm", "J.P. Morgan", "2027 Spring Insights: Analyse & Trade"),
  firm("ms", "Morgan Stanley", "Spring Insight Programme 2027"),
  firm("barc", "Barclays", "Spring into Barclays 2027"),
  firm("hsbc", "HSBC", "Spring Insight Programme 2027"),
  firm("cit", "Citadel", "Discover Citadel"),
  firm("citsec", "Citadel Securities", "Quantitative Trading Insight"),
  firm("boa", "Bank of America", "Spring Insight Programme"),
  firm("ey", "EY", "Audit Summer Internship - London", "Summer internship"),
  firm("ey2", "EY", "Tax Summer Internship - Manchester", "Summer internship"),
  firm("pwc", "PwC", "Women in Business Programme 2027", "Insight programme"),
  firm("aon", "Aon", "Actuarial Placement", "Placement"),
  firm("next", "Next", "Finance Placement", "Placement"),
  firm("bnp", "BNP Paribas", "Global Markets Spring Week"),
  firm("roth", "Rothschild & Co.", "Global Advisory Spring Insight"),
  firm("js", "Jane Street", "Insight Programme"),
  firm("mg", "M&G", "Investment Insight Week"),
  firm("bose", "Bose", "Engineering Internship", "Summer internship"),
];
const read = (text, progress = {}) => readInvite(text, { listings: LISTINGS, progress: Object.fromEntries(Object.entries(progress).map(([k, status]) => [k, { status }])), now: NOW });

/** [what it is, the email, { key, stage, date, time, note }, tracked]. A null means nothing should be said. */
const EMAILS = [
  ["a test with a deadline in words", `Subject: Your application to Goldman Sachs - next steps
Dear Sam,
Thank you for applying to the 2027 Spring Programme at Goldman Sachs.
We are pleased to invite you to complete an online assessment. Please complete it by 11:59pm GMT on Friday 8 January 2027.
If you are successful, you will be invited to a HireVue video interview.
Kind regards, Goldman Sachs Recruitment`, { key: "gs-spring", stage: "online_test", date: "2027-01-08", time: "11:59pm", note: "HireVue test, by 11:59pm" }],
  ["a test counted in days, from the day it was sent", `From: HSBC Early Careers <noreply@hsbc.com>
Date: Sun, 20 Dec 2026 at 09:14
Subject: Complete your HSBC online assessment
Hi Sam, you've been invited to take the Cappfinity situational judgement test. You have 5 days to complete the test. It takes around 40 minutes.`, { key: "hsbc", stage: "online_test", date: "2026-12-25", note: "Cappfinity test" }],
  ["working days skip the weekend", `J.P. Morgan: please complete the pymetrics games within 5 working days of receiving this email. This is the next step of your application.`, { key: "jpm", stage: "online_test", date: "2026-12-29" }],
  ["hours", `Barclays online test. Your link to the numerical reasoning test will expire in 72 hours.`, { key: "barc", stage: "online_test", date: "2026-12-25" }],
  ["a count in words and figures", `Dear candidate, Morgan Stanley would like to invite you to complete the numerical test within seven (7) days.`, { key: "ms", stage: "online_test", date: "2026-12-29" }],
  ["an interview with a date and time", `Dear Sam,
Following your online assessment, we would like to invite you to a first round interview with Morgan Stanley.
Date: Tuesday 12 January 2027
Time: 14:30 (GMT)
Location: Microsoft Teams
We look forward to meeting you.`, { key: "ms", stage: "interview", date: "2027-01-12", time: "2:30pm", note: "Interview at 2:30pm" }],
  ["an assessment centre", `Congratulations! You have successfully passed the online test and we are delighted to invite you to our virtual Assessment Centre on Wednesday 20th January, starting at 9am. BNP Paribas Early Careers`, { key: "bnp", stage: "interview", date: "2027-01-20", time: "9am", note: "Assessment centre, at 9am" }],
  ["a one-way video interview", `Barclays has invited you to complete a video interview with HireVue. Please submit your interview before 5 January 2027 at 23:59.`, { key: "barc", stage: "interview", date: "2027-01-05", time: "11:59pm", note: "HireVue interview, by 11:59pm" }],
  ["booking a slot", `Dear Sam, the next stage is a telephone interview with Rothschild & Co. Please book a slot by Monday 4 January using the link below.`, { key: "roth", stage: "interview", date: "2027-01-04", note: "Book a slot by this date" }],
  ["an offer", `Dear Sam, following your interview I am delighted to offer you a place on the Jane Street Insight Programme. Please accept your offer by 15 January 2027. The programme will run from 6 April to 9 April 2027.`, { key: "js", stage: "offer", date: null }],
  ["being offered an interview isn't an offer", `We are pleased to offer you an interview for the Discover Citadel programme on 14 January 2027 at 3pm.`, { key: "cit", stage: "interview", date: "2027-01-14", time: "3pm" }],
  ["being offered the opportunity isn't either", `Bank of America is delighted to offer you the opportunity to complete our online assessment, due 6 January 2027.`, { key: "boa", stage: "online_test", date: "2027-01-06" }],
  ["a rejection", `Dear Sam, thank you for your application to the M&G Investment Insight Week and for completing our online test. Unfortunately, on this occasion we will not be progressing your application further. We encourage you to apply again from 1 September 2027.`, { key: "mg", stage: "rejected", date: null }],
  ["a rejection that never says unfortunately", `After careful consideration we have decided to move forward with other candidates for the PwC Women in Business Programme 2027.`, { key: "pwc", stage: "rejected", date: null }],
  ["a warning isn't a rejection", `Reminder: your EY online assessment expires on 2 January 2027. If you do not complete it, your application will not be progressed and we will be unable to progress your application.`, { key: "ey", stage: "online_test", date: "2027-01-02" }],
  ["unfortunately, without a rejection", `Unfortunately we cannot extend deadlines. Please complete your Barclays online test by 3 January.`, { key: "barc", stage: "online_test", date: "2027-01-03" }],
  ["an application received", `Thank you for applying to Spring into Barclays 2027. We have received your application and will be in touch within 10 working days.`, { key: "barc", stage: "applied", date: null }],
  ["dates that aren't yours: when they'll reply, when it runs", `Barclays has invited you to an online assessment. Please complete it by 9 January. The programme runs from 29 March 2027. We aim to respond by 1 February 2027.`, { key: "barc", stage: "online_test", date: "2027-01-09" }],
  ["an American date", `Citadel Securities: your HackerRank coding challenge must be completed by January 10, 2027 at 11:59 PM ET.`, { key: "citsec", stage: "online_test", date: "2027-01-10", time: "11:59pm ET", note: "HackerRank test, by 11:59pm ET" }],
  ["figures, day first", `Your Barclays online assessment deadline: 08/01/2027`, { key: "barc", stage: "online_test", date: "2027-01-08" }],
  ["figures the weekday settles", `Your Goldman Sachs interview is confirmed for Friday 01/08/2027 at 10:00 AM.`, { key: "gs-spring", stage: "interview", date: "2027-01-08", time: "10am" }],
  ["figures that can only be month first", `Goldman Sachs online assessment, due 01/15/2027.`, { key: "gs-spring", stage: "online_test", date: "2027-01-15" }],
  ["the deadline on a line of its own", `HSBC online assessment

Deadline
10 January 2027

Start your assessment`, { key: "hsbc", stage: "online_test", date: "2027-01-10" }],
  ["by a day of the week", `Hi Sam, please complete the BNP Paribas online test by this Friday.`, { key: "bnp", stage: "online_test", date: "2026-12-25" }],
  ["tomorrow", `Reminder: your interview with Jane Street is tomorrow at 11am.`, { key: "js", stage: "interview", date: "2026-12-23", time: "11am" }],
  ["the programme named, of two at the firm", `EY: you have been invited to complete an online assessment for Tax Summer Internship - Manchester. Complete by 7 January 2027.`, { key: "ey2", stage: "online_test", date: "2027-01-07" }],
  ["the one you applied to, of two at the firm", `Goldman Sachs invites you to complete a HackerRank test by 7 January 2027.`, { key: "gs-summer", stage: "online_test", date: "2027-01-07" }, { "gs-summer": "applied" }],
  ["only the sender's address says which firm", `From: Early Careers <no-reply@barclays.com>
Subject: Your online assessment
Hello Sam, please complete your online assessment by 7 January 2027.`, { key: "barc", stage: "online_test", date: "2027-01-07" }],
  ["a test system's name isn't the firm", `From: Aon Assessment <noreply@aon.com>
You have been invited by Rothschild & Co to complete an Aon online assessment. Please finish by 7 January 2027.`, { key: "roth", stage: "online_test", date: "2027-01-07", note: "Aon test" }],
  ["a word that's also a firm", `Next, complete the online test for Morgan Stanley by 7 January 2027. The next step is an interview.`, { key: "ms", stage: "online_test", date: "2027-01-07" }],
  ["another name for the firm", `Ernst & Young: complete your online assessment by 7 January 2027.`, { key: "ey", stage: "online_test", date: "2027-01-07" }],
  ["one word for a firm of two", `JPMorgan Chase & Co. You're invited to a virtual interview on 13 January 2027 at 16:00.`, { key: "jpm", stage: "interview", date: "2027-01-13", time: "4pm" }],
  ["forwarded", `---------- Forwarded message ---------
From: HSBC <careers@hsbc.co.uk>
Date: Mon, 21 Dec 2026 at 18:02
Subject: Interview invitation
To: Sam

> Dear Sam,
> We'd like to invite you to an interview with HSBC on 11 January at 10.30am.`, { key: "hsbc", stage: "interview", date: "2027-01-11", time: "10:30am" }],
  ["a date just gone isn't offered", `Your HSBC online assessment was due by 1 December 2026.`, { key: "hsbc", stage: "online_test", date: null }],
  // A second batch, written after the first all passed.
  ["a test, chattily", `Hi Sam 👋

Great news, you're through to the next stage of Spring into Barclays 2027! It's time for our online assessments. You'll need to finish them by midnight on Sunday 3rd of January. Good luck!
The Barclays Early Careers team`, { key: "barc", stage: "online_test", date: "2027-01-03", time: "midnight" }],
  ["an expiry in a table", `Assessment: SHL Verify G+
Employer: Morgan Stanley
Status: Not started
Expires: 04-Jan-2027 17:00`, { key: "ms", stage: "online_test", date: "2027-01-04", time: "5pm" }],
  ["a superday", `Dear Sam, We are excited to invite you to Superday for the Markets Spring Insight at J.P. Morgan. When: Thursday, January 14, 2027, 9:00 AM - 1:00 PM. Where: 25 Bank Street.`, { key: "jpm", stage: "interview", date: "2027-01-14", time: "9am", note: "Assessment centre, at 9am" }],
  ["moving on after an interview", `Dear Sam, thank you for attending your telephone interview. We would like to progress you to our assessment centre, which will be held on 21 January 2027 at the HSBC offices in Canary Wharf from 08:45.`, { key: "hsbc", stage: "interview", date: "2027-01-21", time: "8:45am" }],
  ["a rejection after an interview", `Dear Sam, Thank you for taking the time to interview with Rothschild & Co. We had a high volume of strong candidates and I'm sorry to let you know that you have not been selected for the Global Advisory Spring Insight.`, { key: "roth", stage: "rejected", date: null }],
  ["a rejection in short", `Your application to Citadel Securities has been unsuccessful.`, { key: "citsec", stage: "rejected", date: null }],
  ["a rejection with a polite future", `Thank you for your interest in EY. We won't be taking your application for the Audit Summer Internship - London any further at this time. If you would like feedback on your online assessment, reply by 10 January 2027.`, { key: "ey", stage: "rejected", date: null }],
  ["an offer, by phone first", `Hi Sam, as discussed on the phone, we'd like to offer you a place on the BNP Paribas Global Markets Spring Week! Your offer letter is attached.`, { key: "bnp", stage: "offer", date: null }],
  ["an extension", `Hi Sam, no problem, we have extended your deadline for the Goldman Sachs HireVue to 6 January.`, { key: "gs-spring", stage: "interview", date: "2027-01-06" }],
  ["two dates, the closer one first", `Citadel: your online assessment is ready. It opens on 28 December 2026 and must be completed by 4 January 2027.`, { key: "cit", stage: "online_test", date: "2027-01-04" }],
  ["an interview set for a range", `Jane Street would like to invite you to interview. Interviews will take place between 11 and 15 January 2027. Please select a time slot before 5 January 2027.`, { key: "js", stage: "interview", date: "2027-01-05", note: "Book a slot by this date" }],
  ["a test with how long it takes", `PwC: please complete your online assessment. It takes 2 hours and the link is valid for 14 days.`, { key: "pwc", stage: "online_test", date: "2027-01-05" }],
  ["links full of numbers", `Barclays has invited you to complete an online assessment.
https://barclays.example.com/a/2027-02-03/12-01-2027?exp=20270404
Complete by 7 January 2027.`, { key: "barc", stage: "online_test", date: "2027-01-07" }],
  ["Outlook's heading", `From: Early Careers <earlycareers@ms.com>
Sent: 21 December 2026 16:41
To: Sam
Subject: Morgan Stanley | Interview confirmation

Your interview has been scheduled for 7 January 2027, 15:15.`, { key: "ms", stage: "interview", date: "2027-01-07", time: "3:15pm" }],
  ["a reply, with the older email under it", `Thanks Sam, that's all confirmed. Your interview with Bank of America will now be on Friday 15 January at 1pm. Please bring some photo ID with you on the day, and ask for me at reception.

On Mon, 14 Dec 2026 at 10:02, Recruiting wrote:
> Your interview is on 8 January at 9am.`, { key: "boa", stage: "interview", date: "2027-01-15", time: "1pm" }],
  ["a test then an interview, both booked", `Dear Sam, HSBC would like you to complete the numerical test by 4 January 2027. Candidates who pass will be invited to an interview in the week of 18 January 2027.`, { key: "hsbc", stage: "online_test", date: "2027-01-04" }],
  ["no date at all", `EY: you're invited to complete an online assessment. Log in to start.`, { key: "ey", stage: "online_test", date: null }],
  ["no firm it knows", `Wibble Capital has invited you to a phone interview on 8 January 2027 at 10am.`, { key: undefined, stage: "interview", date: "2027-01-08" }],
  // A third.
  ["a society's email about deadlines", `This week's deadlines! Goldman Sachs closes 4 January, Morgan Stanley closes 8 January and HSBC closes 10 January. Good luck with your applications. Finance Society`, { stage: null }],
  ["an event sign-up", `You're registered! Join us at the Barclays Insight Evening on 14 January 2027 at 6pm. We'll share tips on applications and online tests.`, { key: "barc", stage: null }],
  ["The Trackr's own email", `Good morning, Sam. 48 open now in what you picked. PwC: Women in Business Programme 2027. Closes in 4 days.`, { stage: null }],
  ["a test, with a thank you up front", `Thank you for your application for the Spring Insight Programme at Bank of America. As the next step in the process, please click the link below to begin your Situational Judgement Test. You must complete this within 7 calendar days. Failure to do so will result in your application being withdrawn.`, { key: "boa", stage: "online_test", date: "2026-12-29" }],
  ["an interview, thanks to a test", `Well done on passing your online test with EY! Next up is a video interview. You've got until 23:00 on 30 December to record your answers.`, { key: "ey", stage: "interview", date: "2026-12-30", time: "11pm" }],
  ["a gentle rejection", `Dear Sam, thank you for your interest in PwC. The standard of applications was very high this year and sadly you were not successful on this occasion.`, { key: "pwc", stage: "rejected", date: null }],
  ["withdrawn by the firm", `Dear Sam, we regret to inform you that all places on the BNP Paribas Global Markets Spring Week have now been filled, so we are unable to take your application forward.`, { key: "bnp", stage: "rejected", date: null }],
  ["an interview moved", `Hi Sam, we need to reschedule your Jane Street interview. Would Thursday 14 January at 4:30 pm work?`, { key: "js", stage: "interview", date: "2027-01-14", time: "4:30pm" }],
  ["on hold isn't a stage", `Hi Sam, your application to Citadel is still under review. We'll update you by the end of January.`, { key: "cit", stage: null, date: null }],
  ["the test and a video, together", `Morgan Stanley invites you to complete the online assessment, which has two parts: a numerical test and a short video. Deadline: 9 January 2027, 23:59 GMT.`, { key: "ms", stage: "online_test", date: "2027-01-09", time: "11:59pm" }],
  ["a reminder, two days to go", `Reminder: 2 days left to complete your HSBC online assessment! Your assessment closes at 11.59pm on 24/12/2026.`, { key: "hsbc", stage: "online_test", date: "2026-12-24", time: "11:59pm" }],
  ["nothing to do with an application", `Your parcel is on its way and will arrive soon. Thanks for shopping with us today.`, null],
  ["a newsletter", `Bose spring sale: 20% off until 4 January.`, { stage: null }],
];

for (const [name, email, want, tracked] of EMAILS) {
  test(`reads ${name}`, () => {
    const got = read(email, tracked);
    if (!want) return assert.equal(got, null);
    if ("key" in want) assert.equal(got?.listings[0]?.key, want.key, "the programme");
    assert.equal(got?.stage?.id ?? null, want.stage, `the stage (${got?.stage?.said})`);
    if ("date" in want) assert.equal(got.dates[0]?.date ?? null, want.date, `the date: ${JSON.stringify(got.dates)}`);
    if ("time" in want) assert.equal(got.dates[0]?.time ?? null, want.time, "the time");
    if ("note" in want) assert.equal(noteFor(got, got.stage?.id, got.dates[0]), want.note);
  });
}
