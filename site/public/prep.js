// /test-prep: find a firm, or every firm that uses a test, as you type.
// Without this the page is still the whole list, so its controls stay hidden
// until here.
const byId = (id) => document.getElementById(id);
const input = byId("prep-q");
const tools = byId("prep-tools");
const chips = [...byId("prep-common").querySelectorAll("button")];
const groups = [...document.querySelectorAll(".prep-group")].map((el) => ({
  el,
  // Its line in the contents list (toc.js).
  link: document.querySelector(`.toc a[href="#${el.id}"]`).parentElement,
  count: el.querySelector(".section-title .count"),
  total: el.querySelectorAll(".prep-card").length,
  cards: [...el.querySelectorAll(".prep-card")].map((card) => ({ card, text: plain(card.dataset.search) })),
}));

/** "J.P. Morgan" is found by "jp morgan" and "jpmorgan", "Crédit" by "credit". */
function plain(text) {
  const t = text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[.'’]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
  return { words: ` ${t}`, tight: t.replace(/ /g, "") };
}

function apply() {
  const q = plain(input.value);
  const words = q.words.trim().split(" ").filter(Boolean);
  let firms = 0;
  let shown = 0;
  for (const { el, link, cards, count, total } of groups) {
    let n = 0;
    for (const { card, text } of cards) {
      // Each word starting a word of the card's, or the whole of it run together.
      const hit = !words.length || words.every((w) => text.words.includes(` ${w}`)) || (q.tight.length > 3 && text.tight.includes(q.tight));
      card.hidden = !hit;
      if (hit) n++;
    }
    el.hidden = link.hidden = n === 0;
    count.textContent = words.length ? n : total;
    shown += n;
    if (el.id !== "providers") firms += n;
  }
  byId("prep-empty").hidden = shown > 0;
  byId("prep-empty-q").textContent = input.value.trim();
  byId("prep-count").textContent = words.length && shown ? `${firms} ${firms === 1 ? "firm" : "firms"}` : "";
  for (const c of chips) c.setAttribute("aria-pressed", String(plain(c.dataset.q).tight === q.tight));
}

/** Puts what was found on screen, if the search was made from further up. */
function toResults() {
  if (tools.getBoundingClientRect().top > innerHeight * 0.4) {
    tools.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
}

const search = (text) => {
  input.value = text;
  apply();
};
input.addEventListener("input", () => {
  apply();
  if (input.value.trim()) toResults();
});
for (const c of chips) c.addEventListener("click", () => search(c.getAttribute("aria-pressed") === "true" ? "" : c.dataset.q));
byId("prep-clear").addEventListener("click", () => {
  search("");
  input.focus();
});
// A link to a firm's card (/test-prep#hsbc) while something else is searched for.
addEventListener("hashchange", () => {
  if (document.getElementById(location.hash.slice(1))?.closest("[hidden]")) {
    search("");
    document.getElementById(location.hash.slice(1)).scrollIntoView();
  }
});

// "Find your firm's test" goes to the box ready to type. Followed as a plain
// link, Safari marks the box as focused but takes no typing, and an iPhone
// brings up no keyboard: only focus() from the tap itself does.
document.querySelector('a[href="#prep-q"]')?.addEventListener("click", (e) => {
  if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  input.focus({ preventScroll: true });
  tools.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
});

byId("prep-find").hidden = false;
byId("prep-common").hidden = false;
if (input.value) apply();
