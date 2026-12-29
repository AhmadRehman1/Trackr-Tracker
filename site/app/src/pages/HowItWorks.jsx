import Page from "../components/Page.jsx";

/** /how-it-works: what the tracker does, step by step. The menus link to its sections (#email, #calendar, #features). */
export default function HowItWorks() {
  return (
    <Page
      title="How it works"
      description="How Ahmad's Trackr works: spring weeks, internships and placements in one list, your applications in order, a 6am email and your dates in your calendar."
      path="/how-it-works"
      closing
    >
      <div className="page-top night">
      <section className="page-head" aria-labelledby="page-title">
        <p className="kicker">How it works</p>
        <h1 id="page-title">From the first opening to your last interview.</h1>
        <p className="lede">One list of spring weeks, internships, placements and insight days, a place to track your applications, and a short email each morning so nothing closes without you knowing.</p>
      </section>
      <figure className="shot head-shot">
        <picture>
          <source srcSet="/shots/app-desktop-dark.webp" media="(prefers-color-scheme: dark)" />
          <img src="/shots/app-desktop-light.webp" width="1040" height="1070" alt="The tracker on a laptop: a summary of your applications, what’s due next, and each application on a board by stage." />
        </picture>
      </figure>
      </div>
      <section className="how" id="steps" aria-labelledby="how-title">
        <h2 id="how-title" className="section-title">Three steps, about a minute</h2>
        <ol className="steps">
          <li><strong>Enter your email.</strong> We send you a private link. There’s no password and nothing to download.</li>
          <li><strong>Mark what you apply to.</strong> One tap per stage, with dates and notes if you want them.</li>
          <li><strong>Read the morning email.</strong> New openings and closing dates arrive at 6am, so you hear about them in time.</li>
        </ol>
      </section>
      <section className="features" id="features" aria-labelledby="features-title">
        <h2 id="features-title" className="section-title">What it does</h2>
        <dl className="feature-list">
          <div>
            <dt>One list instead of five</dt>
            <dd>The big student job boards (The Trackr, TargetJobs, Higherin and eFinancialCareers) and over 200 firms’ own careers sites, checked before 6am and again through the day. Between them they cover hundreds of firms.</dd>
          </div>
          <div>
            <dt>Your applications, in order</dt>
            <dd>Mark each one applied, online test, interview or offer. Add the date of your next step and a note, and see where everything stands.</dd>
          </div>
          <div>
            <dt>Programmes that haven’t opened</dt>
            <dd>You can see when each one opened last year, and you’re told the day it opens, or the next morning. Links go to the firm’s own page.</dd>
          </div>
          <div>
            <dt>What each application asks for</dt>
            <dd>CV, cover letter or written answers, and practice links for the online test provider the firm uses, where we know it. <a href="/test-prep">See every firm’s tests</a>.</dd>
          </div>
          <div>
            <dt>Works on your phone</dt>
            <dd>Add it to your home screen and it opens like an app. Your last copy is there without signal.</dd>
          </div>
          <div>
            <dt>Free, with no adverts</dt>
            <dd>No paid version and no card details. Delete your tracker whenever you like, and everything you saved goes with it.</dd>
          </div>
        </dl>
      </section>
      <section className="email-section" id="email" aria-labelledby="email-title">
        <div className="email-copy">
          <h2 className="section-title" id="email-title">One short email, at 6am</h2>
          <ul className="email-points">
            <li><strong>What opened yesterday.</strong> New spring weeks, internships, placements and events, grouped by type.</li>
            <li><strong>What’s about to close.</strong> Anything due in the next two weeks that you haven’t applied to, with the programmes you follow first.</li>
            <li><strong>Your own next steps.</strong> Tests and interviews due today or tomorrow, with practice links.</li>
          </ul>
          <p className="hint">Daily or weekly, or off. Change it any time in Settings.</p>
        </div>
        <figure className="shot email-shot"><img src="/shots/email.webp" width="640" height="1130" loading="lazy" alt="The 6am email: how many opportunities are new, your next steps, then new spring weeks with closing dates and what each application asks for." /></figure>
      </section>
      <section className="calendar-section" id="calendar" aria-labelledby="calendar-title">
        <h2 className="section-title" id="calendar-title">Your dates, in your calendar</h2>
        <ul className="email-points">
          <li><strong>Tests and interviews.</strong> Every next-step date you add shows up in Apple Calendar, Google Calendar or Outlook, with a reminder at 6pm the evening before.</li>
          <li><strong>Closing dates, if you want them.</strong> Add the closing dates of programmes you’re tracking, or of everything that’s open.</li>
          <li><strong>Always up to date.</strong> Change a date on your tracker and your calendar follows. Turn it on in Settings, on your tracker.</li>
        </ul>
      </section>
    </Page>
  );
}
