// /firms: search the A to Z as you type, show only the firms open now, and
// show every firm that's taking applications. Without this the page is still
// the whole list, so its controls stay hidden until here.
(() => {
  const input = document.getElementById("firm-q");
  const az = document.getElementById("az");
  if (!input || !az) return;
  const byId = (id) => document.getElementById(id);
  const count = byId("firm-count");
  const empty = byId("firm-empty");
  const openOnly = byId("open-only");
  const openNow = byId("open-now");
  const hits = byId("firm-hits");
  const HITS = 5; // under the search box; the rest are in the A to Z below

  // "J.P. Morgan" is found by "jp morgan" and "jpm", "Crédit" by "credit", "M&G" by "m and g".
  const plain = (text) => text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[.'’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const groups = [...az.querySelectorAll(".az-group")].map((el) => ({
    el,
    link: az.querySelector(`.az-jump a[href="#${el.id}"]`),
    rows: [...el.querySelectorAll("li")].map((li) => {
      const name = plain(li.querySelector("a").textContent);
      return { li, name, tight: name.replace(/ /g, ""), initials: name.split(" ").filter((w) => w !== "and").map((w) => w[0]).join(""), open: li.classList.contains("is-open") };
    }),
  }));

  const apply = () => {
    const q = plain(input.value);
    const tight = q.replace(/ /g, "");
    const only = openOnly?.getAttribute("aria-pressed") === "true";
    let shown = 0;
    const found = [];
    for (const { el, link, rows } of groups) {
      let any = false;
      for (const r of rows) {
        const match = !q || r.name.includes(q) || r.tight.includes(tight) || (tight.length > 1 && r.initials.startsWith(tight));
        const show = match && (!only || r.open);
        r.li.hidden = !show;
        if (show) (any = true), shown++, found.push(r);
      }
      el.hidden = !any;
      if (link) link.hidden = !any;
    }
    // Searching: straight to the answers.
    if (openNow) openNow.hidden = Boolean(q);
    empty.hidden = shown > 0;
    byId("firm-empty-q").textContent = input.value.trim();
    byId("firm-empty-link").href = `/opportunities?q=${encodeURIComponent(input.value.trim())}`;
    count.textContent = !q ? "" : shown > HITS ? `${shown} firms${only ? " open now" : ""}, all in the A to Z below` : `${shown} ${shown === 1 ? "firm" : "firms"}${only ? " open now" : ""}`;
    // The first few right under the box, names that start with it leading.
    found.sort((a, b) => b.name.startsWith(q) - a.name.startsWith(q));
    hits.replaceChildren(...(q ? found.slice(0, HITS).map((r) => r.li.cloneNode(true)) : []));
    hits.hidden = !hits.childElementCount;
  };

  input.addEventListener("input", apply);
  // Enter opens the first one under the box.
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") hits.querySelector("a")?.click();
  });
  byId("firm-clear").addEventListener("click", () => {
    input.value = "";
    openOnly?.setAttribute("aria-pressed", "false");
    apply();
    input.focus();
  });
  openOnly?.addEventListener("click", () => {
    openOnly.setAttribute("aria-pressed", String(openOnly.getAttribute("aria-pressed") !== "true"));
    apply();
  });
  const more = byId("open-more");
  more?.addEventListener("click", () => {
    const rest = [...byId("open-grid").querySelectorAll("li[hidden]")];
    for (const li of rest) li.hidden = false;
    more.parentElement.remove();
    rest[0]?.querySelector("a").focus();
  });

  for (const el of [byId("firm-find"), openOnly, more]) if (el) el.hidden = false;
  // Back from a firm's page, the browser puts the words back in the box.
  if (input.value) apply();
  addEventListener("pageshow", () => input.value && apply());
})();
