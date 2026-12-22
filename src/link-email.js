// No external assets or tracking requests in private access emails (so the
// wordmark is text, not the site's image). A replacement link invalidates the
// previous one. An ordinary sign-in does not. The look is every email's
// (src/email-kit.js).
import { C, esc, layout, link } from "./email-kit.js";

export function linkEmail(link_, name, { replacement = false } = {}) {
  const hello = name ? `Hi ${name},` : "Hi,";
  const heading = replacement ? "Your new tracker link" : "Sign in to your tracker";
  const intro = replacement
    ? "Your old link has stopped working. Your applications, statuses and notes are still there."
    : "Here’s your private link. Open it once to confirm your email address. New to Trackr? Your morning updates start tomorrow.";
  const privacy = "Anyone with this link can see and change your tracker. Please don’t forward it.";
  const help = "If you didn’t request this email, you can ignore it. For help, reply to this email.";
  const body = `<tr><td class="t-pad" style="padding:24px 2px 0;">
<p class="t-muted" style="margin:0;font-size:14px;line-height:21px;color:${C.muted};">If the button doesn’t work, copy this link into your browser:</p>
<p style="margin:6px 0 0;font-size:14px;line-height:21px;word-break:break-all;overflow-wrap:anywhere;">${link(link_, link_, { underline: true })}</p>
</td></tr>
<tr><td class="t-pad" style="padding:28px 2px 0;">
<div class="t-muted t-hair" style="padding:14px 16px;border:1px solid ${C.border};border-radius:12px;font-size:14px;line-height:21px;color:${C.muted};"><strong class="t-ink" style="color:${C.ink};">Keep this link private.</strong> ${esc(privacy)}</div>
</td></tr>
`;
  return {
    subject: replacement ? "Your new tracker link" : "Your Ahmad's Trackr link",
    text: [hello, intro, link_, privacy, help].join("\n\n") + "\n",
    html: layout({
      title: heading,
      preheader: replacement ? "Use this link instead of your previous one." : "Open your applications and check your upcoming deadlines. No password needed.",
      masthead: { label: replacement ? "New link" : "Sign in", headline: heading, lede: `${esc(hello.replace(/,$/, "."))} ${esc(intro)}`, button: [link_, "Open your tracker"] },
      body,
      footer: [esc(help)],
    }),
  };
}
