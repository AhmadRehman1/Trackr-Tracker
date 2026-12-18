// The footer's wordmark, link columns and disclaimer: the same on every
// page, in the app (Footer.jsx) and on the static pages (Page.jsx).

const COLUMNS = [
  [
    "Product",
    [
      ["/opportunities", "Opportunities"],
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

/** Wordmark and one line on the left; Product, Help and Legal columns on the right. */
export function FootMain() {
  return (
    <div className="foot-main">
      <div className="foot-brand">
        <p className="wordmark">
          <a href="/" className="wordmark-link">
            Ahmad’s <span className="struck">Trackr</span>
          </a>
        </p>
        <p>Spring weeks, internships and placements for UK students, checked every morning.</p>
      </div>
      <nav className="foot-cols" aria-label="Footer">
        {COLUMNS.map(([title, links]) => (
          <div className="foot-col" key={title}>
            <p className="foot-title">{title}</p>
            <ul>
              {links.map(([href, label]) => (
                <li key={href}>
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

/** Under a hairline: the disclaimer, and © on the right. */
export function FootBase() {
  return (
    <div className="foot-base">
      <p className="disclaimer">Not affiliated with The Trackr or any employer. Listings come from public job sites and can change, so check the firm’s own page before you apply.</p>
      <p>© 2026 Ahmad’s Trackr</p>
    </div>
  );
}
