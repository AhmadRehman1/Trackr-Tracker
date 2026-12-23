// What's changed on the site, newest first: the /whats-new page
// (pages/WhatsNew.jsx) and the one-off email about it (src/update-email.js)
// both come from here, so they say the same. Only what's live, in plain
// words, and no selling: the privacy policy promises emails about "important
// changes to the service", not marketing.
//
// The first `items` can have a `picture`: { src (a JPEG or PNG in site/public, as
// Outlook shows no WebP), alt, width, height }. `key` is what the lights mean.
// `greeting` is for the email only, as the page stays up for months: a line above the
// title and one to end on, left out of anything sent after `until` (a date in London).
//
// `id` is also how the site knows who's had the email, so never reuse one.
export const UPDATES = [
  {
    id: "2026-12-city",
    date: "2026-12-23",
    title: "The whole site is now a city",
    subject: "Ahmad’s Trackr is now a city, and every tower is a firm",
    lede: "We’ve redrawn the whole site. Every tower is a firm, and every floor is one of its spring weeks, internships or placements.",
    button: ["/city", "See the City"],
    greeting: { until: "2026-12-26", top: "Merry Christmas from Ahmad’s Trackr", end: "Merry Christmas, and good luck with your applications in the new year." },
    key: [
      ["lit", "A lit floor is open"],
      ["hot", "A red one closes within a week"],
      ["dim", "A dark one isn’t open yet, or has no confirmed date"],
    ],
    items: [
      {
        title: "Fly through it",
        text: "The City is drawn from the day’s list, so it changes as programmes open and close. Scroll and you fly down to what’s closing this week, then up one firm’s tower. Point at a floor, or tap it, to see which programme it is.",
        link: ["/city", "Fly through the City"],
        picture: { src: "/news/streets.jpg", alt: "Between the towers at dusk: one lit from top to bottom, another red because its programmes close within a week.", width: 1200, height: 631 },
      },
      {
        title: "Find your own lights",
        text: "Keep scrolling and everything goes dark except the programmes you’ve applied to, on their firms’ towers. Open it where you’re signed in. Until you’ve applied to something, it shows an example.",
        link: ["/city", "Find your lights"],
        picture: { src: "/news/lights.jpg", alt: "The City gone dark but for a few bright floors, two of them named: PwC, applied, and EY, online test. An example.", width: 1200, height: 631 },
      },
      {
        title: "A tower for every firm",
        text: "Each firm’s page has its own tower, with a floor for every programme it has listed. Under it is when each one closes and what the application involves.",
        link: ["/firms", "Find a firm"],
        picture: { src: "/card/pwc.png", alt: "PwC’s tower beside the river, a floor for each of its programmes.", width: 800, height: 420 },
      },
      {
        title: "A tower for every day",
        text: "A new page shows what’s closing over the next few weeks, day by day. The taller the tower, the more that closes. You can narrow it to what first years can apply for.",
        link: ["/closing", "See what’s closing"],
        picture: { src: "/news/closing.jpg", alt: "A row of towers, one for each day from 23 December to the end of January. The tallest is 4 January.", width: 1200, height: 450 },
      },
      {
        title: "Your applications, stage by stage",
        text: "My applications has a tower for each stage, with a red floor for anything due within a week. On a computer you can drag a card to its next stage. Or paste in an invite email to fill in the stage and date. The email never leaves your device.",
      },
      {
        title: "Reminders before a programme closes",
        text: "Tap “Remind me before it closes” on a programme with a closing date. You’ll get an email in the days before, and another at 6pm the evening before. If it’s open but has no date yet, you can ask to be reminded if it gets one.",
      },
      {
        title: "Practice that fits your next test",
        text: "Add the date of an online test and your tracker plans what to practise each day until then. After a few drills, Your weak spots makes a short paper from what you’ve been getting wrong.",
        link: ["/practice", "Open practice"],
      },
    ],
  },
];
