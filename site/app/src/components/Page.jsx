import { PRODUCT, RESOURCES } from "../lib/nav.js";
import { FootBase, FootMain } from "./FooterLinks.jsx";

// The frame of every static page (src/pages): its head, the site header,
// the closing call to action and the footer. `npm run pages` renders the
// pages into ../public as plain HTML, so they load fast, work without
// JavaScript and satisfy the site's Content-Security-Policy. That means no
// `style` props here: the policy blocks inline styles in the HTML (use a
// class). /nav.js runs the header's menus; the Worker draws the firm pages
// inside faq.html's frame (site/src/firms.js).

const ORIGIN = "https://ahmadstrackr.me";

/**
 * A whole static page.
 * - `title`: before ": Ahmad's Trackr" in the tab and link previews.
 * - `path`: its address ("/faq"), for search engines and link previews;
 *   leave it out for a page they shouldn't list (the 404).
 * - `doc`: a long read (privacy, terms), set as a narrow column.
 * - `closing`: ends with the closing call to action.
 * - `scripts`: the page's own scripts, after /nav.js.
 * - `modules`: the page's own ES module scripts (type="module").
 */
export default function Page({ title, description, path, doc = false, bodyClass = "", closing = false, scripts = [], modules = [], children }) {
  const fullTitle = `${title}: Ahmad's Trackr`;
  const url = path && `${ORIGIN}${path}`;
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="color-scheme" content="light dark" />
        <meta name="theme-color" content="#05161c" media="(prefers-color-scheme: light)" />
        <meta name="theme-color" content="#05161c" media="(prefers-color-scheme: dark)" />
        {!url && <meta name="robots" content="noindex" />}
        <title>{fullTitle}</title>
        {url && (
          <>
            <meta name="description" content={description} />
            <link rel="canonical" href={url} />
            <meta property="og:type" content="website" />
            <meta property="og:url" content={url} />
            <meta property="og:title" content={fullTitle} />
            <meta property="og:description" content={description} />
            <meta property="og:site_name" content="Ahmad's Trackr" />
            <meta property="og:image" content={`${ORIGIN}/og.png`} />
          </>
        )}
        <link rel="icon" href="/favicon.ico" sizes="32x32" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link rel="preload" href="/fonts/mona-sans.woff2" as="font" type="font/woff2" crossOrigin="" />
        <link rel="stylesheet" href="/styles.css" />
        <script src="/vt.js"></script>
        {["/carry.js", "/nav.js", ...scripts].map((src) => (
          <script key={src} src={src} defer></script>
        ))}
        {modules.map((src) => (
          <script key={src} type="module" src={src}></script>
        ))}
      </head>
      <body className={["guest", doc ? "doc-page" : "content-page", bodyClass].filter(Boolean).join(" ")}>
        <a className="skip" href="#content">
          Skip to content
        </a>
        <SiteHeader path={path} />
        <main className={doc ? "wrap doc" : "wrap"} id="content">
          {children}
          {closing && <ClosingBand />}
          <footer className="foot">
            <div className="foot-night night">
              <FootMain />
              <FootBase />
            </div>
          </footer>
        </main>
      </body>
    </html>
  );
}

/**
 * The header as the static pages draw it: closed menus that /nav.js opens,
 * and an empty phone menu it fills from them. The app draws its own
 * (Header.jsx) from the same links.
 */
function SiteHeader({ path }) {
  return (
    <header className="top night">
      <div className="wrap">
        <div className="brand">
          <a href="/" className="wordmark-link">
            <span className="wordmark">
              Ahmad’s Trackr
            </span>
          </a>
          <nav className="guest-nav" aria-label="Site">
            <MenuGroup id="product" label="Product" links={PRODUCT} two />
            <MenuGroup id="resources" label="Resources" links={RESOURCES} />
            <a href="/firms" className="nav-link nav-plain">
              Firms
            </a>
            <a href="/opportunities#search" className="nav-search press" aria-label="Search programmes" title="Search programmes">
              <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
              <circle cx="8.5" cy="8.5" r="5.75" />
              <path d="m13 13 4.25 4.25" />
            </svg>
            </a>
            <a href="/signin" className="nav-link" id="sign-in">
              Sign in
            </a>
            {/* Not on /signup itself: a button back to the page you're on. */}
            {path !== "/signup" && (
              <a href="/signup" className="button small" data-start="">
                Get started
              </a>
            )}
            <button type="button" className="nav-link menu-button" id="menu-button" aria-expanded="false" aria-controls="mobile-menu">
              Menu
            </button>
          </nav>
        </div>
        <div className="mobile-menu" id="mobile-menu" hidden></div>
      </div>
    </header>
  );
}

function MenuGroup({ id, label, links, two = false }) {
  return (
    <div className="menu-group">
      <button type="button" className="nav-link nav-trigger" id={`trigger-${id}`} aria-expanded="false" aria-controls={`menu-${id}`}>
        {label}
        <span className="caret" aria-hidden="true"></span>
      </button>
      <div className="nav-panel" id={`menu-${id}`} hidden>
        <ul className={two ? "panel-list two" : "panel-list"}>
          {links.map(([href, title, text]) => (
            <li key={href}>
              {/* "Send feedback" opens the feedback form on the front page. */}
              <a href={href} data-feedback={href === "/#feedback" ? "" : undefined}>
                <strong>{title}</strong>
                <span>{text}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** The one reversed-out band: the closing call to action. */
export function ClosingBand() {
  return (
    <section className="cta night" aria-labelledby="cta-title">
      <h2 id="cta-title">New programmes open most weeks between September and March.</h2>
      <a href="/signup" className="button" data-start="">
        Get my tracker
      </a>
      <p className="cta-more">
        <a href="/opportunities">See every opportunity</a>
      </p>
    </section>
  );
}
