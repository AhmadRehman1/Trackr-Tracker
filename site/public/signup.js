// The sign-up page (/signup), which is also the sign-in page (/signin):
// either way you enter your email and we send your private link. New
// addresses get a tracker; known ones get their own link again.
(() => {
  const $ = (id) => document.getElementById(id);
  // The note under the button, as the page has it (who the email is from), for "Use a different email".
  // (vt.js keeps it there if it's showing that the page is still loading.)
  const SIGN_UP_NOTE = ($("signup-note").dataset.was ?? $("signup-note").textContent).trim();
  const SIGN_IN_NOTE = SIGN_UP_NOTE.replace(/^No password\. We email you a private link/, "We’ll send your private link to this address,");
  const signIn = location.pathname.replace(/\/+$/, "") === "/signin";

  if (signIn) {
    document.title = "Sign in: Ahmad's Trackr";
    $("signup-kicker").textContent = "Sign in";
    $("page-title").textContent = "Sign in";
    $("signup-lede").textContent = "Enter the email you signed up with and we'll send your private link again. There's no password.";
    $("signup-button").textContent = "Email me my link";
    $("signup-note").textContent = SIGN_IN_NOTE;
    // Already signed up: no pitch, no terms to agree to.
    document.querySelector(".signup-side").hidden = true;
    document.querySelector(".signup-points").hidden = true;
    document.querySelector(".signup-legal").hidden = true;
    document.querySelector(".signup").classList.add("single");
    $("signup-switch").replaceChildren("New here? ", Object.assign(document.createElement("a"), { href: "/signup", textContent: "Get started" }));
  }

  // From "Tell me when it opens" or a reminder button: the link we email follows that programme.
  const query = new URLSearchParams(location.search);
  const follow = query.get("follow") || "";
  if (follow) {
    const closes = query.get("closes");
    const what = closes === "1" ? "remind you before this programme closes" : closes === "date" ? "remind you if this programme gets a closing date" : "email you the day this programme opens, or the next morning";
    $("signup-lede").textContent = signIn
      ? `Enter the email you signed up with. Open the link we send, and we’ll ${what}.`
      : `Enter your email and we’ll send your private link. Open it, and we’ll ${what}.`;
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
    if (tone !== "error") invalid(false);
  };
  // While the email is wrong, the field says so and points to the note that explains why.
  const field = $("signup-email");
  const HINT = field.getAttribute("aria-describedby");
  const invalid = (on) => {
    if (on) {
      field.setAttribute("aria-invalid", "true");
      field.setAttribute("aria-describedby", `${HINT} signup-note`);
    } else {
      field.removeAttribute("aria-invalid");
      field.setAttribute("aria-describedby", HINT);
    }
  };
  field.addEventListener("input", () => invalid(false));
  const sent = $("signup-sent");

  // Asking again only sends once the last email is two minutes old (see LOGIN_PER_EMAIL_MINUTES in the worker).
  const RESEND_AFTER = 120;
  const resend = $("signup-resend");
  const resendNote = $("signup-resend-note");
  let lastEmail = "";
  let timer = null;
  // From a deadline, not by counting ticks: phones pause timers while you're in your email app.
  const countdown = () => {
    clearInterval(timer);
    const until = Date.now() + RESEND_AFTER * 1000;
    resend.disabled = true;
    const tick = () => {
      const left = Math.ceil((until - Date.now()) / 1000);
      if (left > 0) {
        resendNote.textContent = `You can send it again in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}.`;
        return;
      }
      clearInterval(timer);
      resendNote.textContent = "";
      resend.disabled = false;
    };
    tick();
    timer = setInterval(tick, 1000);
  };

  // Where this sign-up came from, for the owner's stats (see site/app/src/lib/arrival.js):
  // the code /carry.js saved on the device from the first page with one (within 30 days;
  // the first code wins), else the one on this page's address; the site from what the
  // link to this page carried (?site) or this page's own referrer, else the saved one.
  const arrival = () => {
    const q = new URLSearchParams(location.search);
    let saved = { ref: "", site: "" };
    try {
      saved = globalThis.trackrSaved?.() ?? saved;
    } catch {
      // storage blocked: only the address counts
    }
    let site = q.get("site") || "";
    try {
      const r = new URL(document.referrer);
      if (r.hostname !== location.hostname) site = r.hostname.replace(/^www\./, "");
    } catch {
      // No referrer: typed in, a bookmark, or an app that doesn't pass one on.
    }
    return { ref: saved.ref || q.get("ref") || q.get("utm_source") || "", site: site || saved.site, page: q.get("from") || location.pathname };
  };

  const request = (email) =>
    fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, trap: $("signup-trap").value, from: arrival(), follow: follow || undefined }),
    }).then(async (res) => ({ ok: res.ok, data: await res.json().catch(() => ({})) }));

  // "Did you mean …@gmail.com?" (/email-typo.js): asked once per address; sent as typed if it's sent again.
  let askedAbout = "";
  const suggestion = async (email) => {
    try {
      return (await import("/email-typo.js")).suggestEmail(email);
    } catch {
      return null; // offline or blocked: send what was typed
    }
  };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = $("signup-email").value.trim();
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      say(email ? "That email address doesn't look right. Check it and try again." : "Enter your email address.", "error");
      invalid(true);
      $("signup-email").focus();
      return;
    }
    const meant = email === askedAbout ? null : await suggestion(email);
    if (meant) {
      askedAbout = email;
      const use = Object.assign(document.createElement("button"), { type: "button", className: "link-button", textContent: `Send to ${meant}` });
      use.addEventListener("click", () => {
        $("signup-email").value = meant;
        form.requestSubmit();
      });
      note.className = "join-note error";
      note.replaceChildren(`Did you mean ${meant}? `, use, ` Or send it again to use ${email} as it is.`);
      use.focus();
      return;
    }
    const button = $("signup-button");
    button.disabled = true;
    say("Sending…");
    try {
      const { ok, data } = await request(email);
      if (!ok) {
        say(data.error ?? "Couldn't send that. Try again in a minute.", "error");
        return;
      }
      // Done: the form gives way to what happens next.
      lastEmail = email;
      $("signup-sent-text").textContent = data.repeat
        ? data.message
        : `We’ve emailed a link to ${email.toLowerCase()}. It usually arrives within a minute. Open it to confirm it’s you, then choose what we email you about.`;
      // University inboxes are the usual reason it's slow or missing.
      $("signup-uni-tip").hidden = !/\.(ac\.uk|edu)$/i.test(email);
      form.hidden = true;
      note.hidden = true;
      $("signup-proof").hidden = true;
      sent.hidden = false;
      sent.focus();
      countdown();
    } catch {
      say("Couldn't send that: check your connection and try again.", "error");
    } finally {
      button.disabled = false;
    }
  });

  resend.addEventListener("click", async () => {
    resend.disabled = true;
    resendNote.textContent = "Sending…";
    try {
      const { ok, data } = await request(lastEmail);
      resendNote.textContent = ok
        ? data.repeat
          ? data.message
          : "Sent again. If it still isn't there in a few minutes, try a personal email address."
        : (data.error ?? "Couldn't send that. Try again in a minute.");
      if (ok && !data.repeat) setTimeout(countdown, 4000);
      else resend.disabled = false;
    } catch {
      resendNote.textContent = "Couldn't send that: check your connection and try again.";
      resend.disabled = false;
    }
  });

  $("signup-again").addEventListener("click", () => {
    clearInterval(timer);
    sent.hidden = true;
    form.hidden = false;
    note.hidden = false;
    $("signup-proof").hidden = false;
    say(signIn ? SIGN_IN_NOTE : SIGN_UP_NOTE);
    $("signup-email").select();
    $("signup-email").focus();
  });

  // Ready. A press made before this script arrived was held (vt.js): sent now, as if just pressed.
  const pressed = "pressed" in form.dataset;
  delete form.dataset.waits;
  delete form.dataset.pressed;
  if (pressed) $("signup-button").click();
})();
