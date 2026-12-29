// The footer's wordmark, link columns and disclaimer: the same on every
// page, in the app (Footer.jsx) and on the static pages (Page.jsx).

const COLUMNS = [
  [
    "Programmes",
    [
      ["/spring-weeks", "Spring weeks"],
      ["/summer-internships", "Summer internships"],
      ["/industrial-placements", "Industrial placements"],
      ["/law-vacation-schemes", "Law vacation schemes"],
      ["/first-year-law-schemes", "First-year law schemes"],
      ["/finance-internships", "Finance internships"],
      ["/tech-internships", "Tech internships"],
      ["/engineering-placements", "Engineering placements"],
      ["/first-year-internships", "For first years"],
    ],
  ],
  [
    "Product",
    [
      ["/opportunities", "Opportunities"],
      ["/closing", "Closing soon"],
      ["/opening", "Opening next"],
      ["/city", "See the City"],
      ["/firms", "Firms A to Z"],
      ["/opportunities#tab=mine", "Application tracker"],
      ["/how-it-works", "How it works"],
      ["/test-prep", "Test preparation"],
      ["/practice", "Online test practice"],
    ],
  ],
  [
    "Help",
    [
      ["/faq", "Questions"],
      ["/whats-new", "What’s new"],
      ["/reviews", "Reviews"],
      ["/#feedback", "Send feedback"],
      ["/signin", "Sign in"],
    ],
  ],
  [
    "Legal",
    [
      ["/privacy", "Privacy"],
      ["/terms", "Terms"],
      ["/accessibility", "Accessibility"],
    ],
  ],
];

/** Wordmark and one line on the left; Programmes, Product, Help and Legal columns on the right. */
export function FootMain() {
  return (
    <div className="foot-main">
      <div className="foot-brand">
        <p className="wordmark">
          <a href="/" className="wordmark-link">
            Ahmad’s Trackr
          </a>
        </p>
        <p>Spring weeks, internships and placements for UK students, checked through the day.</p>
      </div>
      <nav className="foot-cols" aria-label="Footer">
        {COLUMNS.map(([title, links]) => (
          <div className="foot-col" key={title}>
            <p className="foot-title">{title}</p>
            <ul>
              {links.map(([href, label]) => (
                // Reviews stays hidden until one is shown (revealReviewsLink, below).
                <li key={href} hidden={href === "/reviews" || undefined} data-reviews-link={href === "/reviews" || undefined}>
                  <a href={href}>{label}</a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  );
}

/**
 * Shows the footer's Reviews link once a review is shown on /reviews (asked
 * once a visit). Run by nav.js on the static pages too, with the same check.
 */
export function revealReviewsLink() {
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
}

/** Under a hairline: the disclaimer, and © on the right. */
export function FootBase() {
  return (
    <div className="foot-base">
      <p className="disclaimer">Not affiliated with The Trackr or any employer. Listings come from public job sites and can change, so check the firm’s own page before you apply.</p>
      <p>© 2026 Ahmad’s Trackr</p>
    </div>
  );
}
