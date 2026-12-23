// The firm pages (/firms/<slug>) and the A to Z (/firms), once they've loaded.
// Both are whole without this: every floor of a firm's tower links to its
// programme, and every letter to its firms.

// A programme can be folded away ("Show the other 10") or left out by a kind of programme.
const isShown = (row) => !row.hidden && !row.closest("details:not([open])");
/** Puts a programme back on the page: the tower and links lead to all of them. */
function unfold(row) {
  if (row.hidden) document.querySelector('#firm-kinds [data-kind=""]').click();
  const more = row.closest("details");
  if (more) more.open = true;
}

{
  // A long list, narrowed to one kind of programme (or, on /closing, what first years can apply for).
  const kinds = document.getElementById("firm-kinds");
  if (kinds) {
    kinds.hidden = false;
    const chips = [...kinds.querySelectorAll("button")];
    const sections = [...document.querySelectorAll(".firm-main .firm-section[id]")];
    kinds.addEventListener("click", (e) => {
      const chip = e.target.closest("button");
      if (!chip) return;
      const kind = chip.dataset.kind;
      for (const c of chips) c.setAttribute("aria-pressed", String(c === chip));
      for (const section of sections) {
        const rows = [...section.querySelectorAll(".firm-row")];
        for (const row of rows) row.hidden = !!kind && row.dataset.type !== kind && !(kind === "first" && "first" in row.dataset);
        // What's folded away shows while the list is narrowed, or a match could be out of sight.
        for (const more of section.querySelectorAll(".more-rows")) more.open = !!kind;
        for (const part of [section, ...section.querySelectorAll(".date-group, .day-firm, .more-rows")]) part.hidden = !part.querySelector(".firm-row:not([hidden])");
        section.querySelector(".count").textContent = rows.filter((r) => !r.hidden).length;
      }
    });
  }

  // A link to a programme that isn't showing brings it back.
  const arrive = () => {
    const row = location.hash.startsWith("#l-") && document.getElementById(location.hash.slice(1));
    if (!row || isShown(row)) return;
    unfold(row);
    row.scrollIntoView();
  };
  addEventListener("hashchange", arrive);
  arrive();
}

{
  // One firm: its tower and its list are the same thing twice, so pointing at
  // either marks the other, and a small tower beside the list keeps your place.
  const tower = document.querySelector("[data-tower]");
  // In the list's order, which is the tower's from the top down (it's drawn in another: what's nearest goes on last).
  const rows = tower ? [...document.querySelectorAll(".firm-row[id]")] : [];
  const floors = rows.map((r) => tower.querySelector(`a.floor[href="#${r.id}"]`));
  if (floors.length && floors.every(Boolean)) {
    const tag = tower.querySelector(".tower-tag a");
    const space = tower.querySelector(".tower-space");
    const leader = tower.querySelector(".tw-leader");
    const usual = floors.findIndex((f) => f.getAttribute("href") === tag.getAttribute("href"));
    const lightOf = (n) => ["is-hot", "is-lit", "is-dim"].find((c) => n.classList.contains(c));
    let named = usual;
    let marked = -1;
    let rail = null;

    // The label says it, so the browser's own tooltip needn't as well.
    const said = floors.map((f) => {
      const title = f.querySelector("title");
      const text = title.textContent;
      title.remove();
      return text;
    });

    const name = (i) => {
      if (i === named) return;
      named = i;
      const [what, when] = tag.children;
      what.textContent = rows[i].querySelector(".title").firstChild.textContent;
      when.textContent = said[i].slice(what.textContent.length + 2);
      tag.href = floors[i].getAttribute("href");
      tag.className = lightOf(floors[i]);
      space.setAttribute("height", `${floors[i].dataset.y}%`);
      leader.setAttribute("d", `M232 ${floors[i].dataset.y * 4.8}H${floors[i].dataset.x}`);
    };
    const mark = (i) => {
      if (i === marked) return;
      for (const [j, on] of [[marked, false], [i, true]]) for (const n of [floors[j], rows[j], rail?.[j]]) n?.classList.toggle("is-at", on);
      marked = i;
    };

    // The floor under the pointer. A floor can be a few pixels tall, so off
    // the tower's sides the last one stays named: there's time to reach the label.
    const at = (e) => floors.indexOf(e.target.closest?.("a.floor"));
    tower.addEventListener("pointerover", (e) => {
      const i = at(e);
      if (i < 0 || e.pointerType === "touch") return;
      name(i);
      mark(i);
    });
    tower.addEventListener("pointerleave", (e) => {
      if (e.pointerType === "touch") return;
      name(usual);
      follow();
    });
    // A finger can't point first: the first tap names a floor, the label (or a second tap) goes to it.
    let touched = false;
    tower.addEventListener("pointerdown", (e) => (touched = e.pointerType === "touch"));
    tower.addEventListener("click", (e) => {
      const i = at(e);
      if (i < 0 || !touched || i === marked) return;
      e.preventDefault();
      name(i);
      mark(i);
    });
    rows.forEach((row, i) => {
      for (const on of ["pointerenter", "focusin"]) row.addEventListener(on, (e) => e.pointerType !== "touch" && mark(i));
      row.addEventListener("pointerleave", (e) => e.pointerType !== "touch" && follow());
    });

    // The small tower. Not worth it when the whole list is on the screen anyway.
    const main = document.querySelector(".firm-main");
    if (floors.length > 5) {
      const track = document.createElement("div");
      track.className = "firm-rail";
      track.setAttribute("aria-hidden", "true");
      const stack = document.createElement("div");
      rail = floors.map((f, i) => {
        const n = document.createElement("i");
        n.className = lightOf(f);
        // A step where the list moves on to its next section.
        if (i && rows[i].closest("section") !== rows[i - 1].closest("section")) n.classList.add("is-step");
        return n;
      });
      stack.append(...rail);
      stack.addEventListener("click", (e) => {
        const row = rows[rail.indexOf(e.target)];
        if (!row) return;
        unfold(row);
        row.scrollIntoView({ block: "center" });
      });
      track.append(stack);
      main.append(track);
    }

    // The programme you've read down to: the last one above the middle of the screen.
    const follow = () => {
      const line = innerHeight * 0.45;
      const box = main.getBoundingClientRect();
      const reading = box.top < line && box.bottom > line;
      rail?.[0].closest(".firm-rail").classList.toggle("is-on", reading);
      mark(reading ? rows.findLastIndex((r) => isShown(r) && r.getBoundingClientRect().top < line) : -1);
    };
    let due = 0;
    addEventListener("scroll", () => (due ||= requestAnimationFrame(() => ((due = 0), follow()))), { passive: true });
    follow();
  }
}

