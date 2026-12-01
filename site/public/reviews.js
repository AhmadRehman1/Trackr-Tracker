// /reviews: "Leave a review" opens the form, and the form sends the review
// to /api/reviews (the site's CSP blocks plain form posts, so it's sent from here).
(() => {
  const form = document.getElementById("review-form");
  if (!form) return;
  const status = document.getElementById("review-status");
  const openers = [...document.querySelectorAll("[data-review-open]")];
  const say = (text, error = false) => {
    status.textContent = text;
    status.classList.toggle("error", error);
  };
  const show = (open) => {
    form.hidden = !open;
    for (const b of openers) b.setAttribute("aria-expanded", String(open));
    if (open) {
      form.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      form.querySelector("input")?.focus({ preventScroll: true });
    }
  };
  for (const b of openers) b.addEventListener("click", () => show(form.hidden));
  form.querySelector("[data-review-close]")?.addEventListener("click", () => {
    show(false);
    openers[0]?.focus();
  });
  if (location.hash === "#leave") show(true);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    data.consent = form.elements.consent.checked;
    if (!String(data.name ?? "").trim()) return say("Add your name or initials.", true), form.elements.name.focus();
    if (String(data.message ?? "").trim().length < 10) return say("Write a sentence or two about how it went.", true), form.elements.message.focus();
    if (!data.consent) return say("Tick the box to say your review can be shown on the site.", true), form.elements.consent.focus();
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    say("Sending…");
    try {
      const res = await fetch("/api/reviews", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || "Couldn’t send your review. Try again.");
      form.reset();
      for (const el of form.querySelectorAll(".review-field, .review-consent, .button-row")) el.hidden = true;
      say(out.message || "Thanks! Your review will appear once Ahmad has read it.");
    } catch (err) {
      say(err instanceof TypeError ? "Couldn’t send your review: check your connection and try again." : err.message, true);
    } finally {
      button.disabled = false;
    }
  });
})();
