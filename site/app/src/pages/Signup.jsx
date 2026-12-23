import Page from "../components/Page.jsx";
import { MAIL_FROM, MAIL_REPLIES } from "../lib/constants.js";

// /signin is the same form, sent already worded for signing in, so nothing
// on it changes once it's on screen (the sign-up pitch and terms are hidden).
const SIGN_IN = {
  title: "Sign in",
  description: "Sign in to your free Ahmad’s Trackr: enter the email you signed up with and we’ll send your private link again.",
  lede: "Enter the email you signed up with and we'll send your private link again. There's no password.",
  button: "Email me my link",
};

/** /signup (and /signin, with `signIn`): get your tracker. /signup.js runs the form. */
export function Signup({ signIn = false }) {
  return (
    <Page
      title={signIn ? SIGN_IN.title : "Get started"}
      description={signIn ? SIGN_IN.description : "Get your free spring week and internship tracker: every listing in one place, your applications in order, and an email before anything closes."}
      path={signIn ? "/signin" : "/signup"}
      bodyClass="signup-page"
      scripts={["/signup.js"]}
    >
      <section className={signIn ? "signup single night" : "signup night"} aria-labelledby="page-title">
        <div className="signup-main">
          <p className="kicker" id="signup-kicker">{signIn ? "Sign in" : "Get started"}</p>
          <h1 id="page-title">{signIn ? SIGN_IN.title : "Get your free tracker"}</h1>
          <p className="lede" id="signup-lede">
            {signIn ? SIGN_IN.lede : "Spring weeks, internships and placements, your applications in one place, and an email before anything closes."}
          </p>
          {/* The form, what happens next and the way to sign in instead, in one white card. */}
          <div className="signup-card">
          <p className="signup-have" id="signup-have" hidden>You already have a tracker on this device. <a href="/">Open my tracker</a></p>
          {/* data-waits: until /signup.js is here, vt.js keeps a press for it and says so in that note. */}
          <form className="join-form signup-form" id="signup-form" data-waits="signup-note" noValidate>
            <div className="join-field">
              <label htmlFor="signup-email">Email address</label>
              <p className="hint" id="signup-email-hint">Any email address works</p>
              <input id="signup-email" type="email" inputMode="email" autoComplete="email" placeholder="name@example.com" aria-describedby="signup-email-hint" required />
            </div>
            <input className="trap" name="trap" id="signup-trap" tabIndex={-1} autoComplete="off" aria-hidden="true" hidden />
            {" "}
            <button type="submit" id="signup-button">{signIn ? SIGN_IN.button : "Get my tracker"}</button>
          </form>
          {/* The live count and when it was checked: the Worker fills it in (site/src/worker.js, staticPage). */}
          <p className="join-proof" id="signup-proof"></p>
          <p className="join-note" id="signup-note" role="status" aria-live="polite">
            {signIn ? "We’ll send your private link to this address" : "No password. We email you a private link"} from {MAIL_FROM}. Check your spam folder if it’s not there in a minute.
          </p>
          <noscript>
            <p className="join-note error">This form needs JavaScript, which is off in this browser. Turn it on, then reload the page.</p>
          </noscript>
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
          <p className="signup-switch" id="signup-switch">
            {signIn ? (
              <>
                New here? <a href="/signup">Get started</a>
              </>
            ) : (
              <>
                Already signed up? <a href="/signin">Sign in</a>
              </>
            )}
          </p>
          <p className="hint signup-legal" hidden={signIn}>By signing up you agree to our <a href="/terms">terms</a> and <a href="/privacy">privacy policy</a>.</p>
          </div>
        </div>
        <aside className="signup-side" hidden={signIn}>
          {/* Level with the form on computers; hidden on phones. */}
          <figure className="shot signup-shot"><picture> <source srcSet="/shots/app-desktop-dark.webp" media="(prefers-color-scheme: dark)" /> <img src="/shots/app-desktop-light.webp" width="1040" height="1070" alt="The tracker on a laptop: a summary of your applications, what’s due next, and each one on a board by stage." /> </picture></figure>
        </aside>
        {/* Under both on computers, in four ruled columns. */}
        <section className="signup-points" aria-labelledby="side-title" hidden={signIn}>
          <h2 id="side-title" className="side-title">What you get</h2>
          <ul className="email-points">
            <li><strong>Every listing in one place.</strong> Hundreds of firms, from the big student job boards and over 200 firms’ own careers sites, checked through the day.</li>
            <li><strong>Your applications, in order.</strong> Applied, online test, interview, offer, with dates and notes.</li>
            <li><strong>A short email at 6am.</strong> What opened and what’s about to close, daily or weekly, or off.</li>
            <li><strong>Your dates in your calendar.</strong> Tests and interviews in Apple or Google Calendar, with a reminder the evening before.</li>
          </ul>
        </section>
      </section>
    </Page>
  );
}

export default function SignupPage() {
  return <Signup />;
}

export function SigninPage() {
  return <Signup signIn />;
}