{
  // The A to Z: find a firm by name, or only those taking applications now,
  // and the letters keep up with where you are.
  const az = document.querySelector("[data-az]");
  if (az) {
    const find = az.querySelector("#find-firm");
    const now = az.querySelector("#az-now");
    const status = az.querySelector("#az-status");
    const none = az.querySelector("#az-none");
    const strip = az.querySelector(".az-letters");
    const jump = az.querySelector(".az-jump");
    const letters = [...strip.children];
    // Who's open now, as cards above the list: the first few, then all of them.
    const cards = az.querySelector("#open-now");
    const more = az.querySelector("#open-more");
    if (more) {
      more.hidden = false;
      more.addEventListener("click", () => {
        const rest = [...cards.querySelectorAll("li[hidden]")];
        for (const li of rest) li.hidden = false;
        more.parentElement.remove();
        rest[0]?.querySelector("a").focus();
      });
    }
    // "J.P. Morgan", "jp morgan" and "JPMorgan" are one name; "M&G" is "m and g".
    const words = (s) => s.normalize("NFD").replace(/[\u0300-\u036f’'.]/g, "").toLowerCase().replace(/&/g, " and ").split(/[^a-z0-9]+/).filter(Boolean);
    const groups = [...az.querySelectorAll(".az-group")].map((el) => ({
      el,
      letter: letters.find((a) => a.hash === `#${el.id}`),
      firms: [...el.querySelectorAll("li")].map((li) => {
        const link = li.querySelector("a");
        const w = words(link.textContent);
        const also = (li.dataset.also ?? "").split(" ").filter(Boolean).map((s) => s.replaceAll("-", ""));
        // Where a search can start: at any word of its name, or of another name for it.
        return { li, link, open: li.classList.contains("is-open"), starts: [...w.map((_, i) => w.slice(i).join("")), ...also], also };
      }),
    }));
    const firms = groups.flatMap((g) => g.firms);
    let first = null;

    const show = () => {
      const typed = find.value.trim();
      const q = words(typed).join("");
      const only = now.getAttribute("aria-pressed") === "true";
      // One or two letters are the start of the name ("ey", "m"), or all of a short one ("gs"); more can start at any of its words.
      let found = q.length < 3 ? firms.filter((f) => f.starts[0].startsWith(q) || f.also.includes(q)) : [];
      if (!found.length) found = firms.filter((f) => f.starts.some((s) => s.startsWith(q)));
      if (!found.length) found = firms.filter((f) => f.starts.some((s) => s.includes(q)));
      if (typed && !q) found = [];
      const named = found;
      if (only) found = found.filter((f) => f.open);
      const on = new Set(found);
      for (const f of firms) f.li.hidden = !on.has(f);
      for (const g of groups) {
        const any = g.firms.some((f) => on.has(f));
        g.el.hidden = !any;
        g.letter.hidden = !any;
      }
      first = typed ? found[0] : null;
      none.hidden = found.length > 0;
      if (cards) cards.hidden = !!typed || only; // straight to the answers
      az.querySelector(".az-head").hidden = !!typed;
      az.querySelector("#az-elsewhere").href = `/opportunities${typed ? `?q=${encodeURIComponent(typed)}` : ""}`;
      jump.hidden = !!typed; // a handful of firms has no use for the letters
      status.classList.toggle("visually-hidden", !found.length); // the heading says it
      const count = `${found.length} ${found.length === 1 ? "firm" : "firms"}`;
      status.textContent = !typed && !only ? "" : found.length ? `${count}${only ? " taking applications now" : ""}${typed ? ` for “${typed}”` : ""}` : "";
      if (!found.length) {
        const [title, text] = none.children;
        title.textContent = named.length ? "Not open yet" : `No firm called “${typed}”`;
        text.textContent = named.length
          ? `${named.length === 1 ? `${named[0].link.textContent} isn’t` : `The ${named.length} firms called “${typed}” aren’t`} taking applications at the moment.`
          : "Check the spelling, or try just the start of its name.";
        status.textContent = title.textContent;
      }
    };
    // Changing what's shown from far down the page: go back up to where it starts.
    // On a phone, typing brings the box to the top, so the firms show above the keyboard.
    const change = () => {
      const from = az.getBoundingClientRect().top - 88;
      if (from < 0 || (find.value && innerWidth < 1024)) scrollBy({ top: from, behavior: "instant" });
      show();
      place();
    };
    find.addEventListener("input", change);
    find.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && first) first.link.click();
      if (e.key === "Escape" && find.value) {
        e.preventDefault();
        find.value = "";
        change();
      }
    });
    now.addEventListener("click", () => {
      now.setAttribute("aria-pressed", String(now.getAttribute("aria-pressed") !== "true"));
      change();
    });
    az.querySelector("#az-clear").addEventListener("click", () => {
      find.value = "";
      now.setAttribute("aria-pressed", "false");
      change();
      find.focus();
    });
    az.querySelector(".az-to-find").addEventListener("click", (e) => {
      e.preventDefault();
      find.focus({ preventScroll: true });
      scrollBy({ top: find.getBoundingClientRect().top - 88, behavior: "instant" });
    });
    addEventListener("keydown", (e) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.("input, textarea, select, [contenteditable]")) return;
      e.preventDefault();
      find.focus();
    });

    // The letter you're in: the last one whose firms have reached the strip.
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    let current = null;
    let held = false;
    const place = () => {
      const line = jump.getBoundingClientRect().bottom + 24;
      // Once the box has scrolled away, a way back to it beside the letters (phones).
      jump.classList.toggle("is-stuck", find.getBoundingClientRect().bottom < 72);
      const here = groups.findLast((g) => !g.el.hidden && g.el.getBoundingClientRect().top < line)?.letter ?? null;
      if (here === current) return;
      current?.removeAttribute("aria-current");
      here?.setAttribute("aria-current", "true");
      current = here;
      // Kept in the middle of the strip, unless a finger is on it.
      if (!held) strip.scrollTo({ left: here ? here.offsetLeft - strip.offsetLeft - (strip.clientWidth - here.offsetWidth) / 2 : 0, behavior: calm.matches ? "instant" : "smooth" });
    };
    strip.addEventListener("pointerdown", () => (held = true));
    for (const end of ["pointerup", "pointercancel"]) addEventListener(end, () => (held = false));
    let due = 0;
    addEventListener("scroll", () => (due ||= requestAnimationFrame(() => ((due = 0), place()))), { passive: true });

    az.querySelector(".az-find").classList.add("is-ready"); // for a browser that doesn't know @media (scripting)
    // Back from a firm's page, the browser may have kept what was typed.
    if (find.value) show();
    place();
  }
}
