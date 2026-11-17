// Labels and settings shared by the tracker's components.

export const STATUS_LABELS = {
  not_started: "To do",
  applied: "Applied",
  online_test: "Online test",
  interview: "Interview",
  offer: "Offer",
  rejected: "Rejected",
  not_interested: "Not interested",
};

export const STAT_LABELS = {
  applied: ["applied", "applied"],
  online_test: ["online test", "online tests"],
  interview: ["interview", "interviews"],
  offer: ["offer", "offers"],
};

export const IN_PROGRESS = ["applied", "online_test", "interview"];
export const FINISHED = ["offer", "rejected"];
// "My applications" order: furthest along first.
export const PIPELINE = ["offer", "interview", "online_test", "applied", "rejected", "not_interested"];

// The list's tabs, in order; "All" comes last.
export const TYPES = [
  { id: "spring", label: "Spring weeks", kinds: ["Spring week"] },
  { id: "insight", label: "Insight", kinds: ["Insight day", "Insight programme", "Programme"] },
  { id: "internships", label: "Internships", kinds: ["Summer internship", "Off-cycle internship", "Internship"] },
  { id: "placements", label: "Placements", kinds: ["Placement"] },
  { id: "work", label: "Work experience", kinds: ["Work experience"] },
  { id: "events", label: "Events", kinds: ["Event"] },
  { id: "all", label: "All" },
];

// "What are you applying for?": three answers, each a set of the types above
// (the same ids as the email types).
export const APPLYING = [
  { id: "early", label: "Spring weeks, insight days and events", note: "Mostly for first years", types: ["spring", "insight", "work", "events"] },
  { id: "internships", label: "Summer and off-cycle internships", note: "Mostly for penultimate years", types: ["internships"] },
  { id: "placements", label: "Placement years", note: "A year in industry", types: ["placements"] },
];
export const DEFAULT_TYPES = APPLYING[0].types;

export const TOGGLES = [
  { id: "smaller", label: "Not on The Trackr" },
  { id: "openNow", label: "Open now" },
  { id: "soon", label: "Closing within 7 days" },
  { id: "fresh", label: "New this week" },
  { id: "myCampus", label: "Events at my university" },
];

export const NEW_DAYS = 7;
export const SOON_DAYS = 7;
// Listings shown on the live list before "Show all".
export const PREVIEW_COUNT = 12;
// Firms drawn at a time in the list; the next batch comes as you scroll.
export const FIRM_BATCH = 40;

// "Next step" date for listings in progress: when the test is due or the interview is.
export const NEXT_STEP_LABELS = {
  applied: ["Next step on", "Next step"],
  online_test: ["Test due", "Test due"],
  interview: ["Interview on", "Interview"],
};

// type "auto": the tab for what you're applying for (see resolveType).
export const DEFAULT_VIEW = { tab: "browse", q: "", type: "auto", smaller: false, openNow: false, soon: false, fresh: false, status: "todo", sort: "open", allCampuses: false, myCampus: false };

// Visitors: "/" is the front page, "/opportunities" the live list. With a personal link, "/" is your tracker.
export const PAGE = location.pathname.replace(/\/+$/, "") === "/opportunities" ? "opportunities" : "home";

export const FAMOUS =
  /goldman|j\.?p\.? ?morgan|morgan stanley|barclays|citi\b|hsbc|ubs|deutsche|bank of america|blackrock|nomura|jane street|citadel|lazard|rothschild|evercore|bnp|mckinsey|bcg|pwc|deloitte|ey\b|kpmg|man group|point72|millennium|optiver|blackstone|macquarie|santander|natwest|lloyds|marsh/i;
