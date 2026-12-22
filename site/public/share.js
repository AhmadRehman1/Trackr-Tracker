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

// "Tell me when it opens" on the firm pages. Without a tracker on this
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
    const buttons = new Map();
    for (const link of document.querySelectorAll("a[data-follow]")) {
      const key = link.dataset.follow;
      const button = document.createElement("button");
      button.type = "button";
      button.className = link.className;
      button.setAttribute("aria-pressed", "false");
      const label = document.createElement("span");
      label.textContent = "Tell me when it opens";
      button.append(label, ...[...link.querySelectorAll(".visually-hidden")].map((n) => n.cloneNode(true)));
      link.replaceWith(button);
      buttons.set(key, { button, label });
      button.addEventListener("click", async () => {
        const on = button.getAttribute("aria-pressed") !== "true";
        try {
          const res = await fetch(`/api/progress/${encodeURIComponent(key)}`, {
            method: "PUT",
            headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
            body: JSON.stringify({ follow: on }),
          });
          // An old link on this device: sign in again, and it follows once the new link is opened.
          if (res.status === 401) return location.assign(`/signin?follow=${encodeURIComponent(key)}`);
          if (!res.ok) throw new Error(String(res.status));
          button.setAttribute("aria-pressed", String(on));
          label.textContent = on ? "We’ll email you when it opens" : "Tell me when it opens";
        } catch {
          label.textContent = "Couldn’t save: try again";
        }
      });
    }
    // Show what's already followed (a short list of keys, not the whole tracker).
    if (buttons.size > 0) {
      fetch("/api/me/follows", { headers: { Authorization: `Bearer ${token}` } })
        .then((res) => (res.ok ? res.json() : { follows: [] }))
        .then(({ follows }) => {
          for (const key of follows) {
            const found = buttons.get(key);
            if (!found) continue;
            found.button.setAttribute("aria-pressed", "true");
            found.label.textContent = "We’ll email you when it opens";
          }
        })
        .catch(() => {});
    }
  }
}
