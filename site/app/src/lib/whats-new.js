// What's changed on the site, newest first: the /whats-new page
// (pages/WhatsNew.jsx) and the one-off email about it (src/update-email.js)
// both come from here, so they say the same. Only what's live, in plain
// words, and no selling: the privacy policy promises emails about "important
// changes to the service", not marketing.
//
// `id` is also how the site knows who's had the email, so never reuse one.
export const UPDATES = [
  {
    id: "2026-12-reminders",
    date: "2026-12-23",
    title: "Reminders before programmes close",
    subject: "What’s new on Ahmad’s Trackr: reminders before programmes close",
    lede: "Lots of programmes close in January, so we’ve added some things to help you keep up.",
    items: [
      {
        title: "Reminders before a programme closes",
        text: "Tap “Remind me before it closes” on a programme with a closing date. You’ll get an email in the days before, and another at 6pm the evening before. Mark it as applied and the reminders stop. If it’s open but has no date yet, you can ask to be reminded if it gets one.",
      },
      {
        title: "What’s closing, day by day",
        text: "A new page lists everything with a closing date in the next few weeks, by the day it closes. You can narrow it to what first years can apply for.",
        link: ["/closing", "See what’s closing"],
      },
      {
        title: "A plan for your next online test",
        text: "Move an application to Online test and add the date. Your tracker sets out what to practise each day until then, using the tests that firm usually sends where we know them.",
      },
      {
        title: "Practice on what you get wrong",
        text: "After a few drills, Your weak spots makes a short paper from the kinds of question you’ve been getting wrong.",
        link: ["/practice/weak-spots", "Try it"],
      },
      {
        title: "Saved searches",
        text: "Search or filter the list, then choose Save this search. When something new matches, it’s at the top of your next email.",
      },
      {
        title: "Your season in one picture",
        text: "Share your season, in My applications, draws how your applications are going as a picture you can post. Nothing is shared unless you share it.",
      },
      {
        title: "Better information",
        text: "We’ve corrected closing dates that didn’t match the firm’s own page, taken out repeats, and marked the spring weeks and insight days we know aren’t for first years.",
      },
    ],
  },
];
