// The site header on every page: Product and Resources dropdowns (click, or
// hover with a mouse), and on phones a Menu button that opens the same links
// as a sheet. Esc closes and returns focus; clicking elsewhere closes.
// Someone with a tracker already sees "My tracker" instead of signing up.
// The header gets its hairline once the page has scrolled under it.
{
  const mark = () => document.documentElement.classList.toggle("scrolled", scrollY > 8);
  addEventListener("scroll", mark, { passive: true });
  mark();
}

(() => {
  const $ = (id) => document.getElementById(id);
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  // Only on pages without the app (it decides that itself on the home page).
  if (!document.body.classList.contains("app-page")) {
    let signedIn = false;
    try {
      signedIn = !!localStorage.getItem("tracker-token");
    } catch {
      // storage blocked: treat as a visitor
    }
    if (signedIn) {
      for (const a of document.querySelectorAll("[data-start]")) {
        a.textContent = "My tracker";
        a.href = "/";
        a.removeAttribute("data-start");
      }
      $("sign-in")?.remove();
    } else {
      // Sign-up links carry where this visit came from, for the owner's stats:
      // our pages send no referrer. (/carry.js also keeps the code on the device
      // for 30 days, which signup.js falls back on.) The
      // same as site/app/src/lib/arrival.js.
      const q = new URLSearchParams(location.search);
      let site = q.get("site") || "";
      try {
        const r = new URL(document.referrer);
        if (r.hostname !== location.hostname) site = r.hostname.replace(/^www\./, "");
      } catch {
        // No referrer: typed in, a bookmark, or an app that doesn't pass one on.
      }
      const params = new URLSearchParams({ from: q.get("from") || location.pathname });
      const ref = q.get("ref") || q.get("utm_source") || (q.has("l") ? "share" : "");
      if (site) params.set("site", site);
      if (ref) params.set("ref", ref);
      // A copy of the sign-up page per visit isn't for search engines (robots.txt keeps them off too).
      for (const a of document.querySelectorAll("[data-start]")) Object.assign(a, { href: `/signup?${params}`, rel: "nofollow" });
      // "Tell me when it opens" and the reminder buttons on a firm page: the same, plus the programme.
      for (const a of document.querySelectorAll("a[data-follow]")) Object.assign(a, { href: `/signup?${params}&follow=${encodeURIComponent(a.dataset.follow)}${"closes" in a.dataset ? `&closes=${a.dataset.closes || 1}` : ""}`, rel: "nofollow" });
    }
  }

  const triggers = [...document.querySelectorAll(".nav-trigger")];
  const panelOf = (t) => $(t.getAttribute("aria-controls"));
  const close = (t, focus = false) => {
    t.setAttribute("aria-expanded", "false");
    panelOf(t).hidden = true;
    if (focus) t.focus();
  };
  const open = (t) => {
    for (const other of triggers) if (other !== t) close(other);
    t.setAttribute("aria-expanded", "true");
    panelOf(t).hidden = false;
  };
  const hover = matchMedia("(hover: hover) and (pointer: fine)");
  for (const t of triggers) {
    const group = t.closest(".menu-group");
    let timer = null;
    let hoveredOpenAt = 0;
    t.addEventListener("click", () => {
      // A click straight after the mouse opened it keeps it open, rather than closing it again.
      if (t.getAttribute("aria-expanded") === "true" && Date.now() - hoveredOpenAt > 400) close(t);
      else open(t);
    });
    group.addEventListener("mouseenter", () => {
      if (!hover.matches) return;
      clearTimeout(timer);
      if (t.getAttribute("aria-expanded") !== "true") hoveredOpenAt = Date.now();
      open(t);
    });
    group.addEventListener("mouseleave", () => {
      if (!hover.matches) return;
      timer = setTimeout(() => close(t), 120);
    });
    group.addEventListener("focusout", (e) => {
      // Focus going nowhere (a click on the panel's padding) isn't leaving.
      if (e.relatedTarget && !group.contains(e.relatedTarget)) close(t);
    });
  }

  // Phones: the same links, built from the panels, so there's one list to keep.
  const sheet = $("mobile-menu");
  const menuButton = $("menu-button");
  if (!sheet || !menuButton) return;
  for (const [title, id] of [["Product", "menu-product"], ["Resources", "menu-resources"]]) {
    const section = el("div", "sheet-group");
    section.append(el("p", "sheet-title", title), $(id).querySelector("ul").cloneNode(true));
    sheet.append(section);
  }
  // The header's Get started, when it has one (not on /signup itself).
  const headerStart = document.querySelector(".guest-nav .button");
  if (headerStart) {
    const start = el("a", "button sheet-start", headerStart.textContent);
    start.href = headerStart.getAttribute("href");
    if (headerStart.hasAttribute("data-start")) start.setAttribute("data-start", "");
    sheet.append(start);
  }
  // Hidden from the header on phones, so it's here instead (gone once you have a tracker).
  if ($("sign-in")) {
    const signIn = el("a", "sheet-signin", "Sign in");
    // The header's own link, so it keeps anything the Worker added (a visit's ?ref=).
    signIn.href = $("sign-in").getAttribute("href") || "/signin";
    sheet.append(signIn);
  }
  const setSheet = (openIt) => {
    menuButton.setAttribute("aria-expanded", String(openIt));
    menuButton.textContent = openIt ? "Close" : "Menu";
    sheet.hidden = !openIt;
    document.body.classList.toggle("menu-open", openIt);
  };
  menuButton.addEventListener("click", () => setSheet(sheet.hidden));

  // Any menu link closes the menus (the app may do more with some of them).
  for (const a of document.querySelectorAll(".nav-panel a, .mobile-menu a")) {
    a.addEventListener("click", () => {
      for (const t of triggers) close(t);
      setSheet(false);
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const openTrigger = triggers.find((t) => t.getAttribute("aria-expanded") === "true");
    if (openTrigger) close(openTrigger, true);
    if (!sheet.hidden) {
      setSheet(false);
      menuButton.focus();
    }
  });
  document.addEventListener("click", (e) => {
    for (const t of triggers) if (!t.closest(".menu-group").contains(e.target)) close(t);
  });
})();

// The footer's Reviews link stays hidden until a review is shown on /reviews
// (asked once a visit; the app's footer does the same, revealReviewsLink in FooterLinks.jsx).
(() => {
  const links = document.querySelectorAll("[data-reviews-link]");
  if (!links.length) return;
  const show = (any) => any && links.forEach((li) => (li.hidden = false));
  let known = null;
  try {
    known = sessionStorage.getItem("reviews-any");
  } catch {
    // storage blocked: ask each time
  }
  if (known !== null) return show(known === "1");
  fetch("/api/reviews/any")
    .then((r) => (r.ok ? r.json() : { any: false }))
    .then(({ any }) => {
      try {
        sessionStorage.setItem("reviews-any", any ? "1" : "0");
      } catch {
        // storage blocked
      }
      show(any);
    })
    .catch(() => {});
})();
