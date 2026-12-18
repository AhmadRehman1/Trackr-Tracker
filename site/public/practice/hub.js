// /practice: the firm search. Filters the logo wall and the firm list by
// firm, test provider or drill name, says how many match, and offers the
// drills whose names match too.
const input = document.getElementById("firm-q");
const count = document.getElementById("firm-count");
const empty = document.getElementById("firm-empty");
const emptyQ = document.getElementById("firm-empty-q");
const rows = [...document.querySelectorAll(".firm-rows-list > div")];
const logos = [...document.querySelectorAll(".logo-wall li")];
const drills = [...document.querySelectorAll(".drill-card-title a")];

function apply() {
  const q = input.value.trim().toLowerCase();
  const hit = (el) => !q || q.split(/\s+/).every((w) => el.dataset.search.includes(w));
  let n = 0;
  for (const r of rows) {
    const ok = hit(r);
    r.hidden = !ok;
    if (ok) n++;
  }
  for (const l of logos) l.hidden = !hit(l);
  empty.hidden = !q || n > 0;
  emptyQ.textContent = input.value.trim();
  count.replaceChildren();
  if (!q) return;
  const named = drills.filter((a) => a.textContent.toLowerCase().includes(q));
  const firms = document.createElement("a");
  firms.href = "#firms";
  firms.textContent = `${n} firm${n === 1 ? "" : "s"} match`;
  count.append(n ? firms : `No firm matches`);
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
      const first = rows.find((r) => !r.hidden);
      if (first) location.hash = first.id;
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
