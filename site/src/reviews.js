import { esc } from "./seo.js";

// Reviews (/reviews): what a review may hold, and the page's HTML, drawn by
// the Worker inside faq.html's header, closing band and footer (inTemplate),
// like the firm pages.

export const LIMITS = { name: 40, context: 80, message: 600, highlight: 120 };

const clean = (value, max) => (typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, max) : "");

/** { name, context, message, highlight } tidied, or an error message to show. */
export function reviewInput(input = {}) {
  const raw = typeof input.message === "string" ? input.message.trim() : "";
  if (raw.length > LIMITS.message) return { error: `Reviews can be up to ${LIMITS.message} characters` };
  const review = {
    name: clean(input.name, LIMITS.name),
    context: clean(input.context, LIMITS.context),
    message: clean(input.message, LIMITS.message),
    highlight: clean(input.highlight, LIMITS.highlight),
  };
  if (!review.name) return { error: "Add your name or initials" };
  if (review.message.length < 10) return { error: "Write a sentence or two about how it went" };
  // Only a phrase that's really in the message is underlined.
  if (review.highlight && !review.message.toLowerCase().includes(review.highlight.toLowerCase())) review.highlight = "";
  return { review };
}

/** "Tomlin" -> "T", "Sam Lee" -> "SL". */
export function initials(name) {
  const words = String(name ?? "").match(/[\p{L}\p{N}]+/gu) ?? [];
  return words.slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";
}

/** The message as HTML, with the highlighted phrase (its first appearance) underlined. */
export function messageHtml(message, highlight = "") {
  const at = highlight ? message.toLowerCase().indexOf(highlight.toLowerCase()) : -1;
  if (at < 0) return esc(message);
  const end = at + highlight.length;
  return `${esc(message.slice(0, at))}<mark class="review-mark">${esc(message.slice(at, end))}</mark>${esc(message.slice(end))}`;
}

function card(r) {
  return `<li class="review-card">
  <div class="review-who"><span class="review-initials" aria-hidden="true">${esc(initials(r.name))}</span><p><strong>${esc(r.name)}</strong>${r.context ? `<span>${esc(r.context)}</span>` : ""}</p></div>
  <p class="review-text">${messageHtml(r.message, r.highlight)}</p>
</li>`;
}

function form() {
  const field = (id, label, input, hint = "") =>
    `<div class="review-field"><label for="${id}">${label}</label>${hint ? `<p class="hint" id="${id}-hint">${hint}</p>` : ""}${input}</div>`;
  return `<form class="review-form" id="review-form" novalidate hidden>
  <h2 class="section-title" id="review-form-title">Leave a review</h2>
  <p class="section-lede">How did the tracker help with your applications? Reviews appear once Ahmad has read them.</p>
  ${field("review-name", "Your name or initials", `<input id="review-name" name="name" autocomplete="given-name" maxlength="${LIMITS.name}" required>`)}
  ${field("review-context", "Where you’re at (optional)", `<input id="review-context" name="context" maxlength="${LIMITS.context}" aria-describedby="review-context-hint" placeholder="Second year at Bristol">`, "Your university, or the offer you got. Shown under your name.")}
  ${field("review-message", "Your review", `<textarea id="review-message" name="message" rows="5" maxlength="${LIMITS.message}" required></textarea>`)}
  ${field("review-email", "Email (optional)", `<input id="review-email" name="email" type="email" autocomplete="email" aria-describedby="review-email-hint" placeholder="you@uni.ac.uk">`, "Never shown. Only so Ahmad can reply.")}
  <div class="review-trap" aria-hidden="true"><label for="review-website">Website</label><input id="review-website" name="website" tabindex="-1" autocomplete="off"></div>
  <label class="review-consent"><input type="checkbox" name="consent" id="review-consent" required> Ahmad’s Trackr can show this review on the site</label>
  <p class="review-status" id="review-status" role="status" aria-live="polite"></p>
  <p class="button-row"><button type="submit" class="button">Send my review</button> <button type="button" class="button quiet" data-review-close>Cancel</button></p>
</form>`;
}

/** The page's content: heading, "Leave a review", the form (opened by reviews.js) and the reviews. */
export function reviewsBody(reviews) {
  const list = reviews.length
    ? `<ul class="review-wall">\n${reviews.map(card).join("\n")}\n</ul>`
    : `<div class="empty empty-start review-empty">
  <h2 class="section-title">No reviews yet</h2>
  <p>Used the tracker for an application? Tell other students how it went.</p>
  <button type="button" class="button" data-review-open>Leave a review</button>
</div>`;
  return `<section class="page-head reviews-head" aria-labelledby="page-title">
  <div>
    <p class="kicker">Reviews</p>
    <h1 id="page-title">From the students using it.</h1>
    <p class="lede">Messages from students who used the tracker for their applications, shared with their permission.</p>
  </div>
  ${reviews.length ? `<button type="button" class="button quiet" data-review-open aria-controls="review-form" aria-expanded="false">Leave a review</button>` : ""}
</section>
${form()}
${list}`;
}
