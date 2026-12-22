// Short passages with statements to judge against them: true, false, or
// cannot say from the passage alone. Written for this site.
// Keys: T true, F false, C cannot say.

export const PASSAGES = [
  {
    title: "Remote working",
    text: [
      "Since 2020, the share of office staff in the UK who work from home for part of the week has risen sharply, and most large employers now offer some form of hybrid arrangement. Supporters argue that it widens the pool of people a firm can hire, because candidates no longer need to live within commuting distance every day.",
      "Critics point to evidence that junior staff learn more slowly when they spend less time near experienced colleagues. Some banks, though not all, have responded by requiring graduates to be in the office four days a week in their first year, while allowing more flexibility to senior staff.",
    ],
    s: [
      ["Most large UK employers offer some form of hybrid working.", "T"],
      ["Hybrid working lets firms hire people who live further away.", "T"],
      ["Every bank requires graduates to be in the office four days a week.", "F"],
      ["Junior staff who work from home are less productive than senior staff.", "C"],
      ["Senior staff at some banks have more flexibility than graduates.", "T"],
    ],
  },
  {
    title: "Battery storage",
    text: [
      "Large batteries connected to the electricity grid store power when it is cheap and plentiful and release it when demand peaks. Their costs have fallen by around 80% over the last decade, largely because of the scale of electric car production.",
      "Most grid batteries today can discharge for only two to four hours. That makes them well suited to smoothing out daily peaks, but less useful for covering longer periods with little wind or sun, which still depend on gas plants or imports.",
    ],
    s: [
      ["Grid batteries release power when demand is highest.", "T"],
      ["The cost of grid batteries has fallen mainly because of electric car production.", "T"],
      ["Most grid batteries can discharge for a whole day.", "F"],
      ["Battery storage will replace gas plants within a decade.", "C"],
      ["Periods with little wind or sun are still covered by gas plants or imports.", "T"],
    ],
  },
  {
    title: "Loyalty schemes",
    text: [
      "Supermarket loyalty schemes were first sold to shoppers as a way to collect points. Today their main value to retailers is the data they produce: what each customer buys, when and at what price. That data is used to set personalised offers and is increasingly sold to the brands whose products the supermarket stocks.",
      "Regulators have begun to examine whether members-only prices are fair to shoppers who don’t join. One retailer found that over 80% of its sales were made to scheme members.",
    ],
    s: [
      ["Loyalty schemes were originally promoted as a way to collect points.", "T"],
      ["Retailers sell loyalty data to the brands they stock.", "T"],
      ["Regulators have ruled that members-only prices are unfair.", "F"],
      ["Most of one retailer’s sales were to scheme members.", "T"],
      ["Shoppers who join loyalty schemes spend more in total than those who don’t.", "C"],
    ],
  },
  {
    title: "Graduate schemes",
    text: [
      "Graduate schemes at large firms typically run for two years and rotate trainees through several departments. Firms say rotation helps graduates find where they fit and builds networks across the business.",
      "Applications open as early as the summer before a student’s final year, and many schemes, though not all, fill places on a rolling basis, so candidates who apply early can face less competition for the remaining places. Some firms have started to recruit directly from their own internship programmes, which reduces the number of places open to other applicants.",
    ],
    s: [
      ["Graduate schemes at large firms usually last two years.", "T"],
      ["All graduate schemes fill their places on a rolling basis.", "F"],
      ["Recruiting from internships leaves fewer places for other applicants.", "T"],
      ["Graduates who rotate departments are more likely to be promoted.", "C"],
      ["Applications can open before a student’s final year has started.", "T"],
    ],
  },
  {
    title: "Coffee prices",
    text: [
      "The price of arabica coffee beans reached a record high recently after poor harvests in Brazil and Vietnam, the two largest producers. Roasters passed some of the increase on to customers, but most cafés raised the price of a cup by far less than the rise in bean prices.",
      "This is because beans make up only a small part of the cost of a cup of coffee bought in a café: rent, staff and milk each account for much more.",
    ],
    s: [
      ["Brazil and Vietnam are the two largest coffee producers.", "T"],
      ["Café prices rose by as much as bean prices.", "F"],
      ["Rent is a larger part of the cost of a café coffee than beans.", "T"],
      ["Coffee bean prices will fall once harvests recover.", "C"],
      ["Roasters absorbed the whole increase in bean prices.", "F"],
    ],
  },
  {
    title: "Four-day week",
    text: [
      "In a trial of a four-day week, around 60 UK companies cut staff hours by a fifth without cutting pay. Most of the firms chose to keep the shorter week once the six-month trial ended, and staff reported less stress and fewer days off sick.",
      "The companies taking part had volunteered, and most were small firms in office-based sectors. Researchers cautioned that the results may not apply to sectors such as manufacturing or health care, where output depends more directly on hours worked.",
    ],
    s: [
      ["Staff in the trial worked fewer hours for the same pay.", "T"],
      ["Most firms in the trial went back to a five-day week.", "F"],
      ["The trial showed that a four-day week raises productivity in health care.", "F"],
      ["The firms in the trial were chosen at random.", "F"],
      ["Staff in the trial took fewer days off sick than staff at comparable firms.", "C"],
    ],
  },
  {
    title: "Contactless payments",
    text: [
      "Contactless card payments now account for the majority of card transactions in UK shops. The limit on a single contactless payment was raised to £100 in 2021, which led to a jump in their use for larger purchases such as weekly food shops.",
      "Cash use has fallen steadily, but a significant minority of people still rely on it to manage their budgets. Some banks have closed branches in towns where cash use has fallen, prompting concern that those who depend on cash will find it harder to access.",
    ],
    s: [
      ["Most card transactions in UK shops are now contactless.", "T"],
      ["The contactless limit was raised to £100 in 2021.", "T"],
      ["Nobody in the UK still relies on cash.", "F"],
      ["Bank branch closures have caused cash use to fall.", "C"],
      ["Raising the contactless limit increased its use for larger purchases.", "T"],
    ],
  },
  {
    title: "Office occupancy",
    text: [
      "Office occupancy in central London is highest from Tuesday to Thursday and lowest on Mondays and Fridays. Landlords report strong demand for newer buildings with good transport links and energy ratings, while older buildings struggle to find tenants.",
      "Some owners of older offices are converting them into flats or laboratories. Conversion is expensive, and planning rules mean it is not possible for every building.",
    ],
    s: [
      ["Central London offices are busiest in the middle of the week.", "T"],
      ["Older office buildings attract more tenants than newer ones.", "F"],
      ["Every older office can be converted into flats.", "F"],
      ["Converted laboratories earn more rent than offices.", "C"],
      ["Good energy ratings make offices more attractive to tenants.", "T"],
    ],
  },
  {
    title: "Ultra-processed food",
    text: [
      "Ultra-processed foods, made largely from industrial ingredients and additives, make up more than half the calories eaten in the UK. Several large studies have linked diets high in these foods to poorer health.",
      "However, the category is broad: it includes both sugary snacks and wholemeal sliced bread. Some researchers argue that treating every ultra-processed food the same way is unhelpful, and that the nutrients in a food matter more than how it was made.",
    ],
    s: [
      ["Ultra-processed foods make up more than half the calories eaten in the UK.", "T"],
      ["Studies have proved that ultra-processed food causes poor health.", "C"],
      ["Wholemeal sliced bread can count as ultra-processed.", "T"],
      ["All researchers agree that every ultra-processed food is equally harmful.", "F"],
      ["Sugary snacks are the largest source of ultra-processed calories.", "C"],
    ],
  },
  {
    title: "Electric vans",
    text: [
      "Delivery companies are replacing diesel vans with electric ones faster than any other group of vehicle owners. Their vans travel predictable routes and return to a depot each night, where they can be charged.",
      "The purchase price of an electric van is still higher than a diesel one, but lower fuel and maintenance costs mean it can be cheaper over its working life. Grants for buying electric vans have been cut, which some firms say has slowed their plans.",
    ],
    s: [
      ["Delivery companies are switching to electric vans faster than other vehicle owners.", "T"],
      ["Electric vans cost less to buy than diesel vans.", "F"],
      ["Electric vans can cost less over their working life than diesel vans.", "T"],
      ["Grants for buying electric vans have been increased.", "F"],
      ["Most delivery vans in the UK are now electric.", "C"],
    ],
  },
  {
    title: "Interest-only mortgages",
    text: [
      "An interest-only mortgage requires the borrower to repay only the interest each month, with the full loan due at the end of the term. They were common before 2008 but are now offered mainly to borrowers with a clear plan to repay, such as selling another property or a large investment.",
      "Lenders estimate that tens of thousands of interest-only mortgages will reach the end of their terms in the next few years, and some borrowers do not have enough saved to repay them.",
    ],
    s: [
      ["Interest-only borrowers repay the loan itself at the end of the term.", "T"],
      ["Interest-only mortgages were rarer before 2008 than they are now.", "F"],
      ["Lenders now offer interest-only mortgages only to people who sell a property.", "F"],
      ["Some interest-only borrowers lack the savings to repay at the end of the term.", "T"],
      ["Most interest-only borrowers will have to sell their homes.", "C"],
    ],
  },
  {
    title: "Language learning apps",
    text: [
      "Language learning apps have tens of millions of users, most of whom use the free version. The apps rely on short daily lessons and reminders to keep users coming back, and measure success partly by how many days in a row a user practises.",
      "Studies of the apps suggest users can reach a basic level of reading and listening, but speaking skills improve less, because the lessons involve little conversation. Paid tiers add features such as practice conversations with an automated partner.",
    ],
    s: [
      ["Most users of language apps use the free version.", "T"],
      ["The apps measure success only by how much users learn.", "F"],
      ["Users’ speaking improves less than their reading and listening.", "T"],
      ["Paid tiers are better value than private lessons.", "C"],
      ["Paid tiers include practice conversations.", "T"],
    ],
  },
];

export const KEY_TEXT = { T: "True", F: "False", C: "Cannot say" };
