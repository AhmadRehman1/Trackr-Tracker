import { useEffect, useRef, useState } from "react";

// The front page's "how it works", told by the product itself as you scroll:
// a listing turns up in the list, you mark it applied, it moves along your
// stages, and the morning email reminds you before something closes.
//
// On wide screens one picture stays in view beside the steps and changes as
// each step reaches the middle of the screen. On phones each step has its
// own picture. The pictures are plain HTML and CSS (styles.css, "Story"),
// drawn like the real app, so they stay sharp and cost nothing to load.
// They're decoration: each step's text says the same thing.

const STEPS = [
  {
    title: "Everything in one list",
    text: "Spring weeks, internships and placements from over 100 firms’ own sites and the big job boards, checked every morning. New ones are marked.",
  },
  {
    title: "Mark what you apply to",
    text: "One tap moves a programme from To do to Applied. Add a note about which CV you used.",
  },
  {
    title: "Follow every stage",
    text: "Online test, interview, offer. Add the date and it goes in your calendar, with a reminder the evening before.",
  },
  {
    title: "Hear before anything closes",
    text: "A short email at 6am with what’s new and what’s closing soon. Nothing on a day with nothing for you.",
  },
];

const ROWS = [
  { firm: "Goldman Sachs", title: "Spring Programme 2027", when: "Closes in 6 days", isNew: true },
  { firm: "J.P. Morgan", title: "Markets Spring Week", when: "Closes tomorrow", urgent: true },
  { firm: "Barclays", title: "Spring into Barclays", when: "Closes 9 Dec" },
];

export default function Story() {
  const [step, setStep] = useState(0);
  const steps = useRef([]);
  useEffect(() => {
    if (typeof IntersectionObserver !== "function") return;
    // The step crossing the middle of the screen is the one shown.
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setStep(Number(e.target.dataset.step));
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    for (const el of steps.current) if (el) io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <section className="story" aria-labelledby="story-title">
      <div className="story-head">
        <p className="kicker">How it works</p>
        <h2 className="section-title" id="story-title">
          From first look to offer, in one place.
        </h2>
      </div>
      <div className="story-body">
        <ol className="story-steps">
          {STEPS.map((s, i) => (
            <li key={s.title} className={`story-step${i === step ? " is-on" : ""}`} data-step={i} ref={(el) => (steps.current[i] = el)}>
              <span className="story-n" aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
              <Stage step={i} className="story-stage is-inline" />
            </li>
          ))}
        </ol>
        <div className="story-pin">
          <Stage step={step} className="story-stage is-pinned" />
        </div>
      </div>
    </section>
  );
}

/** The picture for a step: the list (0, 1), your stages (2) or the email (3). */
function Stage({ step, className }) {
  return (
    <div className={className} data-step={step} aria-hidden="true">
      <div className="st-layer st-list">
        <p className="st-label">Opportunities</p>
        <ul>
          {ROWS.map((r, i) => (
            <li key={r.firm} className={`st-row${i === 0 ? " is-picked" : ""}`} style={{ "--i": i }}>
              <span className="st-text">
                <strong>
                  {r.firm}
                  {r.isNew && <span className="st-new">New</span>}
                </strong>
                <span>{r.title}</span>
              </span>
              <span className={`st-when${r.urgent ? " urgent" : ""}`}>{r.when}</span>
              <span className="st-status">
                <span className="st-todo">To do</span>
                <span className="st-applied">Applied</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="st-layer st-board">
        <p className="st-label">My applications</p>
        <div className="st-cols">
          {["Applied", "Online test", "Interview"].map((col, i) => (
            <div key={col} className="st-col">
              <span className="st-col-name">{col}</span>
              {i === 0 && <span className="st-card is-faint">Barclays</span>}
              {i === 1 && (
                <span className="st-card is-moving">
                  <strong>Goldman Sachs</strong>
                  <span className="st-due">Test due tomorrow</span>
                </span>
              )}
              {i === 2 && <span className="st-card is-faint">Morgan Stanley</span>}
            </div>
          ))}
        </div>
      </div>
      <div className="st-layer st-email">
        <p className="st-label">6:00 · Inbox</p>
        <div className="st-mail">
          <p className="st-from">Ahmad’s Trackr</p>
          <p className="st-subject">J.P. Morgan closes tomorrow, and 2 new spring weeks</p>
          <div className="st-mail-row urgent">
            <strong>Closes tomorrow</strong>
            <span>J.P. Morgan · Markets Spring Week</span>
          </div>
          <div className="st-mail-row">
            <strong>New</strong>
            <span>Citi · Spring Insight 2027</span>
          </div>
          <div className="st-mail-row">
            <strong>New</strong>
            <span>Nomura · Women in Markets</span>
          </div>
        </div>
      </div>
    </div>
  );
}
