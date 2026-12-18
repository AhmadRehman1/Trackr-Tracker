import { h } from "../engine.js";

// A critical thinking test in five sections: inferences, assumptions,
// deductions, interpreting information and evaluating arguments. Written
// for this site; each item says why its answer is right.

const note = (t) => () => h("div", { class: "exhibit prose" }, h("p", {}, t));

const INF = ["True", "Probably true", "More information needed", "Probably false", "False"];
const INFERENCES = [
  {
    p: "A café chain opened twelve new branches last year, all in university towns. Its sales per branch rose in term time and fell sharply in the summer holidays.",
    items: [
      ["The chain chose university towns partly because of the number of students.", 1, "Likely, given where it opened and when sales peak, but the passage doesn’t say why."],
      ["Sales at the new branches were lower in August than in October.", 0, "August is in the summer holidays, when sales fell sharply; October is term time."],
      ["The chain also opened branches in towns without a university last year.", 4, "All twelve new branches were in university towns."],
      ["The chain made a profit last year.", 2, "Nothing is said about costs or profit."],
    ],
  },
  {
    p: "A survey of 2,000 commuters found that 70% would cycle to work if there were safe, separate cycle lanes on their route. Only 6% of those surveyed currently cycle to work.",
    items: [
      ["Most commuters surveyed don’t currently cycle to work.", 0, "Only 6% do."],
      ["Building separate cycle lanes would make 70% of commuters cycle.", 3, "Saying you would isn’t the same as doing it; surveys of intentions usually overstate behaviour."],
      ["Some commuters surveyed think their current route is unsafe to cycle.", 1, "That’s the most natural reading of why so many more would cycle with safe lanes, but it isn’t stated."],
      ["The survey was carried out in London.", 2, "The passage doesn’t say where."],
    ],
  },
];

const ASSUMPTIONS = [
  ["‘We should move the launch to March, when more of our customers will be back from holiday.’", "Customers being away affects how well the launch goes.", 0, "The argument only works if who’s around matters to the launch."],
  ["‘We should move the launch to March, when more of our customers will be back from holiday.’", "March is the best month of the year for launches.", 1, "The argument compares March with now, not with every month."],
  ["‘Hire Jo: she led the most profitable team last year.’", "Leading a profitable team is evidence of being good at the job you’re hiring for.", 0, "Otherwise last year’s results would be no reason to hire her."],
  ["‘Hire Jo: she led the most profitable team last year.’", "Jo will lead the most profitable team again this year.", 1, "The speaker needn’t assume she’ll come top again, only that her record counts in her favour."],
  ["‘Train fares are rising again, so more people will drive to work.’", "Some people choose how to travel partly on cost.", 0, "Without that, a fare rise wouldn’t change how people travel."],
  ["‘Train fares are rising again, so more people will drive to work.’", "Driving is cheaper than taking the train.", 1, "Driving only needs to become relatively more attractive, not cheaper outright."],
  ["‘Our app crashes often, which is why users are leaving.’", "Users notice when the app crashes.", 0, "Crashes can’t drive users away unless users experience them."],
  ["‘Our app crashes often, which is why users are leaving.’", "No other app has fewer crashes.", 1, "Nothing in the claim depends on how other apps compare."],
];

const DEDUCTIONS = [
  ["All the analysts passed the exam. Some of those who passed the exam were offered a bonus.", "Some analysts were offered a bonus.", 1, "The ones offered a bonus might all have been other people who passed."],
  ["No one in the sales team works weekends. Priya works weekends.", "Priya isn’t in the sales team.", 0, "If she were, she wouldn’t work weekends."],
  ["Every project over budget is reviewed by the board. Project K was not reviewed by the board.", "Project K was not over budget.", 0, "Had it been over budget, the board would have reviewed it."],
  ["Every project over budget is reviewed by the board. Project L was reviewed by the board.", "Project L was over budget.", 1, "The board may review projects for other reasons too."],
  ["All managers attend the Monday meeting. Some people at the Monday meeting are interns.", "Some managers are interns.", 1, "The interns at the meeting needn’t be managers."],
  ["If the deal closes this week, the team will celebrate on Friday. The deal closed on Tuesday.", "The team will celebrate on Friday.", 0, "Tuesday is this week, so the condition is met."],
  ["Only staff with a security pass can enter the vault. Sam entered the vault.", "Sam has a security pass.", 0, "Entering requires a pass."],
  ["Some traders drink coffee. Everyone who drinks coffee is in before 8am.", "Some traders are in before 8am.", 0, "The traders who drink coffee are in before 8am."],
];

