// The contents list on the long pages (.toc on /practice and /test-prep,
// .doc-contents on /privacy and /terms): marks the section you're reading,
// keeps that mark in sight in its own strip, and glides to a section when
// you choose one. Without this script they're plain links that jump.
const nav = document.querySelector(".toc, .doc-contents");
const links = nav ? [...nav.querySelectorAll('a[href^="#"]')] : [];
const parts = links.map((a) => document.getElementById(a.hash.slice(1)));
const still = matchMedia("(prefers-reduced-motion: reduce)");
let on = -1;
let chosen = -1; // the one just picked: near the foot of a page its section may not reach the top
let queued = false;

/** The section whose heading has passed the top quarter of the screen (or the line a jump lands on, if that's lower). */
function reading() {
  const line = Math.max(innerHeight * 0.25, parseFloat(getComputedStyle(parts[0]).scrollMarginTop) + 8);
  let at = -1;
  parts.forEach((p, i) => {
    if (p?.offsetParent && p.getBoundingClientRect().top <= line) at = i;
  });
  return at;
}

function mark() {
  queued = false;
  const now = chosen >= 0 ? chosen : reading();
  if (now === on) return;
  links[on]?.removeAttribute("aria-current");
  on = now;
  const a = links[on];
  if (!a) return;
  a.setAttribute("aria-current", "true");
  // Only the strip moves, never the page.
  const strip = nav.querySelector("ul, ol");
  const behavior = still.matches ? "auto" : "smooth";
  if (strip.scrollWidth > strip.clientWidth) strip.scrollTo({ left: a.offsetLeft - (strip.clientWidth - a.offsetWidth) / 2, behavior });
  if (nav.scrollHeight > nav.clientHeight) nav.scrollTo({ top: a.offsetTop - (nav.clientHeight - a.offsetHeight) / 2, behavior });
}

if (parts.some(Boolean)) {
  const later = () => {
    if (!queued) (queued = true), requestAnimationFrame(mark);
  };
  addEventListener("scroll", later, { passive: true });
  addEventListener("resize", later);
  for (const type of ["wheel", "touchmove", "keydown"]) addEventListener(type, () => (chosen = -1), { passive: true });
  mark();
}

// The browser does the jump itself (the address, Back and where Tab goes next
// all work as usual); the class only makes it a glide, and only for a click.
let landing;
const landed = () => {
  clearTimeout(landing);
  document.documentElement.classList.remove("is-gliding");
};
addEventListener("scrollend", landed);
document.addEventListener("click", (e) => {
  const a = e.target.closest?.('main a[href^="#"]');
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  chosen = links.indexOf(a);
  if (chosen >= 0) mark();
  if (still.matches) return;
  document.documentElement.classList.add("is-gliding");
  clearTimeout(landing);
  landing = setTimeout(landed, 2000); // where there's no scrollend, or nothing to scroll
});
