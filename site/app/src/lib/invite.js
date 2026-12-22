import { slugOf } from "./firms.js";
import { displayTitle } from "./dates.js";
import { CALLED } from "./firm-names.js";

// Reads an email from a firm ("You're invited to complete an online
// assessment by Friday 8 January") and works out which application it's
// about, the stage it puts it at and the date that matters. All of it runs
// here, on the device: the email is never sent anywhere (the privacy policy
// says so), so this is plain pattern matching, and the person checks what it
// found before anything is saved (components/Invite.jsx).
//
// It would rather say nothing than guess: no stage or date is better than a
// wrong one, as a wrong date is a missed test.

const DAY = 86_400_000;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MONTH = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
const WEEKDAY = "(mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)\\.?";
const NUMBERS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fourteen: 14 };

const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const utc = (y, m, d) => {
  const ms = Date.UTC(y, m, d);
  const at = new Date(ms);
  return at.getUTCMonth() === m && at.getUTCDate() === d ? ms : null; // not 31 June
};
const monthOf = (word) => MONTHS.indexOf(word.slice(0, 3).toLowerCase());
const weekdayOf = (word) => WEEKDAYS.indexOf(word.slice(0, 3).toLowerCase());

/** The email's own words: links taken out (their sites are kept, to say who sent it), odd spaces and quote marks tidied. */
function tidy(raw) {
  const hosts = [];
  const text = String(raw ?? "")
    .slice(0, 20_000)
    .replace(/\r\n?/g, "\n")
    .replace(/[\u00a0\u2000-\u200a\u202f]/g, " ")
    .replace(/[\u00ad\u200b-\u200f\u2060\ufeff]/g, "")
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[–—]/g, "-")
    .replace(/<?\bhttps?:\/\/([^\s/<>"')]+)[^\s<>"')]*>?/gi, (_, host) => (hosts.push(host.toLowerCase()), " "))
    .replace(/<?\b[\w.+-]+@([\w-]+(?:\.[\w-]+)+)\b>?/g, (_, host) => (hosts.push(host.toLowerCase()), " "))
    .replace(/^[ \t]*>+[ \t]?/gm, "")
    .replace(/[*_]{1,2}(?=\S)/g, "")
    .replace(/(\S)[*_]{1,2}/g, "$1") // no lookbehind: Safari before 16.4 can't read it
    .replace(/[ \t]+/g, " ");
  return { text, hosts };
}

/** Older messages under a reply ("On 3 Jan, Sam wrote:") are about something that has moved on. A forwarded one is the point. */
function newest(text) {
  const at = text.search(/^\s*(?:On .{6,120}wrote:|-{2,}\s*Original Message\s*-{2,})\s*$/im);
  return at > 120 ? text.slice(0, at) : text;
}

// ------------------------------------------------------------------ dates

/** Every date written in the text: [{ at, end, ms, sure, vague }]. `base` is the day it was sent. */
function datesIn(text, base) {
  const out = [];
  const year = new Date(base).getUTCFullYear();
  const add = (m, ms, more = {}) => ms !== null && out.push({ at: m.index, end: m.index + m[0].length, ms, ...more });
  // With no year, the next one round, unless it has only just gone.
  const near = (month, d) => {
    const ms = utc(year, month, d);
    return ms !== null && ms < base - 60 * DAY ? utc(year + 1, month, d) : ms;
  };
  const each = (pattern, flags, fn) => {
    for (const m of text.matchAll(new RegExp(pattern, flags))) fn(m);
  };

  // Friday 8th January 2027, 8 Jan, 08-Jan-27
  each(`\\b(?:${WEEKDAY},?\\s+)?(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?(?:\\s+of)?[\\s-]+${MONTH}(?:,?[\\s-]+(20\\d\\d)\\b|-(\\d\\d)\\b)?(?![a-z])`, "gi", (m) => {
    const month = monthOf(m[3]);
    const y = m[4] ? Number(m[4]) : m[5] ? 2000 + Number(m[5]) : null;
    add(m, y ? utc(y, month, Number(m[2])) : near(month, Number(m[2])), { sure: true });
  });
  // Friday, January 8th, 2027 ("may" only as a month: "you may 5"...)
  each(`\\b(?:${WEEKDAY},?\\s+)?${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?![\\d:]|\\.\\d)(?:,?\\s+(20\\d\\d)\\b)?`, "gi", (m) => {
    if (m[2] === "may" || m[2] === "march") return;
    if (out.some((o) => m.index < o.end && m.index + m[0].length > o.at)) return;
    const month = monthOf(m[2]);
    add(m, m[4] ? utc(Number(m[4]), month, Number(m[3])) : near(month, Number(m[3])), { sure: true });
  });
  each("\\b(20\\d\\d)-(\\d\\d)-(\\d\\d)\\b", "g", (m) => add(m, utc(Number(m[1]), Number(m[2]) - 1, Number(m[3])), { sure: true }));
  // 08/01/2027: day first, as in the UK, unless that can't be a date or the weekday beside it says otherwise.
  each(`\\b(?:${WEEKDAY},?\\s+)?(\\d{1,2})([/.])(\\d{1,2})\\3(20\\d\\d|\\d\\d)\\b`, "gi", (m) => {
    const [a, b, y] = [Number(m[2]), Number(m[4]), Number(m[5].length === 2 ? `20${m[5]}` : m[5])];
    const [uk, us] = [utc(y, b - 1, a), utc(y, a - 1, b)];
    const day = m[1] ? weekdayOf(m[1]) : null;
    const fits = (ms) => ms !== null && (day === null || new Date(ms).getUTCDay() === day);
    const first = fits(uk) ? uk : fits(us) ? us : (uk ?? us);
    add(m, first, { sure: day !== null || uk === null || us === null || uk === us });
    // Could be either: the other reading is offered too.
    if (day === null && uk !== null && us !== null && uk !== us) add(m, us, { swapped: true });
  });
  each("\\b(by|on|before|until)\\s+(\\d{1,2})/(\\d{1,2})\\b(?!/)", "gi", (m) => add(m, near(Number(m[3]) - 1, Number(m[2])), {}));

  // Within 5 working days, 72 hours to complete, valid for 7 days
  const count = `(\\d{1,3}|${Object.keys(NUMBERS).join("|")})(?:\\s*\\((\\d{1,3})\\))?`;
  each(`\\b${count}[\\s-]+(?:(calendar|working|business|full)[\\s-]+)?(hours?|days?|weeks?)\\b`, "gi", (m) => {
    const n = Number(m[2] ?? NUMBERS[m[1].toLowerCase()] ?? m[1]);
    const before = text.slice(Math.max(0, m.index - 40), m.index);
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 50);
    if (!/\b(within|in|have|given|gives you|expires? (?:in|after)|valid for|active for|open for|available for|after)\s+(?:the\s+)?(?:next\s+)?(?:a\s+)?(?:maximum of\s+)?$/i.test(before) && !/^\s*(?:from|of receiv|to (?:complete|take|submit|finish|do|respond)|in which)/i.test(after)) return;
    let days = /^h/i.test(m[4]) ? (n >= 24 ? Math.floor(n / 24) : null) : /^w/i.test(m[4]) ? n * 7 : n;
    if (!days || days > 42) return;
    let ms = base;
    if (/working|business/i.test(m[3] ?? "")) {
      while (days > 0) {
        ms += DAY;
        if (![0, 6].includes(new Date(ms).getUTCDay())) days--;
      }
    } else ms += days * DAY;
    add(m, ms, { counted: true });
  });
  // By this Friday, by tomorrow
  each(`\\b(?:by|before|until|on|this|next)\\s+(?:(?:this|next|the end of|end of|close of business on|11:?59 ?pm on|midnight on)\\s+)*(?:coming\\s+)?${WEEKDAY}\\b(?!,?\\s+(?:the\\s+)?(?:\\d|${MONTH}))`, "gi", (m) => {
    const ahead = (weekdayOf(m[1]) - new Date(base).getUTCDay() + 7) % 7 || 7;
    add(m, base + ahead * DAY, { counted: true });
  });
  each("\\b(today|tonight|tomorrow)\\b", "gi", (m) => /\b(by|before|until|on|interview|due|expires?|closes?)\b[^.\n]{0,40}$/i.test(text.slice(Math.max(0, m.index - 50), m.index)) && add(m, base + (/tomorrow/i.test(m[0]) ? DAY : 0), { counted: true }));
  return out;
}

const TIME = /\b(?:(\d{1,2})[:.](\d{2})\s*(am|pm|a\.m\.|p\.m\.)?|(\d{1,2})\s*(am|pm|a\.m\.|p\.m\.)|(noon|midday|midnight))(?![\w%])(?:\s*\(?(GMT|BST|UTC|CET|EST|EDT|ET|PT|HKT|UK time|London time)\b\)?)?/gi;

/** "10am", "2:30pm", "11:59pm" from however it was written, or null if it isn't a time. */
function clock(m) {
  if (m[6]) return m[6].toLowerCase();
  let h = Number(m[1] ?? m[4]);
  const min = Number(m[2] ?? 0);
  const half = (m[3] ?? m[5] ?? "").toLowerCase().replace(/\./g, "");
  if (h > 23 || min > 59 || (half && (h > 12 || h === 0) && h < 13)) return null;
  if (half === "pm" && h < 12) h += 12;
  if (half === "am" && h === 12) h = 0;
  const zone = m[7] && !/^(gmt|bst|uk time|london time)$/i.test(m[7]) ? ` ${m[7].toUpperCase()}` : "";
  return `${h % 12 || 12}${min ? `:${String(min).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}${zone}`;
}

/** The time that goes with the date at [at, end): just after it, just before it, or on the next line's "Time:". */
function timeBeside(text, at, end) {
  const times = [...text.slice(Math.max(0, at - 60), end + 80).matchAll(TIME)].map((m) => ({ m, at: m.index + Math.max(0, at - 60) })).map((t) => ({ said: clock(t.m), at: t.at, end: t.at + t.m[0].length }));
  let best = null;
  for (const t of times) {
    if (!t.said) continue;
    const gap = t.at >= end ? text.slice(end, t.at) : t.end <= at ? text.slice(t.end, at) : null;
    if (gap === null || /[.!?]\s/.test(gap) || (gap.match(/\n/g) ?? []).length > 2) continue;
    if (/\n/.test(gap) && !/time|start|when/i.test(gap)) continue;
    const far = gap.length + (t.at < at ? 5 : 0);
    if (far < 45 && (!best || far < best.far)) best = { said: t.said, far };
  }
  return best?.said ?? null;
}

const DUE = /\b(by|before|until|til|no later than|not later than|deadline|expir\w*|due|clos(?:es?|ing)|complete[d]?|submit(?:ted)?|valid|cut-?off|within|respond|return)\b/i;
const HELD = /\b(on|scheduled|taking place|takes? place|booked|confirmed?|interview|held|slot|assessment (?:centre|center|day)|superday|when|date|join us|attend)\b/i;
const BOOKING = /\b(book|select|choose|pick|reserve|schedule|arrange)\b[^.\n]{0,80}\b(slot|time|date|interview|appointment|availability|place)\b/i;
// Dates that aren't yours to keep: when the job starts, when they'll reply, when you applied.
const OTHER = /\b(start(?:s|ing)? (?:date|on|in|from)|commenc\w+|(?:programme|program|internship|placement|role|insight|spring week|week)\b[^.\n]{0,40}\b(?:runs?|will run|starts?|begins?|takes? place|is from|will be held)|runs? from|graduat\w+|copyright|©|last updated|posted|published|date of birth|(?:applied|submitted|received|dated) on|application (?:of|dated|from)|registered|we(?:'ll| will| aim| hope| expect| endeavour)|hear (?:back )?from (?:us|the)|be in touch|get back to you|let you know|office (?:is|will be) closed|applications? (?:open|close)s?|privacy|policy|terms)\b/i;

/** The sentence around a point, and how much of it comes before. */
function around(text, at, end) {
  const start = Math.max(text.lastIndexOf("\n", at - 1) + 1, ...[...text.slice(0, at).matchAll(/[.!?]\s+(?=[A-Z"'(])/g)].slice(-1).map((m) => m.index + m[0].length));
  const rest = text.slice(end).search(/[.!?](?:\s|$)|\n/);
  const stop = rest < 0 ? text.length : end + rest + 1;
  return { said: text.slice(start, stop).trim(), before: text.slice(start, at), after: text.slice(end, stop), line: text.slice(0, start).trimEnd().split("\n").at(-1) ?? "" };
}

function weighDates(text, base, today, stage) {
  const found = [];
  for (const d of datesIn(text, base)) {
    const { said, before, after, line } = around(text, d.at, d.end);
    // A label on its own line above ("Deadline" / "8 January") counts as part of it.
    const lead = before.trim().length < 3 && line.length < 40 ? line : before;
    const close = lead.slice(-70);
    let score = d.sure ? 2 : 0;
    const due = DUE.test(close) || /^\s*(?:is the deadline|to complete)/i.test(after) || (d.counted && !/^(?:on|this|next)\b/i.test(text.slice(d.at)));
    const held = HELD.test(close) || HELD.test(after.slice(0, 40));
    if (due) score += 6;
    if (held) score += 4;
    if (stage === "online_test" && due) score += 3;
    if (stage === "interview" && held && !due) score += 3;
    if (/^\W*(?:deadline|expir\w+|due(?: date)?|date(?: and time)?|when|interview(?: date)?|complete by)\W*$/i.test(lead.trim())) score += 5;
    const time = timeBeside(text, d.at, d.end);
    if (time) score += stage === "interview" ? 3 : 2;
    if (OTHER.test(close) || (OTHER.test(said) && !DUE.test(close))) score -= 9;
    if (d.swapped) score -= 4;
    if (d.ms < today) score -= 12;
    if (d.ms > today + 150 * DAY) score -= 5;
    found.push({ date: iso(d.ms), time, score, counted: !!d.counted, swapped: !!d.swapped, book: due && BOOKING.test(said), due: !!due, said: said.length > 180 ? `${before.length > 90 ? "…" : ""}${text.slice(d.at - Math.min(before.length, 90), d.end + 60).trim()}…` : said });
  }
  // One for each day, the best-placed mention of it, best first.
  const days = new Map();
  for (const f of found.sort((a, b) => b.score - a.score)) if (!days.has(f.date)) days.set(f.date, f);
  return [...days.values()];
}

// ------------------------------------------------------------------ stage

const TEST = /\b(?:(?:online|psychometric|numerical|verbal|logical|inductive|deductive|aptitude|cognitive|coding|technical|situational judge?ment|game[- ]based|gamified|skills?|ability|critical thinking|immersive|behaviou?ral|personality|strengths?[- ]based|maths?|programming)(?: (?:and|&|\/) \w+)?(?: reasoning| ability)?,? (?:tests?|assessments?|exercises?|challenges?|questionnaires?|games?)|hacker ?rank|codility|codesignal|pymetrics|cappfinity|shl|watson[- ]glaser|arctic shores|sova|cut-e|testgorilla|situational judge?ment)\b|\b(?:the|your|this|an?|our) (?:tests?|assessments?)\b(?! (?:cent|day))/i;
const INTERVIEW = /\b(?:interviews?|assessment (?:centres?|centers?|days?)|super ?days?|hire ?vue)\b/i;
const INVITES = /\b(?:invit\w+|(?:pleased|delighted|happy|excited) to|would like (?:you )?to|like to (?:meet|speak)|next (?:stage|step|round)|progress(?:ed|ing)?|proceed|next up|(?:re)?schedul\w+|book|arrang\w+|confirm\w*|complete|take|sit|link to|access|your (?:upcoming |video |telephone |phone |virtual |first |final |online )*(?:interview|test|assessment)|reminder)\b/i;
const NOT_US = /\b(?:not (?:be )?(?:progress|proceed|mov|tak(?:e|ing) (?:your|you)|successful|able to (?:offer|progress|proceed|take|move))\w*|unsuccessful|not been (?:successful|selected|shortlisted)|decided (?:not to|to (?:progress|proceed|move forward|pursue)[^.\n]{0,30}other)|(?:progress|proceed|move|moving|progressing|proceeding|pursu\w+)[^.\n]{0,40}\bother (?:candidates|applicants)|application (?:has been |was |is )?(?:declined|rejected|unsuccessful)|(?:position|role|programme|vacancy) has (?:now )?been filled|unable to (?:offer you|progress|proceed|take)|will not be (?:offering|inviting)|won't be (?:progress|proceed|mov|tak|offer|invit)\w+|no longer (?:being )?consider\w*)\b/i;
const OFFER = /\b(?:(?:pleased|delighted|thrilled|excited|happy|like) to (?:be able to |formally |now )*(?:offer you|extend\b[^.\n]{0,20}\boffer|make you an offer|confirm your (?:place|offer))|offer(?:ing)? you (?:a|the) (?:place|position|role|internship|spot)|(?:letter|terms) of (?:your )?offer|offer letter|formal offer|your offer (?:of|for|to join|letter|pack)|accept (?:your|the|this) offer|secured a (?:place|spot)|you (?:have|'ve) got (?:the|a) (?:place|job|role))\b/i;
const NOT_OFFER = /\boffer(?:ing)? you (?:an? |the )?(?:\w+ ){0,3}(?:interview|opportunity|chance|slot|invitation|assessment|test|call)/i;
const RECEIVED = /\b(?:thank(?:s| you) for (?:applying|your (?:recent |online )?application|submitting|completing your application)|(?:received|receipt of) your application|application (?:has been |was |is )?(?:successfully )?(?:received|submitted|complete))\b/i;

// About tests and interviews, but not yours: a talk, a society's newsletter.
const EVENT = /\b(?:regist(?:er|ered|ration)|webinar|workshop|newsletter|unsubscribe|insight evening|careers? fair|open day|tips|rsvp)\b/i;

/** What the email says happens to the application: { id, said }, or null. `dated`: it has a date to act on. */
function stageOf(text, dated) {
  const subject = /^\s*subject:\s*(.+)$/im.exec(text)?.[1] ?? "";
  const score = { rejected: 0, offer: 0, interview: 0, online_test: 0, applied: 0 };
  const said = {};
  const give = (id, n, s) => {
    score[id] += n;
    if (!said[id] || n > said[id].n) said[id] = { n, s: s.trim() };
  };
  // "Is successful" and "if you pass" are about later; "following your online test" is about before.
  const sentences = text
    .replace(/^\s*(?:from|to|cc|date|sent|reply-to):.*$/gim, "")
    .replace(/([.!?])\s+/g, "$1\n")
    .split(/\n+/)
    .flatMap((s) => (s.length > 400 ? s.match(/[^]{1,400}(?:\s|$)|[^]{1,400}/g) : [s])) // a page pasted as one line
    .filter((s) => s.trim().length > 3);
  for (const s of [...sentences, ...(subject ? [subject, subject] : [])]) {
    const maybe = /\b(?:if|unless|should|once|when|after)\b[^.]{0,60}\b(?:you|your|success\w+|pass\w*|complet\w+|not)\b[^.]*\b(?:may|might|will|would|could|won't|cannot|we'll|you'll)\b|\b(?:may|might|could) (?:then |also )?be (?:invited|asked|required)\b|\bfailure to\b|\b(?:later|subsequent|final) stages? (?:may|will|includ)/i.test(s);
    if (NOT_US.test(s) && !/\b(?:if|unless|failure to|should) (?:you|your|we)\b|\bfailure to\b/i.test(s)) give("rejected", 10, s);
    if (maybe) continue;
    if (OFFER.test(s) && !NOT_OFFER.test(s)) give("offer", 8, s);
    if (RECEIVED.test(s)) give("applied", 4, s);
    const now = s.replace(/\b(?:following|after|thank(?:s| you) for|having|based on|further to|since|passing|completing|(?:well done|congratulations) on|as a result of|you(?:'ve| have)? (?:now )?(?:successfully )?(?:passed|completed)|performance (?:in|on|at))\b[^,.;:!]{0,90}?(?=[,.;:!]|\bwe\b|\band we\b|\bI\b|$)/gi, " ");
    const asks = INVITES.test(now);
    if (TEST.test(now)) give("online_test", asks || /\b(?:due|deadline|expir\w+|must be completed|by \d|before \d)\b/i.test(now) ? 5 : 1, s);
    // A "video interview assessment" is an interview; an online test with one mention of it isn't.
    if (INTERVIEW.test(now)) give("interview", asks ? 5 : 1, s);
  }
  const pick = (id) => ({ id, said: said[id].s.length > 180 ? `${said[id].s.slice(0, 177).trimEnd()}…` : said[id].s });
  if (score.rejected) return pick("rejected");
  if (score.offer) return pick("offer");
  const [test, interview] = [score.online_test, score.interview];
  if (Math.max(test, interview) >= 5) return pick(interview > test || (interview === test && INTERVIEW.test(subject)) ? "interview" : "online_test");
  if (score.applied) return pick("applied");
  // Only named, never asked for ("Assessment: SHL. Expires: 4 January"), but with a date to act on, and only one of the two.
  if (dated && !!test !== !!interview && !EVENT.test(text)) return pick(test ? "online_test" : "interview");
  return null;
}

// ------------------------------------------------------------------- firm

const plain = (s) => slugOf(s).split("-").filter(Boolean);
// Words at the end of a firm's name that its emails often leave off.
const TAIL = new Set(["group", "plc", "llp", "llc", "ltd", "limited", "inc", "co", "company", "international", "uk", "holdings", "partners", "management", "bank", "securities", "and", "the", "emea", "europe", "global"]);
// Test and careers systems, which send mail for the firm. Some are firms in the list too.
const SENDERS = /^(?:aon|shl|hirevue|cappfinity|korn-ferry|workday|sova|hackerrank|codility|google|microsoft|amazon|zoom|linkedin|apple|outlook)$/;

/** The firms named in the email, the likeliest first: [{ company, score }]. */
function firmsIn(text, hosts, listings, statusOf) {
  // Each word, and whether it's written as a name: "Bose", never "bose"; "Next" the shop is still a risk, so one word alone counts for little.
  const words = [...text.matchAll(/[\p{L}\p{N}&][\p{L}\p{N}&.'’-]*/gu)].flatMap((m) => plain(m[0]).map((w) => ({ w, name: /[\p{Lu}\p{N}]/u.test(m[0]), at: m.index })));
  const subject = /^\s*(?:subject|from):.*$/gim;
  const top = [...text.matchAll(subject)].map((m) => [m.index, m.index + m[0].length]);
  const names = new Map(); // how it may be written, run together -> { company, words }
  const active = new Map();
  for (const l of listings) {
    const s = statusOf(l.key);
    active.set(l.company, Math.max(active.get(l.company) ?? 0, ["applied", "online_test", "interview"].includes(s) ? 2 : s === "not_started" ? 0 : 1));
  }
  for (const company of active.keys()) {
    const full = plain(company);
    const short = [...full];
    while (short.length > 1 && TAIL.has(short.at(-1))) short.pop();
    for (const n of [full, short, ...(CALLED[slugOf(company)] ?? []).map((c) => c.split("-"))]) {
      const tight = n.join("");
      if (tight.length < 2) continue;
      const had = names.get(tight);
      if (!had || (active.get(company) > active.get(had.company))) names.set(tight, { company, exact: n === full });
    }
  }
  const score = new Map();
  const add = (company, n) => score.set(company, (score.get(company) ?? 0) + n);
  for (let i = 0; i < words.length; i++) {
    // The longest name that starts here: "Citadel Securities" before "Citadel".
    for (let n = Math.min(6, words.length - i); n > 0; n--) {
      const run = words.slice(i, i + n);
      const hit = names.get(run.map((x) => x.w).join(""));
      if (!hit || !run[0].name || !run.at(-1).name) continue;
      const atTop = top.some(([a, b]) => run[0].at >= a && run[0].at < b);
      add(hit.company, (atTop ? 5 : 1.5) + (n > 1 ? 1 : 0));
      i += n - 1;
      break;
    }
  }
  for (const host of new Set(hosts)) {
    for (const part of new Set(host.split("."))) {
      const hit = names.get(part.replace(/-/g, "")) ?? names.get(part.replace(/-?(?:careers?|jobs|recruit\w*|talent|graduates?|earlycareers)-?/g, "").replace(/-/g, ""));
      if (hit && part.length > 1) add(hit.company, 4);
    }
  }
  return [...score]
    .map(([company, s]) => ({ company, score: Math.min(s, 14) * (SENDERS.test(slugOf(company)) && !active.get(company) ? 0.15 : 1) + active.get(company) * 4 }))
    .sort((a, b) => b.score - a.score);
}

const KINDS = [[/\bspring\b/i, /spring/i], [/\bsummer\b/i, /summer/i], [/\b(?:placement|industrial|year in industry)\b/i, /placement/i], [/\boff[- ]cycle\b/i, /off-cycle/i], [/\binsight\b/i, /insight/i]];

/** A firm's programmes, the one the email is most likely about first. */
function programmesOf(listings, text, statusOf) {
  const has = new Set(plain(text));
  const rank = { applied: 8, online_test: 8, interview: 7, offer: 2, not_started: 0, rejected: -2, not_interested: -4 };
  const scored = listings.map((l) => {
    const title = displayTitle(l);
    const words = plain(title).filter((w) => w.length > 2 && !/^20\d\d$/.test(w));
    const share = words.length ? words.filter((w) => has.has(w)).length / words.length : 0;
    const kind = KINDS.reduce((n, [inText, inKind]) => n + (inText.test(text) && inKind.test(`${l.kind} ${title}`) ? 2 : 0), 0);
    return { l, score: (rank[statusOf(l.key)] ?? 0) + share * 6 + kind + (l.active ? 1 : 0) };
  });
  return scored.sort((a, b) => b.score - a.score).map((s) => s.l);
}

// -------------------------------------------------------------- the email

const PROVIDERS = [["HireVue", /hire ?vue/i], ["SHL", /\bshl\b/i], ["Cappfinity", /cappfinity/i], ["Watson Glaser", /watson[- ]glaser/i], ["Arctic Shores", /arctic ?shores/i], ["Sova", /\bsova\b/i], ["HackerRank", /hacker ?rank/i], ["Codility", /codility/i], ["CodeSignal", /codesignal/i], ["Pymetrics", /pymetrics/i], ["Aon", /\baon\b|cut-e/i], ["Korn Ferry", /korn ?ferry/i], ["TestGorilla", /testgorilla/i]];

/** The day the email was sent, from its own "Date:" or "Sent:" line or the line a mail app puts under the subject; else today. */
function sentOn(text, today) {
  const lines = text.split("\n");
  const past = (l) => datesIn(l, today).some((x) => x.sure && x.ms <= today + DAY);
  const head = lines.find((l) => /^\s*(?:date|sent|received):/i.test(l) && past(l)) ?? lines.slice(0, 8).find((l) => l.length < 70 && /\d{1,2}:\d{2}/.test(l) && /\b\d{1,2}\b/.test(l) && !/[a-z]{3,}(?: [a-z]{3,}){2}/.test(l) && !DUE.test(l));
  const d = head && datesIn(head, today).find((x) => x.sure);
  return d && d.ms <= today + DAY && d.ms > today - 120 * DAY ? { ms: d.ms, line: head } : { ms: today, line: null };
}

/**
 * Reads an email. `progress` is what the tracker has, by listing.
 * Returns null when there's nothing to go on, else
 * { listings: the firm's programmes, likeliest first (none if no firm was found),
 *   company, stage: { id, said } | null,
 *   dates: [{ date, time, said, counted, book }] best first, only those worth offering,
 *   note: a line for the notes, or "" , from: "email" | "today" what "within 5 days" was counted from }
 */
export function readInvite(raw, { listings, progress = {}, now = new Date() }) {
  const { text: whole, hosts } = tidy(raw);
  const text = newest(whole);
  if (text.trim().length < 12) return null;
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const statusOf = (key) => progress[key]?.status ?? "not_started";

  const sent = sentOn(text, today);
  // The email's own heading line isn't a date to keep ("Date: Tuesday 12 January" for an interview is).
  const body = text.replace(sent.line ?? "\0", "");
  const stage = stageOf(text, weighDates(body, sent.ms, today, null).some((d) => d.score >= 6));
  const dated = !["rejected", "offer", "applied"].includes(stage?.id);
  const dates = dated ? weighDates(body, sent.ms, today, stage?.id).filter((d) => d.score >= 5).slice(0, 3) : [];
  const firm = firmsIn(text, hosts, listings, statusOf)[0] ?? null;
  const mine = firm ? programmesOf(listings.filter((l) => l.company === firm.company), body, statusOf) : [];
  const provider = PROVIDERS.find(([, p]) => p.test(text) || hosts.some((h) => p.test(h)))?.[0] ?? null;
  if (!firm && !stage && !dates.length) return null;
  return { company: firm?.company ?? null, listings: mine, stage, dates, provider, centre: /\bassessment (?:centre|center|day)\b|\bsuper ?day\b/i.test(stage?.said ?? ""), from: sent.line ? "email" : "today" };
}

/** A line for the application's notes: what the date box can't hold. "HireVue interview, at 10am", "Test by 11:59pm", or "". */
export function noteFor({ provider, centre }, stage, date) {
  if (!["online_test", "interview"].includes(stage)) return "";
  const kind = stage === "online_test" ? "test" : "interview";
  const what = centre && stage === "interview" ? "Assessment centre" : provider ? `${provider} ${kind}` : "";
  const when = date?.book ? "book a slot by this date" : date?.time ? `${date.due ? "by" : "at"} ${date.time}` : "";
  // "By 11:59pm" alone says little a month later.
  const line = date?.time && !what && !date.book ? `${kind} ${when}` : [what, when].filter(Boolean).join(", ");
  return line && line.charAt(0).toUpperCase() + line.slice(1);
}
