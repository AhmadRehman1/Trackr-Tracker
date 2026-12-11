import Page from "../components/Page.jsx";
import { MAIL_FROM, MAIL_REPLIES } from "../lib/constants.js";

/** /signup (and /signin, the same page): get your tracker. /signup.js runs the form. */
export default function Signup() {
  return (
    <Page
      title="Get started"
      description="Get your free spring week and internship tracker: every listing in one place, your applications in order, and an email before anything closes."
      path="/signup"
      bodyClass="signup-page"
      scripts={["/signup.js"]}
    >
      <section className="signup" aria-labelledby="page-title">
        <div className="signup-main">
          <p className="kicker" id="signup-kicker">Get started</p>
          <h1 id="page-title">Get your free tracker</h1>
          <p className="lede" id="signup-lede">Spring weeks, internships and placements, your applications in one place, and an email before anything closes.</p>
          <p className="signup-have" id="signup-have" hidden>You already have a tracker on this device. <a href="/">Open my tracker</a></p>
          <form className="join-form signup-form" id="signup-form" noValidate>
            <div className="join-field">
              <label htmlFor="signup-email">Email address</label>
              <p className="hint" id="signup-email-hint">Any email address works</p>
              <input id="signup-email" type="email" inputMode="email" autoComplete="email" placeholder="name@example.com" aria-describedby="signup-email-hint" required />
            </div>
            <input className="trap" name="trap" id="signup-trap" tabIndex={-1} autoComplete="off" aria-hidden="true" hidden />
            {" "}
            <button type="submit" id="signup-button">Get my tracker</button>
          </form>
          {/* The live count and when it was checked: the Worker fills it in (site/src/worker.js, staticPage). */}
          <p className="join-proof" id="signup-proof"></p>
          <p className="join-note" id="signup-note" role="status" aria-live="polite">
            No password. We email you a private link from {MAIL_FROM}. Check your spam folder if it’s not there in a minute.
          </p>
          <div className="signup-sent" id="signup-sent" tabIndex={-1} hidden>
            <h2>Check your inbox</h2>
            <p id="signup-sent-text"></p>
            <ul className="sent-tips">
              <li>
                It’s from Ahmad’s Trackr, {MAIL_FROM}. Check your spam folder if it’s not there in a minute (and <strong>Promotions</strong> in Gmail).
              </li>
              <li id="signup-uni-tip" hidden>University email (Outlook) often holds mail from new senders in Junk or <strong>Quarantine</strong> for a while. A personal Gmail or iCloud address usually gets it straight away.</li>
              <li>Replies to it reach {MAIL_REPLIES}.</li>
            </ul>
            <p className="sent-actions"><button type="button" className="button quiet" id="signup-resend" disabled>Send it again</button> <span id="signup-resend-note" className="hint" role="status"></span></p>
            <button type="button" className="link-button" id="signup-again">Use a different email</button>
          </div>
          <p className="signup-switch" id="signup-switch">Already signed up? <a href="/signin">Sign in</a></p>
          <p className="hint signup-legal">By signing up you agree to our <a href="/terms">terms</a> and <a href="/privacy">privacy policy</a>.</p>
        </div>
        <aside className="signup-side" aria-labelledby="side-title">
          {/* Level with the form on computers; hidden on phones. */}
          <figure className="shot signup-shot"><picture> <source srcSet="/shots/app-desktop-dark.png" media="(prefers-color-scheme: dark)" /> <img src="/shots/app-desktop-light.png" width="720" height="720" alt="The tracker on a laptop: a summary of your applications, what’s due next, and each one on a board by stage." /> </picture></figure>
          <h2 id="side-title" className="side-title">What you get</h2>
          <ul className="email-points">
            <li><strong>Every listing in one place.</strong> Hundreds of firms, from the big student job boards and over 100 firms’ own careers sites, checked every morning.</li>
            <li><strong>Your applications, in order.</strong> Applied, online test, interview, offer, with dates and notes.</li>
            <li><strong>A short email at 6am.</strong> What opened and what’s about to close, daily or weekly, or off.</li>
            <li><strong>Your dates in your calendar.</strong> Tests and interviews in Apple or Google Calendar, with a reminder the evening before.</li>
          </ul>
        </aside>
      </section>
    </Page>
  );
}