const INTERPRET = [
  ["In a trial, half of 400 patients took a new drug and half a dummy pill, chosen at random. 30% of the drug group recovered within a week, against 12% of the dummy group.", "In this trial, the drug group recovered within a week more often than the dummy group.", 0, "30% against 12%, as stated."],
  ["In a trial, half of 400 patients took a new drug and half a dummy pill, chosen at random. 30% of the drug group recovered within a week, against 12% of the dummy group.", "The drug will work for everyone who takes it.", 1, "70% of the drug group did not recover within a week."],
  ["A town’s population grew by 8% over ten years, while the number of homes grew by 3%.", "The number of homes grew more slowly than the population.", 0, "3% against 8%."],
  ["A town’s population grew by 8% over ten years, while the number of homes grew by 3%.", "House prices in the town rose over the ten years.", 1, "Prices aren’t mentioned; other things could have held them down."],
  ["Of the 50 people who applied for the role, 10 were interviewed and 2 were offered jobs.", "Fewer than one in twenty applicants were offered a job.", 0, "2 in 50 is one in 25 (4%), which is fewer than one in twenty (5%)."],
  ["Of the 50 people who applied for the role, 10 were interviewed and 2 were offered jobs.", "Everyone who was interviewed was offered a job.", 1, "Only 2 of the 10 were."],
  ["Sales of the firm’s budget range rose 20% in the year its premium range was discontinued.", "The firm stopped selling its premium range during that year.", 0, "That’s what ‘discontinued’ says."],
  ["Sales of the firm’s budget range rose 20% in the year its premium range was discontinued.", "Premium customers switched to the budget range.", 1, "Possible, but the rise could have other causes."],
];

const EVALUATE = [
  ["Should the firm let staff choose their own working hours?", "Yes: in a pilot, teams with flexible hours had lower staff turnover and met their targets.", 0, "Directly relevant evidence about the question."],
  ["Should the firm let staff choose their own working hours?", "No: some people prefer to start early.", 1, "Preferring to start early is a reason for flexibility, not against it."],
  ["Should the council cut parking charges in the town centre?", "Yes: shops in the centre report fewer visitors since the charges went up, and nearby towns with free parking are busier.", 0, "Relevant, specific and tied to the decision."],
  ["Should the council cut parking charges in the town centre?", "No: parking charges have existed for many years.", 1, "How long something has existed isn’t a reason to keep it."],
  ["Should all graduates take a coding course in their first month?", "Yes: everyone else is doing it.", 1, "Popularity isn’t evidence it helps."],
  ["Should all graduates take a coding course in their first month?", "No: most graduate roles at the firm don’t use code, and the month is needed for client training.", 0, "Relevant to the cost and benefit for these roles."],
  ["Should the company switch to a cheaper supplier?", "No: the cheaper supplier has missed delivery dates for two other clients this year, and late deliveries cost the company more than it would save.", 0, "Weighs the saving against a specific, relevant risk."],
  ["Should the company switch to a cheaper supplier?", "Yes: saving money is always good.", 1, "Ignores what might be given up; too general to be strong."],
];

const two = (a, b) => [a, b];

function sections() {
  return [
    {
      name: "Inferences",
      short: "Inferences",
      facts: ["8 items", "true, probably true, more information needed, probably false or false"],
      brief: "Take the passage as true. Judge each inference by how far it follows from it. ‘More information needed’ is for things the passage doesn’t bear on.",
      time: 360,
      build: () => INFERENCES.flatMap((x) => x.items.map(([s, a, why]) => ({ context: note(x.p), stem: s, options: INF, answer: a, explain: why, topic: "Inferences" }))),
    },
    {
      name: "Recognising assumptions",
      short: "Assumptions",
      facts: ["8 items", "made or not made"],
      brief: "Is the proposed assumption something the speaker must be taking for granted?",
      time: 360,
      build: (r) => r.shuffle(ASSUMPTIONS).map(([p, s, a, why]) => ({ context: note(p), stem: `Assumption: ${s}`, options: two("Assumption made", "Assumption not made"), answer: a, optionsClass: "is-row", explain: why, topic: "Assumptions" })),
    },
    {
      name: "Deductions",
      short: "Deductions",
      facts: ["8 items", "follows or doesn’t follow"],
      brief: "Take the statements as true. Does the conclusion have to follow from them?",
      time: 360,
      build: (r) => r.shuffle(DEDUCTIONS).map(([p, s, a, why]) => ({ context: note(p), stem: `Conclusion: ${s}`, options: two("Conclusion follows", "Conclusion does not follow"), answer: a, optionsClass: "is-row", explain: why, topic: "Deductions" })),
    },
    {
      name: "Interpreting information",
      short: "Interpretation",
      facts: ["8 items", "follows or doesn’t follow beyond reasonable doubt"],
      brief: "Take the passage as true. Does the conclusion follow beyond reasonable doubt?",
      time: 360,
      build: (r) => r.shuffle(INTERPRET).map(([p, s, a, why]) => ({ context: note(p), stem: `Conclusion: ${s}`, options: two("Conclusion follows", "Conclusion does not follow"), answer: a, optionsClass: "is-row", explain: why, topic: "Interpretation" })),
    },
    {
      name: "Evaluating arguments",
      short: "Arguments",
      facts: ["8 items", "strong or weak"],
      brief: "A strong argument is important and directly relevant to the question. A weak one isn’t, even if you agree with it.",
      time: 360,
      build: (r) => r.shuffle(EVALUATE).map(([q, s, a, why]) => ({ context: note(q), stem: `Argument: ${s}`, options: two("Strong argument", "Weak argument"), answer: a, optionsClass: "is-row", explain: why, topic: "Arguments" })),
    },
  ];
}

export default {
  id: "watson-glaser",
  name: "Critical thinking",
  kind: "paper",
  before: "Five short sections, each with its own instructions. Take every passage as true, and use nothing you know from outside it.",
  formats: [{ id: "standard", label: "The full test", facts: ["40 items", "30:00", "five sections"], briefSecs: 20, sections: sections() }],
};
