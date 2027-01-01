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

// The list's tabs, in order; "All" comes last (in types.js, which the Worker shares).
// YEARS: "What year are you in?", asked when someone first opens their link.
export { TYPES, YEARS } from "./types.js";

// What someone can hear about (setting up, and Settings): the same ids as
// the list's tabs. The list opens on these, and the emails only cover them.
// Any of the first four also brings internships that take first years (src/years.js).
// Spring weeks and insight days are one choice (as on the list): ticking it
// ticks both ids, and either id on its own shows it ticked.
export const EMAIL_TYPES = [
  { id: "spring", ids: ["spring", "insight"], label: "Spring weeks and insight days", note: "A week, or a day or two, inside a firm. Mostly for first years" },
  { id: "work", label: "Work experience and first-year internships", note: "Paid or unpaid, a few weeks" },
  { id: "events", label: "Events", note: "Talks, networking and campus visits" },
  { id: "internships", label: "Summer and off-cycle internships", note: "And law firms’ vacation schemes. Mostly for penultimate years" },
  { id: "placements", label: "Placement years", note: "A year in industry" },
];
const TYPE_ORDER = ["spring", "insight", "work", "events", "internships", "placements"];
/** True when any of this choice's ids is in `types`. */
export const typePicked = (t, types = []) => (t.ids ?? [t.id]).some((id) => types.includes(id));
/** `types` with this choice's ids added or taken out, in the usual order. */
export function pickType(types = [], t, on) {
  const ids = t.ids ?? [t.id];
  const next = on ? [...new Set([...types, ...ids])] : types.filter((id) => !ids.includes(id));
  return TYPE_ORDER.filter((id) => next.includes(id));
}
// Until someone says, they get the first-year types (as the Worker does).
export const DEFAULT_TYPES = ["spring", "insight", "work", "events"];

// How often to email (setting up, and Settings). "off" is emailsOn: false.
export const FREQUENCY_OPTIONS = [
  { id: "daily", label: "Every morning", note: "What’s new and what’s closing, at 6am" },
  { id: "weekly", label: "Once a week", note: "A roundup every Monday" },
  { id: "follows", label: "Only what I follow", note: "When a programme you follow opens or is about to close, and your own dates" },
  { id: "off", label: "No emails", note: "Just the tracker. Turn them on any time in Settings" },
];

export const TOGGLES = [
  // Internships and placements say per listing (src/years.js); everything else is for first years unless it says it isn't.
  { id: "firstYears", label: "Open to first years" },
  { id: "openNow", label: "Open now" },
  { id: "soon", label: "Closing within 7 days" },
  { id: "fresh", label: "New this week" },
  { id: "early", label: "Apply early (rolling)" },
  { id: "opening", label: "Opening in 2 weeks" },
  { id: "myCampus", label: "Events at my university" },
];

export const NEW_DAYS = 7;
export const SOON_DAYS = 7;
// "Opening in 2 weeks": expected to open (from last year's date) within this many days.
export const OPENING_DAYS = 14;
// Listings shown on the live list before "Show all".
export const PREVIEW_COUNT = 12;
// Firms drawn at a time in the list; the next batch comes as you scroll.
export const FIRM_BATCH = 40;

// "Next step" date for listings in progress: when the test is due or the interview is.
// The stage after each one on the board, for "Move to …".
export const NEXT_STAGE = { applied: "online_test", online_test: "interview", interview: "offer" };

export const NEXT_STEP_LABELS = {
  applied: ["Next step on", "Next step"],
  online_test: ["Test due", "Test due"],
  interview: ["Interview on", "Interview"],
};
// On the board the date field stays folded behind this until there's a date.
export const ADD_DATE_LABELS = { applied: "Add next step", online_test: "Add test date", interview: "Add interview date" };

// type "auto": the tab for what you're applying for (see resolveType).
// area, firm, group and city: what's picked, with commas between several (lib/viewUrl.js picked), or "" for any.
// sector: one of the site's lists (lib/sectors.js), "all", or "" for your own.
export const DEFAULT_VIEW = { tab: "browse", q: "", sector: "", type: "auto", firstYears: false, area: "", firm: "", group: "", city: "", early: false, opening: false, openNow: false, soon: false, fresh: false, status: "todo", sort: "open", allCampuses: false, myCampus: false };

// Visitors: "/" is the front page, "/opportunities" the live list. With a personal link, "/" is your tracker.
// "/city" is the front page for anyone, so people with a tracker can see the City too.
// (Not in a browser, as when the Worker uses these helpers: the front page.)
export const PAGE = typeof location === "undefined" ? "home" : ({ "/opportunities": "opportunities", "/city": "city" }[location.pathname.replace(/\/+$/, "")] ?? "home");

// Whole words only: "ey" is EY, not the end of "Houlihan Lokey".
export const FAMOUS =
  /\b(?:goldman|j\.?p\.? ?morgan|morgan stanley|barclays|citi|hsbc|ubs|deutsche|bank of america|blackrock|nomura|jane street|citadel|lazard|rothschild|evercore|bnp|mckinsey|bcg|pwc|deloitte|ey|kpmg|man group|point72|millennium|optiver|blackstone|macquarie|santander|natwest|lloyds|marsh)\b/i;

// Who the sign-in emails come from, and where replies go (site/src/mail.js:
// noreply@ and info@ the site's MAIL_DOMAIN, whichever provider sends it).
export const MAIL_FROM = "noreply@ahmadstrackr.me";
export const MAIL_REPLIES = "info@ahmadstrackr.me";
