import Page from "../components/Page.jsx";

/** The 404 page (public/404.html): the Worker serves it for any address that isn't a page. */
export default function NotFound() {
  return (
    <Page title="Page not found" doc bodyClass="not-found">
      <div className="lost night">
      <p className="kicker">404</p>
      <h1>This page doesn’t exist</h1>
      <p>The link may be mistyped or out of date.</p>
      <p>Looking for your tracker? Your private link starts with <strong>ahmadstrackr.me/#t=</strong>. If you’ve lost it, <a href="/signin">enter your email</a> and we’ll send it again.</p>
      <p className="button-row"><a href="/" className="button">Go to the home page</a> <a href="/opportunities" className="button quiet">See every opportunity</a></p>
      <ul className="lost-links">
        <li><a href="/how-it-works">How it works</a></li>
        <li><a href="/test-prep">Test preparation</a></li>
        <li><a href="/faq">Questions</a></li>
      </ul>
      </div>
    </Page>
  );
}
