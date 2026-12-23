import Page from "../components/Page.jsx";
import { UPDATES } from "../lib/whats-new.js";

const day = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** /whats-new: what's changed on the site, newest first (lib/whats-new.js, as the email about it). */
export default function WhatsNew() {
  return (
    <Page title="What’s new" description="What’s changed on Ahmad's Trackr lately: closing reminders, a plan for your next online test, saved searches and more." path="/whats-new" closing>
      <div className="page-top news-top night">
        <section className="page-head" aria-labelledby="page-title">
          <p className="kicker">What’s new</p>
          <h1 id="page-title">What’s changed lately.</h1>
          <p className="lede">The changes worth knowing about, newest first. Missing something? <a href="/#feedback">Tell us</a>, and we’ll reply.</p>
        </section>
      </div>
      {UPDATES.map((u) => (
        <section className="features" id={u.id} key={u.id} aria-labelledby={`${u.id}-title`}>
          <h2 id={`${u.id}-title`} className="section-title">{u.title}</h2>
          <p className="section-note"><time dateTime={u.date}>{day(u.date)}</time>. {u.lede}</p>
          <dl className="feature-list">
            {u.items.map((item) => (
              <div key={item.title}>
                <dt>{item.title}</dt>
                <dd>
                  {item.text}
                  {item.link && <>{" "}<a href={item.link[0]}>{item.link[1]}</a>.</>}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </Page>
  );
}
