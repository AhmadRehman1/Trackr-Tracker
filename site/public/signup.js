// The sign-up page (/signup), which is also the sign-in page (/signin):
// either way you enter your email and we send your private link. New
// addresses get a tracker; known ones get their own link again.
(() => {
  const $ = (id) => document.getElementById(id);
  const signIn = location.pathname.replace(/\/+$/, "") === "/signin";

  if (signIn) {
    document.title = "Sign in: Ahmad's Trackr";
    $("signup-kicker").textContent = "Sign in";
    $("page-title").textContent = "Sign in";
    $("signup-lede").textContent = "Enter the email you signed up with and we'll send your private link again. There's no password.";
    $("signup-name").hidden = true;
    $("signup-button").textContent = "Email me my link";
    $("signup-note").textContent = "We'll send your private link to this address.";
    // Already signed up: no pitch, no terms to agree to.
    document.querySelector(".signup-side").hidden = true;
    document.querySelector(".signup-legal").hidden = true;
    document.querySelector(".signup").classList.add("single");
    $("signup-switch").replaceChildren("New here? ", Object.assign(document.createElement("a"), { href: "/signup", textContent: "Get started" }));
  }

  try {
    if (localStorage.getItem("tracker-token")) $("signup-have").hidden = false;
  } catch {
    // storage blocked: nothing to show
  }

  const form = $("signup-form");
  const note = $("signup-note");
  const say = (text, tone = "") => {
    note.textContent = text;
    note.className = `join-note ${tone}`.trim();
  };
  const sent = $("signup-sent");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = $("signup-email").value.trim();
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      say(email ? "That email address doesn't look right. Check it and try again." : "Enter your email address.", "error");
      $("signup-email").focus();
      return;
    }
    const button = $("signup-button");
    button.disabled = true;
    say("Sending…");
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, name: (!signIn && $("signup-name").value.trim()) || undefined, website: $("signup-website").value }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        say(data.error ?? "Couldn't send that. Try again in a minute.", "error");
        return;
      }
      // Done: the form gives way to what happens next.
      $("signup-sent-text").textContent = data.repeat
        ? data.message
        : `We've emailed a link to ${email.toLowerCase()}. It can take a minute, so check spam too. Open it to confirm it's you: that starts your morning emails.`;
      form.hidden = true;
      note.hidden = true;
      sent.hidden = false;
      sent.focus();
    } catch {
      say("Couldn't send that: check your connection and try again.", "error");
    } finally {
      button.disabled = false;
    }
  });

  $("signup-again").addEventListener("click", () => {
    sent.hidden = true;
    form.hidden = false;
    note.hidden = false;
    say(signIn ? "We'll send your private link to this address." : "No password. We email you a private link.");
    $("signup-email").select();
    $("signup-email").focus();
  });
})();
