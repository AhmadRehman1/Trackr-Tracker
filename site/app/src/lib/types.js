// The list's tabs, in order; "All" comes last. Each is a set of listing
// kinds. In a file of its own (constants.js reads the page's address) so the
// Worker can use it too: "Find programmes for you" looks only through the
// types someone picks (site/src/suggest.js).
export const TYPES = [
  // Insight days and programmes are spring weeks by another name, so they share its tab.
  { id: "spring", label: "Spring weeks", kinds: ["Spring week", "Insight day", "Insight programme", "Programme"] },
  // Kept for what people chose to hear about (emails, setting up) and for
  // "Find programmes for you", but not a tab of its own: the list shows these under Spring weeks.
  { id: "insight", label: "Insight", kinds: ["Insight day", "Insight programme", "Programme"], tab: false },
  { id: "internships", label: "Internships", kinds: ["Summer internship", "Off-cycle internship", "Internship", "Vacation scheme"] },
  { id: "placements", label: "Placements", kinds: ["Placement"] },
  { id: "work", label: "Work experience", kinds: ["Work experience"] },
  { id: "events", label: "Events", kinds: ["Event"] },
  { id: "all", label: "All" },
];

// "What year are you in?": the first question when someone opens their link
// for the first time (Onboarding.jsx). Each answer ticks the types that year
// usually applies for (`who`, in "what first years usually apply for"), as a
// starting point. The Worker checks the id.
const EARLY = ["spring", "insight", "work", "events"];
export const YEARS = [
  { id: "first", label: "First year", who: "first years", types: EARLY },
  { id: "second", label: "Second year", who: "second years", types: ["insight", "events", "internships", "placements"] },
  { id: "third", label: "Third year", who: "third years", types: ["insight", "events", "internships"] },
  { id: "fourth", label: "Fourth year or above", who: "fourth years", types: ["events", "internships"] },
  { id: "masters", label: "Master’s", who: "master’s students", types: ["events", "internships"] },
  { id: "school", label: "Not at university yet", who: "first years", types: EARLY },
];
