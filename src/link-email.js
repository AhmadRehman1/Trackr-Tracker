// No external assets or tracking requests in private access emails.
// A replacement link invalidates the previous one. An ordinary sign-in does not.
const font = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function linkEmail(link, name, { replacement = false } = {}) {
  const hello = name ? `Hi ${name},` : "Hi,";
  const heading = replacement ? "Your new tracker link" : "Sign in to your tracker";
  const intro = replacement
    ? "Your old link has stopped working. Your applications, statuses and notes are still there."
    : "Here’s your private link. Open it once to confirm your email address. New to Trackr? Your morning updates start tomorrow.";
  const privacy = "Anyone with this link can see and change your tracker. Please don’t forward it.";
  const help = "If you didn’t request this email, you can ignore it. For help, reply to this email.";
  const href = esc(link);
  return {
    subject: replacement ? "Your new tracker link" : "Your Ahmad's Trackr link",
    text: [hello, intro, link, privacy, help].join("\n\n") + "\n",
    html: `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${heading}</title></head>
<body style="margin:0;padding:0;background:#fafaf8;">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${replacement ? "Use this link instead of your previous one." : "Open your applications and check your upcoming deadlines. No password needed."}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#fafaf8">
<tr><td align="center" style="padding:28px 12px;">
<!--[if mso]><table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;table-layout:fixed;border-collapse:separate;">
<tr><td align="left" style="padding:0 2px 16px;border-bottom:2px solid #14161a;font:700 23px/30px Georgia,'Times New Roman',serif;color:#14161a;">Ahmad's <s style="color:#1e3a8a;font-style:italic;">Trackr</s></td></tr>
<tr><td style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
<tr><td align="left" bgcolor="#fffffe" style="padding:28px 24px;border:1px solid #e6e6e1;border-radius:10px;font-family:${font};font-size:16px;line-height:24px;color:#14161a;overflow-wrap:anywhere;">
<h1 style="margin:0 0 18px;font-size:30px;line-height:34px;font-weight:700;letter-spacing:-1.2px;color:#14161a;">${heading}</h1>
<p style="margin:0 0 6px;">${esc(hello)}</p>
<p style="margin:0 0 20px;">${intro}</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td bgcolor="#1e3a8a" style="border-radius:6px;mso-padding-alt:14px 22px;"><a href="${href}" style="display:inline-block;padding:14px 22px;font-family:${font};font-size:16px;line-height:20px;font-weight:bold;color:#fffffe;text-decoration:none;">Open your tracker</a></td>
</tr></table>
<p style="margin:20px 0 6px;font-size:14px;line-height:21px;color:#5d616b;">If the button doesn’t work, copy this link into your browser.</p>
<a href="${href}" style="font-size:14px;line-height:21px;word-break:break-all;overflow-wrap:anywhere;color:#1e3a8a;text-decoration:underline;">${href}</a>
<p style="margin:22px 0 0;padding-top:16px;border-top:1px solid #e6e6e1;font-size:14px;line-height:21px;color:#5d616b;"><strong style="color:#14161a;">Keep this link private.</strong> ${privacy}</p>
</td></tr>
<tr><td align="left" style="padding:16px 4px 0;font-family:${font};font-size:13px;line-height:20px;color:#5d616b;">${help}</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body></html>`,
  };
}
