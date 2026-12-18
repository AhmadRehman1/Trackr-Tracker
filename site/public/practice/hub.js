// /practice: the firm search and the firm panels. The search filters the
// firm tiles by firm, test provider or drill name, says how many match, and
// offers the drills whose names match too. Each tile opens its firm's panel
// (a popover); a link to /practice#firm-<name> opens that panel on arrival.
const input = document.getElementById("firm-q");
const count = document.getElementById("firm-count");
const empty = document.getElementById("firm-empty");
const emptyQ = document.getElementById("firm-empty-q");
const tiles = [...document.querySelectorAll(".firm-grid li")];
const drills = [...document.querySelectorAll(".drill-card-title a")];

function apply() {
  const q = input.value.trim().toLowerCase();
  const hit = (el) => !q || q.split(/\s+/).every((w) => el.dataset.search.includes(w));
  let n = 0;
  for (const t of tiles) {
    const ok = hit(t);
    t.hidden = !ok;
    if (ok) n++;
  }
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

/** Opens a firm's panel, where the browser has popovers. */
function openPanel(id) {
  const panel = document.getElementById(id);
  if (panel?.showPopover && !panel.matches(":popover-open")) panel.showPopover();
}

if (input) {
  input.addEventListener("input", apply);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") (input.value = ""), apply();
    if (e.key === "Enter") {
      const first = tiles.find((t) => !t.hidden)?.querySelector("button");
      if (first) openPanel(first.getAttribute("popovertarget"));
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

// A link straight to one firm opens its panel.
const fromHash = () => location.hash.startsWith("#firm-") && openPanel(decodeURIComponent(location.hash.slice(1)));
fromHash();
addEventListener("hashchange", fromHash);
