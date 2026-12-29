import { awaitsDate, daysUntil, describeWhen, isOver, notOpenYet } from "./dates.js";

/**
 * What following a listing brings now: "opens" (an email at 6pm the day it
 * opens, or the next morning), "closes" (reminders before its closing date), or null. "closes"
 * needs two days or more left, as its last reminder goes at 6pm the evening
 * before. "date": it's open with no closing date yet, and the same reminders
 * come if one is found. "following": they follow it and there's nothing to
 * promise (it closes tomorrow, or is rolling), but they can still turn it off.
 * site/src/firms.js offers the same on the firm pages.
 */
export function followKind(l, progress) {
  const status = progress?.status ?? "not_started";
  if (!l.active || isOver(l) || ["not_interested", "rejected"].includes(status)) return null;
  if (notOpenYet(l)) return "opens";
  // Marked as anything, the reminders stop.
  if (status !== "not_started") return null;
  if (l.deadline && daysUntil(l.deadline) >= 2) return "closes";
  if (awaitsDate(l)) return "date";
  return progress?.follow ? "following" : null;
}

/** The button's words. `emailsOff`: they get no emails, so it doesn't promise one. */
export function followLabel(kind, on, emailsOff) {
  if (!on) return { closes: "Remind me before it closes", date: "Remind me if it gets a closing date" }[kind] ?? "Tell me when it opens";
  if (emailsOff) return "Following, but your emails are off";
  return { opens: "We’ll email you when it opens", closes: "We’ll remind you before it closes", date: "We’ll remind you if it gets a closing date" }[kind] ?? "Following";
}

/** What's said once it's turned on or off. */
export function followSaid(l, kind, on, emailsOff) {
  if (!on) return { opens: `No email when ${l.company} opens, then.`, closes: `No reminder before ${l.company} closes, then.`, date: `No reminder about ${l.company}, then.` }[kind] ?? `You’ve stopped following ${l.company}.`;
  if (emailsOff && kind) return `You’re following ${l.company}, but your emails are off. Turn them on in Settings to hear from us.`;
  if (kind === "opens") return `We’ll email you the day ${l.company} opens, or the next morning.`;
  if (kind === "closes") return `We’ll remind you before ${l.company} closes. Mark it as applied and we’ll stop.`;
  if (kind === "date") return `If ${l.company} gives a closing date in time, we’ll remind you before it. Some close without one, so don’t wait.`;
  return `You’re following ${l.company}. ${l.deadline ? describeWhen(l).label : "It’s open now"}.`;
}
