// No external assets or tracking requests in private access emails (so the
// wordmark is text, not the site's image). A replacement link invalidates the
// previous one. An ordinary sign-in does not. The look is every email's
// (src/email-kit.js).
import { C, esc, layout, link } from "./email-kit.js";

const PRIVACY = "Anyone with this link can see and change your tracker. Please don’t forward it.";
const SIGNED_UP = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "Europe/London" });

export function linkEmail(link_, name, { replacement = false } = {}) {
  return accessEmail(link_, name, {
    subject: replacement ? "Your new tracker link" : "Your Ahmad's Trackr link",
    label: replacement ? "New link" : "Sign in",
    heading: replacement ? "Your new tracker link" : "Sign in to your tracker",
    preheader: replacement ? "Use this link instead of your previous one." : "Open your applications and check your upcoming deadlines. No password needed.",
    intro: replacement
      ? "Your old link has stopped working. Your applications, statuses and notes are still there."
      : "Here’s your private link. Open it once to confirm your email address. New to Trackr? Your morning updates start tomorrow.",
    help: "If you didn’t request this email, you can ignore it. For help, reply to this email.",
  });
}

/** The one reminder for someone who signed up (`at`, ISO) and never opened their link (src/update-email.js sends it). */
export function finishEmail(link_, name, at) {
  const day = at && !Number.isNaN(Date.parse(at)) ? ` on ${SIGNED_UP.format(new Date(at))}` : "";
  return accessEmail(link_, name, {
    subject: "Your tracker is ready: here’s your link",
    label: "Finish signing up",
    heading: "Your tracker is ready",
    preheader: "You signed up but haven’t opened your link yet. Here it is again.",
    intro: `You signed up${day} but haven’t opened your link yet, so here it is again. Open it once to confirm this is your email address.`,
    more: "Ahmad’s Trackr is a free list of UK spring weeks, internships and placements. It keeps your applications in one place and can email you before they close.",
    help: "Didn’t sign up, or changed your mind? Ignore this email. It’s the only reminder we’ll send. For help, reply to it.",
  });
}

function accessEmail(link_, name, { subject, label, heading, preheader, intro, more = null, help }) {
  const hello = name ? `Hi ${name},` : "Hi,";
  const body = `${more ? `<tr><td class="t-pad" style="padding:24px 2px 0;"><p class="t-ink" style="margin:0;font-size:15px;line-height:23px;color:${C.ink};">${esc(more)}</p></td></tr>
` : ""}<tr><td class="t-pad" style="padding:24px 2px 0;">
<p class="t-muted" style="margin:0;font-size:14px;line-height:21px;color:${C.muted};">If the button doesn’t work, copy this link into your browser:</p>
<p style="margin:6px 0 0;font-size:14px;line-height:21px;word-break:break-all;overflow-wrap:anywhere;">${link(link_, link_, { underline: true })}</p>
</td></tr>
<tr><td class="t-pad" style="padding:28px 2px 0;">
<div class="t-muted t-hair" style="padding:14px 16px;border:1px solid ${C.border};border-radius:12px;font-size:14px;line-height:21px;color:${C.muted};"><strong class="t-ink" style="color:${C.ink};">Keep this link private.</strong> ${esc(PRIVACY)}</div>
</td></tr>
`;
  return {
    subject,
    text: [hello, intro, link_, ...(more ? [more] : []), PRIVACY, help].join("\n\n") + "\n",
    html: layout({
      title: heading,
      preheader,
      masthead: { label, headline: heading, lede: `${esc(hello.replace(/,$/, "."))} ${esc(intro)}`, button: [link_, "Open your tracker"] },
      body,
      footer: [esc(help)],
    }),
  };
}
