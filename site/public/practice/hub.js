// /practice: the firm search and the firm dropdowns. The search filters the
// firm tiles by firm, test provider or drill name, says how many match, and
// offers the drills whose names match too. A tile opens its firm's details
// in the page, straight after the last tile on its row, one firm at a time;
// a link to /practice#firm-<name> opens that firm on arrival.
const input = document.getElementById("firm-q");
const count = document.getElementById("firm-count");
const empty = document.getElementById("firm-empty");
const emptyQ = document.getElementById("firm-empty-q");
const grid = document.querySelector(".firm-grid");
const tiles = [...document.querySelectorAll(".firm-grid > li:not(.firm-panel)")];
const drills = [...document.querySelectorAll(".drill-card-title a")];
const more = document.getElementById("firm-more"); // phones start with twelve firms (styles.css)
let open = null; // { tile, panel }
let all = false;

/** The last tile showing on the same row as this one, so the details open under the whole row. */
function rowEnd(tile) {
  const top = tile.offsetTop;
  let end = tile;
  for (const t of tiles) if (!t.hidden && t.offsetTop === top) end = t;
  return end;
}

function place() {
  if (open) rowEnd(open.tile).after(open.panel);
}

function close({ focus = false } = {}) {
  if (!open) return;
  open.panel.hidden = true;
  open.tile.querySelector("button").setAttribute("aria-expanded", "false");
  if (focus) open.tile.querySelector("button").focus();
  open = null;
}

/** Every firm, on a phone too. */
function showAll() {
  all = true;
  grid.classList.add("is-all");
}
more?.addEventListener("click", () => {
  showAll();
  tiles[12]?.querySelector("button").focus({ preventScroll: true });
});

/** Opens a firm's details (closing any other), and brings them into view. */
function show(id, { scroll = false } = {}) {
  const panel = document.getElementById(id);
  const button = grid?.querySelector(`button[aria-controls="${CSS.escape(id)}"]`);
  if (!panel || !button) return;
  if (open?.panel === panel) return close({ focus: true });
  close();
  if (!button.offsetParent) showAll(); // one of the rest, from a link
  open = { tile: button.closest("li"), panel };
  place();
  panel.hidden = false;
  button.setAttribute("aria-expanded", "true");
  if (scroll) panel.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

grid?.addEventListener("click", (e) => {
  const tile = e.target.closest("button[aria-controls]");
  if (tile) return show(tile.getAttribute("aria-controls"), { scroll: true });
  if (e.target.closest(".firm-panel-close")) close({ focus: true });
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && open && open.panel.contains(document.activeElement)) close({ focus: true });
});
// The row's last tile changes as the grid narrows or widens.
addEventListener("resize", place);

function apply() {
  const q = input.value.trim().toLowerCase();
  const hit = (el) => !q || q.split(/\s+/).every((w) => el.dataset.search.includes(w));
  grid.classList.toggle("is-all", all || !!q);
  let n = 0;
  for (const t of tiles) {
    const ok = hit(t);
    t.hidden = !ok;
    if (ok) n++;
  }
  if (open?.tile.hidden) close();
  place();
  empty.hidden = !q || n > 0;
  emptyQ.textContent = input.value.trim();
  count.replaceChildren();
  if (!q) return;
  const named = drills.filter((a) => a.textContent.toLowerCase().includes(q));
  count.append(n ? `${n} firm${n === 1 ? "" : "s"} match` : "No firm matches");
  if (named.length) {
    count.append(". Drills: ");
    named.slice(0, 4).forEach((a, i) => {
      if (i) count.append(", ");
      const link = document.createElement("a");
      link.href = a.getAttribute("href");
      link.textContent = a.textContent;
      count.append(link);
    });
  }
  count.append(".");
}

if (input) {
  input.addEventListener("input", apply);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") (input.value = ""), apply();
    if (e.key === "Enter") {
      const first = tiles.find((t) => !t.hidden)?.querySelector("button");
      if (first) show(first.getAttribute("aria-controls"), { scroll: true });
    }
  });
  document.getElementById("firm-clear")?.addEventListener("click", () => {
    input.value = "";
    apply();
    input.focus();
  });
  addEventListener("keydown", (e) => {
    if (e.key === "/" && document.activeElement === document.body) (e.preventDefault(), input.focus());
  });
}

// A link straight to one firm opens it.
const fromHash = () => {
  if (!location.hash.startsWith("#firm-")) return;
  const id = decodeURIComponent(location.hash.slice(1));
  if (open?.panel.id !== id) show(id, { scroll: true });
};
fromHash();
addEventListener("hashchange", fromHash);
