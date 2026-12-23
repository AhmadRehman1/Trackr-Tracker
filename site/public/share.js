// The Share buttons on the firm pages: the phone's own share sheet where
// there is one (WhatsApp, Messages...), otherwise the link is copied. The
// buttons stay hidden without JavaScript, since they'd do nothing.
for (const button of document.querySelectorAll("[data-share]")) {
  button.hidden = false;
  const label = button.querySelector(".share-said");
  button.addEventListener("click", async () => {
    const url = new URL(button.dataset.share, location.origin).toString();
    const title = button.dataset.shareTitle;
    const when = button.dataset.shareWhen;
    const text = `${title}${when ? ` (${when[0].toLowerCase()}${when.slice(1)})` : ""}. Found on Ahmad’s Trackr:`;
    try {
      if (navigator.share) return await navigator.share({ title, text, url });
      await navigator.clipboard.writeText(`${text} ${url}`);
      label.textContent = "Link copied";
      button.classList.add("is-said");
      setTimeout(() => {
        label.textContent = "Share";
        button.classList.remove("is-said");
      }, 2000);
    } catch {
      // Closed the share sheet, or copying isn't allowed: nothing to do.
    }
  });
}

// "Tell me when it opens" and the reminder buttons on the firm pages
// (the words as in site/app/src/lib/follow.js). Without a tracker on this
// device it's a link to sign up, which follows the programme once the
// emailed link is opened. With one, it follows (or stops following) straight
// away, with this device's private link, like the button in the tracker.
{
  let token = null;
  try {
    token = localStorage.getItem("tracker-token");
  } catch {
    // storage blocked: a visitor, as far as this page can tell
  }
  if (token) {
    // The programme someone was sent is on its firm's page twice: both of its buttons change together.
    const buttons = [];
    // Whether they get emails at all: not known until the server says, and nothing's promised before then.
    let emails = null;
    const WORDS = {
      opens: ["Tell me when it opens", "We’ll email you when it opens"],
      closes: ["Remind me before it closes", "We’ll remind you before it closes"],
      date: ["Remind me if it gets a closing date", "We’ll remind you if it gets a closing date"],
    };
    const paint = ({ button, label, kind }, on) => {
      button.setAttribute("aria-pressed", String(on));
      if (!on) label.textContent = WORDS[kind][0];
      else if (emails === null) label.textContent = "Following";
      else if (!emails) label.textContent = "Following, but your emails are off";
      else label.textContent = WORDS[kind][1];
    };
    for (const link of document.querySelectorAll("a[data-follow]")) {
      const key = link.dataset.follow;
      const button = document.createElement("button");
      button.type = "button";
      button.className = link.className;
      const label = document.createElement("span");
      const it = { key, button, label, kind: link.dataset.closes === "date" ? "date" : "closes" in link.dataset ? "closes" : "opens" };
      paint(it, false);
      button.append(label, ...[...link.querySelectorAll(".visually-hidden")].map((n) => n.cloneNode(true)));
      link.replaceWith(button);
      buttons.push(it);
      button.addEventListener("click", async () => {
        const on = button.getAttribute("aria-pressed") !== "true";
        try {
          const res = await fetch(`/api/progress/${encodeURIComponent(key)}`, {
            method: "PUT",
            headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
            body: JSON.stringify({ follow: on }),
          });
          // An old link on this device: sign in again, and it follows once the new link is opened.
          if (res.status === 401) return location.assign(`/signin?follow=${encodeURIComponent(key)}${{ closes: "&closes=1", date: "&closes=date" }[it.kind] ?? ""}`);
          if (!res.ok) throw new Error(String(res.status));
          for (const b of buttons) if (b.key === key) paint(b, on);
        } catch {
          label.textContent = "Couldn’t save: try again";
        }
      });
    }
    // Show what's already followed (a short list of keys, not the whole tracker).
    if (buttons.length > 0) {
      fetch("/api/me/follows", { headers: { Authorization: `Bearer ${token}` } })
        .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
        .then(({ follows, emailsOff }) => {
          emails = !emailsOff;
          for (const it of buttons) if (follows.includes(it.key) || it.button.getAttribute("aria-pressed") === "true") paint(it, true);
        })
        .catch(() => {});
    }
  }
}
