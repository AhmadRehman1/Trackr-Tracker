import Page from "../components/Page.jsx";
import { UPDATES } from "../lib/whats-new.js";

const day = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

const More = ({ link }) => (link ? <a href={link[0]}>{link[1]}</a> : null);

/** /whats-new: what's changed on the site, newest first (lib/whats-new.js, as the email about it). */
export default function WhatsNew() {
  return (
    <Page title="What’s new" description="What’s changed on Ahmad's Trackr lately: the site redrawn as a city, a tower for every firm, closing reminders and more." path="/whats-new" closing>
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
          {u.key && (
            <ul className="news-key">
              {u.key.map(([light, words]) => (
                <li key={light} className={`is-${light}`}>
                  {words}
                </li>
              ))}
            </ul>
          )}
          <div className="news-pictures">
            {u.items.filter((item) => item.picture).map((item) => (
              <div className="news-item" key={item.title}>
                <img {...item.picture} loading="lazy" />
                <h3>{item.title}</h3>
                <p>
                  {item.text} <More link={item.link} />
                </p>
              </div>
            ))}
          </div>
          <dl className="feature-list">
            {u.items.filter((item) => !item.picture).map((item) => (
              <div key={item.title}>
                <dt>{item.title}</dt>
                <dd>
                  {item.text} <More link={item.link} />
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </Page>
  );
}
