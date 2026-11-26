import { useRef, useState } from "react";
import { useApp } from "../App.jsx";
import { FAMOUS } from "../lib/constants.js";
import { describeWhen, displayTitle, isOpenNow, nextDateOf } from "../lib/dates.js";
import { post } from "../lib/api.js";
import { campusOf } from "../lib/listings.js";
import { firmPath } from "../lib/firms.js";
import { CountUp, InView, stagger, Words } from "../lib/motion.jsx";
import Story from "./Story.jsx";
import { arrival } from "../lib/arrival.js";

const fame = (name) => (FAMOUS.test(name) ? 1 : 0);

/** The front page for visitors: the promise and sign-up, the real product, firms, and what's coming up. */
export default function Landing() {
  const { data } = useApp();
  const open = data ? data.listings.filter((l) => l.active) : null;
  return (
    <div className="landing" id="landing">
      <section className="hero" id="hero" aria-labelledby="hero-title">
        <div className="hero-head">
          <p className="kicker a-rise" style={stagger(0)}>
            For UK university students. Free.
          </p>
          <h1 id="hero-title" className="words-in">
            <Words text="Spring weeks, internships and placements, in one place." />
          </h1>
        </div>
        <div className="hero-copy">
          <p className="lede a-rise" style={stagger(3)}>
            Ahmad’s Trackr gathers listings from The Trackr, TargetJobs, Higherin and over 100 firms’ own careers sites, checked every morning. Keep track of what you’ve applied to, and get an email before anything closes.
          </p>
          <div className="a-rise" style={stagger(4.5)}>
            <JoinForm />
            <PasteForm />
          </div>
        </div>
        <figure className="shot hero-shot a-hero-shot">
          <picture>
            <source srcSet="/shots/app-phone-dark.png" media="(max-width: 560px) and (prefers-color-scheme: dark)" />
            <source srcSet="/shots/app-phone-light.png" media="(max-width: 560px)" />
            <source srcSet="/shots/app-desktop-dark.png" media="(prefers-color-scheme: dark)" />
            <img src="/shots/app-desktop-light.png" width="720" height="530" alt="The tracker on a laptop: listings with deadlines, and applications marked as applied, online test and interview." />
          </picture>
        </figure>
        <HeroStats open={open} />
      </section>
      <Firms open={open} />
      <Story />
      <ComingUp open={open} />
    </div>
  );
}

function JoinForm() {
  const { joinNote, setJoinNote } = useApp();
  const [busy, setBusy] = useState(false);
  const email = useRef(null);
  const onSubmit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const address = form.email.value.trim();
    if (!address || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address)) {
      setJoinNote({ text: address ? "That email address doesn't look right. Check it and try again." : "Enter your email address.", tone: "error" });
      email.current?.focus();
      return;
    }
    setBusy(true);
    setJoinNote({ text: "Sending…", tone: "" });
    try {
      const { ok, data } = await post("/api/login", { email: address, name: form.name.value.trim() || undefined, trap: form.trap.value, from: arrival() });
      setJoinNote(
        ok
          ? { text: data.repeat ? data.message : `${data.message ?? "Check your inbox."} ${sentTip(address)}`, tone: "ok" }
          : { text: data.error ?? "Couldn't send that. Try again in a minute.", tone: "error" },
      );
    } catch {
      setJoinNote({ text: "Couldn't send that: check your connection and try again.", tone: "error" });
    } finally {
      setBusy(false);
    }
  };
  const note = joinNote ?? { text: "No password. We email you a private link. Signed up before? Use the same box.", tone: "" };
  return (
    <>
      <form className="join-form" id="join-form" noValidate onSubmit={onSubmit}>
        <div className="join-field join-name">
          <label htmlFor="join-name">
            First name <span className="optional">(optional)</span>
          </label>
          <input id="join-name" name="name" type="text" autoComplete="given-name" maxLength={40} />
        </div>
        <div className="join-field">
          <label htmlFor="join-email">Email</label>
          <input id="join-email" name="email" ref={email} type="email" inputMode="email" autoComplete="email" placeholder="you@uni.ac.uk" required />
        </div>
        {/* Hidden from people; bots fill it in. */}
        {/* Not "website": Safari's AutoFill fills that from your contact card, and real people looked like bots. */}
        <input className="trap" name="trap" tabIndex={-1} autoComplete="off" aria-hidden="true" hidden />
        <button type="submit" id="join-button" className="lift" disabled={busy}>
          Get my tracker
        </button>
      </form>
      <p key={note.text} id="join-note" className={`join-note a-fade ${note.tone}`.trim()} role="status" aria-live="polite">
        {note.text}
      </p>
      <p className="hint signup-legal">
        By signing up you agree to the <a href="/terms">terms</a>. The <a href="/privacy">privacy policy</a> explains what’s kept and how to delete it.
      </p>
    </>
  );
}

/** Opened from the home screen without a link (e.g. installed from the front page): paste the link from the email. */
function PasteForm() {
  const { setJoinNote } = useApp();
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  if (!standalone) return null;
  return (
    <form
      className="paste-form"
      onSubmit={(e) => {
        e.preventDefault();
        const t = /#(?:.*&)?t=([A-Za-z0-9_-]{20,})/.exec(e.currentTarget.link.value)?.[1];
        if (!t) {
          setJoinNote({ text: "That doesn't look like a tracker link. Copy the whole link from the email.", tone: "error" });
          return;
        }
        location.hash = `t=${t}`;
      }}
    >
      <label htmlFor="paste-link">Got the email? Paste your link here to open it in this app:</label>
      <div className="paste-row">
        <input id="paste-link" name="link" type="url" inputMode="url" placeholder="https://ahmadstrackr.me/#t=…" />
        <button type="submit">Open</button>
      </div>
    </form>
  );
}

function HeroStats({ open: all }) {
  // Campus events are left out, as in the list (until you pick that university).
  const open = all?.filter((l) => !campusOf(l));
  const firms = open ? new Set(open.map((l) => l.company)).size : null;
  const stats = [
    [open?.length, "listed"],
    [open?.filter(isOpenNow).length, "taking applications"],
    [firms, "firms"],
  ];
  return (
    <dl id="hero-stats" className="hero-stats a-rise" style={stagger(6)}>
      {stats.map(([n, label]) => (
        <div className="hero-stat" key={label}>
          <dt>{label}</dt>
          <dd>{n === undefined || n === null ? <span className="sk sk-word" aria-hidden="true" /> : <CountUp to={n} />}</dd>
        </div>
      ))}
    </dl>
  );
}

function Firms({ open }) {
  // Best-known names first, then the rest, as a sample.
  const all = open ? [...new Set(open.map((l) => l.company))] : null;
  const names = all ? all.sort((a, b) => fame(b) - fame(a) || a.localeCompare(b)).slice(0, 12) : null;
  const rest = all ? all.length - names.length : 0;
  return (
    <section className="firms" aria-label="Firms on the tracker">
      <InView as="h3" className="a-view">
        Firms with programmes listed today
      </InView>
      {/* Keyed on loading so the names reveal when they arrive, even if the list was already on screen. */}
      <InView as="ul" key={names ? "names" : "loading"} id="firm-list" className="a-view-list pop" margin="-40px">
        {names
          ? [...names.map((n, i) => (
              <li key={n} style={stagger(i, 14)}>
                <a href={firmPath(n) ?? `/opportunities?q=${encodeURIComponent(n)}`}>{n}</a>
              </li>
            )),
            rest > 0 && (
              <li key="more" className="more" style={stagger(names.length, 14)}>
                and {rest} more
              </li>
            )]
          : Array.from({ length: 8 }, (_, i) => <li key={i} className="sk sk-word" />)}
      </InView>
    </section>
  );
}

/** Where to look if the link doesn't turn up: university inboxes hold new senders. */
function sentTip(address) {
  return /\.(ac\.uk|edu)$/i.test(address)
    ? "Not there? University email often holds new senders in Junk or Quarantine, so check there, or use a personal Gmail or iCloud address."
    : "Not there in a minute? Check Junk or Spam (and Promotions in Gmail).";
}

function ComingUp({ open }) {
  // The next application deadlines, soonest first, so the front page leads
  // with programmes to apply to rather than event days; events only fill in
  // when fewer than five deadlines are coming. One university's campus events
  // mean little to everyone else, so they're left out (and from the count).
  const listed = open?.filter((l) => !campusOf(l));
  const soonest = (a, b) => nextDateOf(a).localeCompare(nextDateOf(b));
  const upcoming = listed
    ? [
        ...listed.filter((l) => l.deadline && nextDateOf(l) === l.deadline).sort(soonest),
        ...listed.filter((l) => nextDateOf(l) && nextDateOf(l) !== l.deadline).sort(soonest),
      ].slice(0, 5)
    : null;
  return (
    <section className="upcoming" aria-labelledby="closing-title">
      <InView className="upcoming-copy a-view">
        <h2 className="section-title words-scroll" id="closing-title">
          <Words text="What’s coming up" />
        </h2>
        <p>The next closing dates, live. Each one links to the firm’s own page.</p>
      </InView>
      <div className="closing">
        <InView as="ol" key={upcoming ? "list" : "loading"} id="preview-list" className="preview-list a-view-list">
          {upcoming
            ? upcoming.map((l, i) => {
                const when = describeWhen(l);
                const link = /^https?:\/\//i.test(l.url ?? "") ? { href: l.url, target: "_blank", rel: "noopener noreferrer" } : {};
                return (
                  <li key={l.key} style={stagger(i)}>
                    <a {...link}>
                      <span className="preview-text">
                        <strong>{l.company}</strong>
                        <span>{displayTitle(l)}</span>
                      </span>
                      <span className={`preview-when${when?.urgent ? " urgent" : when?.soon ? " soon" : ""}`}>{when?.label ?? ""}</span>
                    </a>
                  </li>
                );
              })
            : Array.from({ length: 5 }, (_, i) => (
                <li key={i} className="skeleton">
                  <span className="sk" style={{ width: "45%" }} />
                  <span className="sk" style={{ width: "80%" }} />
                </li>
              ))}
        </InView>
        <a href="/opportunities" id="preview-more" className="preview-more">
          {listed ? `See all ${listed.length}` : "See all"}
        </a>
      </div>
    </section>
  );
}
