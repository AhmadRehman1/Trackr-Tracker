import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../App.jsx";
import { FAMOUS, PAGE } from "../lib/constants.js";
import { daysUntil, describeWhen, displayTitle, nextDateOf } from "../lib/dates.js";
import { api, post } from "../lib/api.js";
import { store } from "../lib/storage.js";
import { campusOf } from "../lib/listings.js";
import { firmPath } from "../lib/firms.js";
import { InView, reducedMotion, stagger, Words } from "../lib/motion.jsx";
import Skyline, { Floors } from "./Skyline.jsx";
import Flight from "./Flight.jsx";
import { firmsOf, flightPlan } from "../lib/flight.js";
import { arrivalForSignup } from "../lib/arrival.js";
// The same file /signup.js loads (site/public/email-typo.js), so both forms catch the same slips.
import { suggestEmail } from "../../../public/email-typo.js";
import { justInPicks, liveNumbers, proofLine } from "../lib/live.js";
import { MAIL_FROM } from "../lib/constants.js";

const fame = (name) => (FAMOUS.test(name) ? 1 : 0);

/** The front page for visitors: the promise and sign-up, a flight through the City, the real product, firms, and what's coming up. */
// The hero is all there at first paint, with its real numbers: the Worker
// sends the same markup in the page's HTML (site/src/seo.js, heroHtml), and
// nothing in it fades or rises in. Keep the two in step.
export default function Landing() {
  const { data } = useApp();
  // On /city, someone with a tracker sees their own applications lit, and no sign-up form.
  const token = PAGE === "city" ? store("tracker-token") : null;
  const own = useOwn(token);
  const open = data ? data.listings.filter((l) => l.active) : null;
  const numbers = data ? liveNumbers(data.listings, data.firstUpload) : null;
  // Worked out once: a refresh of the list mid-visit doesn't rebuild the City under you.
  const city = useMemo(() => {
    if (!data || own === undefined) return null;
    const firms = firmsOf(data.listings);
    const plan = flightPlan(firms, own);
    for (const { l, k } of plan.mine) firms.find((f) => f.name === l.company).floors[k].mine = true;
    return { firms, plan };
  }, [!!data, own === undefined]);
  const proof = numbers ? proofLine(numbers.listed, data.lastChecked) : null;
  return (
    <div className="landing" id="landing">
      {/* One picture of the City behind the hero and the flight on through it. */}
      <div className="city night">
      {city ? <Skyline {...city} /> : <div className="hero-sky" aria-hidden="true"><div className="sky-pin" /></div>}
      <section className="hero night" id="hero" aria-labelledby="hero-title">
        <div className="hero-head">
          <p className="kicker live-line">
            <span>Free for UK students</span>
            {numbers?.fresh ? <span className="live-new">{numbers.fresh} new this week</span> : null}
          </p>
          <h1 id="hero-title">
            Spring weeks, internships and placements, <span className="hero-mark">in one place.</span>
          </h1>
          <p className="hero-intro">Track your applications and get a reminder before deadlines.</p>
        </div>
        <div className="hero-copy">
          {token ? (
            <a className="button city-back" href="/">
              Open your tracker
            </a>
          ) : (
            <>
              <JoinForm proof={proof} />
              <PasteForm />
            </>
          )}
          <a className="browse-open" href={numbers?.taking ? "/opportunities?type=all&open-now=1" : "/opportunities?type=all"}>
            {numbers?.taking ? `Browse open programmes (${numbers.taking.toLocaleString("en-GB")})` : "Browse programmes"}
          </a>
        </div>
        <div className="hero-river">
          <p className="hero-key">Each tower is a firm, each floor a programme: lit if it’s open, red if it closes within a week.</p>
          <HeroStats numbers={numbers} />
          <JustIn picks={data ? justInPicks(data.listings, data.firstUpload) : []} />
        </div>
      </section>
      {city && <Flight plan={city.plan} />}
      </div>
      <section className="product" aria-labelledby="product-title">
        <h2 className="section-title words-scroll" id="product-title">
          <Words text="Every application, and what it needs next." />
        </h2>
        <figure className="shot hero-shot">
          <picture>
            <source srcSet="/shots/app-phone-dark.webp" width="390" height="633" media="(max-width: 560px) and (prefers-color-scheme: dark)" />
            <source srcSet="/shots/app-phone-light.webp" width="390" height="633" media="(max-width: 560px)" />
            <source srcSet="/shots/app-desktop-dark.webp" media="(prefers-color-scheme: dark)" />
            <img src="/shots/app-desktop-light.webp" width="1040" height="1070" loading="lazy" alt="The tracker on a laptop: a summary of your applications, what’s due next, and each one on a board by stage: applied, online test and interview." />
          </picture>
        </figure>
      </section>
      <Firms open={open} />
      <ComingUp open={open} />
    </div>
  );
}

/** What the tracker on this device is going for, { listing key: status }: undefined while it's fetched, null without one (or if it can't be). */
function useOwn(token) {
  const [own, setOwn] = useState(token ? undefined : null);
  useEffect(() => {
    if (!token) return;
    api(token, "GET", "/api/me").then(
      (res) => setOwn(Object.fromEntries(Object.entries(res.progress ?? {}).map(([key, p]) => [key, p.status]))),
      () => setOwn(null),
    );
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return own;
}

// How long each listing shows on the "New this week" card.
const JUST_IN_MS = 4000;

/**
 * Real listings that opened this week, on a card under the sign-up box:
 * the list is live, not a picture. It goes through up to six
 * (well-known firms first, taking applications, closing soonest), each
 * rising in, with a rail along its foot filling until the next. It holds
 * still while the pointer or focus is on it, while it's off the screen or
 * the tab is hidden, and always with reduced motion. Each links to that
 * firm on the list.
 */
function JustIn({ picks }) {
  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(false);
  const touch = useRef(null);
  const [seen, setSeen] = useState(true);
  const box = useRef(null);
  const turning = picks.length > 1 && !held && seen && !reducedMotion();
  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver !== "function") return;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting && !document.hidden));
    io.observe(el);
    const onHide = () => setSeen(!document.hidden);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [picks.length > 0]);
  useEffect(() => {
    if (!turning) return;
    const t = setTimeout(() => setAt((i) => (i + 1) % picks.length), JUST_IN_MS);
    return () => clearTimeout(t);
  }, [turning, at, picks.length]);
  if (!picks.length) return null;
  const n = picks.length;
  const pick = picks[at % n];
  const when = describeWhen(pick);
  const go = (step) => setAt((i) => (i + step + n) % n);
  const hold = { onMouseEnter: () => setHeld(true), onMouseLeave: () => setHeld(false), onFocus: () => setHeld(true), onBlur: () => setHeld(false) };
  // A swipe sideways on a phone moves through them too.
  const swipe = {
    onTouchStart: (e) => (touch.current = e.touches[0].clientX),
    onTouchEnd: (e) => {
      const dx = e.changedTouches[0].clientX - (touch.current ?? e.changedTouches[0].clientX);
      if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
      touch.current = null;
    },
  };
  return (
    <section
      ref={box}
      className={`just-in${turning ? " is-turning" : ""}`}
      aria-roledescription="carousel"
      aria-label="New this week"
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          go(e.key === "ArrowRight" ? 1 : -1);
        }
      }}
      {...hold}
      {...swipe}
    >
      <div className="just-in-head">
        <span className="just-in-label">New this week</span>
        {n > 1 && (
          <span className="just-in-nav">
            <button type="button" className="just-in-step press" onClick={() => go(-1)}>
              <span aria-hidden="true">‹</span>
              <span className="visually-hidden">Previous</span>
            </button>
            <span className="just-in-count" aria-live="polite">
              {(at % n) + 1} of {n}
            </span>
            <button type="button" className="just-in-step press" onClick={() => go(1)}>
              <span aria-hidden="true">›</span>
              <span className="visually-hidden">Next</span>
            </button>
          </span>
        )}
      </div>
      {/* The first is there at first paint; the ones after it rise in. */}
      <a key={pick.key} className={at ? "just-in-body is-next" : "just-in-body"} href={`/opportunities?q=${encodeURIComponent(pick.company)}`}>
        <strong>{pick.company}</strong>
        <span className="just-in-title">{displayTitle(pick)}</span>
        {when && <span className={`just-in-when${when.urgent ? " urgent" : ""}`}>{when.label}</span>}
      </a>
      <span key={`rail-${at}`} className="just-in-rail" style={{ "--ms": `${JUST_IN_MS}ms` }} aria-hidden="true" />
    </section>
  );
}

// What was done in the sign-up form the Worker sent before the app replaces
// it: read by main.jsx just before it renders, used once by JoinForm, and
// kept nowhere else.
let typed = null;
export function keepTyped() {
  const form = document.getElementById("join-form");
  if (!form) return;
  // `pressed`: vt.js held a press for us.
  typed = { email: form.email.value, trap: form.trap.value, pressed: "pressed" in form.dataset, focused: document.activeElement === form.email };
  delete form.dataset.waits; // the app is here, so nothing's missing
}

function JoinForm({ proof }) {
  const { joinNote, setJoinNote } = useApp();
  const [busy, setBusy] = useState(false);
  const email = useRef(null);
  const askedAbout = useRef("");
  const fixButton = useRef(null);
  // The "Send to …" button takes the focus when it appears, so a keyboard user lands on it.
  useEffect(() => {
    if (joinNote?.fix) fixButton.current?.focus();
  }, [joinNote]);
  // Before it's on the screen: their address (and the cursor, at its end) back where they were, and a press they'd made sent.
  useLayoutEffect(() => {
    if (!typed) return;
    const { form } = email.current;
    const was = typed;
    typed = null;
    form.email.value = was.email;
    form.trap.value = was.trap;
    if (was.focused) form.email.focus({ preventScroll: true });
    if (was.pressed) form.querySelector("#join-button").click();
  }, []);
  const onSubmit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const address = form.email.value.trim();
    if (!address || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address)) {
      setJoinNote({ text: address ? "That email address doesn't look right. Check it and try again." : "Enter your email address.", tone: "error", invalid: true });
      email.current?.focus();
      return;
    }
    // "Did you mean …@gmail.com?" (/email-typo.js, shared with /signup.js): asked once per address.
    const meant = address === askedAbout.current ? null : suggestEmail(address);
    if (meant) {
      askedAbout.current = address;
      setJoinNote({ text: `Did you mean ${meant}?`, after: ` Or send it again to use ${address} as it is.`, fix: meant, tone: "error" });
      return;
    }
    setBusy(true);
    setJoinNote({ text: "Sending…", tone: "" });
    try {
      const { ok, data } = await post("/api/login", { email: address, trap: form.trap.value, from: arrivalForSignup() });
      setJoinNote(
        ok
          ? { text: data.repeat ? data.message : `${data.message ?? "Check your inbox."} It’s from ${MAIL_FROM}. ${sentTip(address)}`, tone: "ok" }
          : { text: data.error ?? "Couldn't send that. Try again in a minute.", tone: "error" },
      );
    } catch {
      setJoinNote({ text: "Couldn't send that: check your connection and try again.", tone: "error" });
    } finally {
      setBusy(false);
    }
  };
  const note = joinNote ?? { text: "We’ll email you a link to sign in. No password needed.", tone: "" };
  return (
    <>
      <form className="join-form" id="join-form" noValidate onSubmit={onSubmit}>
        <div className="join-field">
          <label htmlFor="join-email">Email address</label>
          <p className="hint" id="join-email-hint">
            Any email address works
          </p>
          {/* While the address is wrong, the field says so and points to the note that explains why (as /signup does). */}
          <input
            id="join-email"
            name="email"
            ref={email}
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="name@example.com"
            aria-describedby={joinNote?.invalid ? "join-email-hint join-note" : "join-email-hint"}
            aria-invalid={joinNote?.invalid ? "true" : undefined}
            onInput={() => joinNote?.invalid && setJoinNote(null)}
            required
          />
        </div>
        {/* Hidden from people; bots fill it in. */}
        {/* Not "website": Safari's AutoFill fills that from your contact card, and real people looked like bots. */}
        <input className="trap" name="trap" tabIndex={-1} autoComplete="off" aria-hidden="true" hidden />
        <button type="submit" id="join-button" className="lift" disabled={busy}>
          Get my tracker
        </button>
      </form>
      <p className="join-proof" id="join-proof">
        {proof}
      </p>
      {/* Only a changed note fades in: the first one is there at first paint. */}
      <p key={note.text} id="join-note" className={`join-note${joinNote ? " a-fade" : ""} ${note.tone}`.trim()} role="status" aria-live="polite">
        {note.text}
        {note.fix && (
          <>
            {" "}
            <button
              type="button"
              className="link-button"
              ref={fixButton}
              onClick={(e) => {
                const form = e.currentTarget.ownerDocument.getElementById("join-form");
                form.email.value = note.fix;
                form.requestSubmit();
              }}
            >
              Send to {note.fix}
            </button>
            {note.after}
          </>
        )}
      </p>
      <p className="hint signup-legal">
        By signing up you agree to our <a href="/terms">terms</a> and <a href="/privacy">privacy policy</a>.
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

/** The live numbers, as they are: no counting up (the Worker sends them in the HTML). */
function HeroStats({ numbers }) {
  const stats = [
    [numbers?.listed, "listed"],
    [numbers?.taking, "taking applications"],
    [numbers?.firms, "firms"],
  ];
  return (
    <dl id="hero-stats" className="hero-stats">
      {stats.map(([n, label]) => (
        <div className="hero-stat" key={label}>
          <dt>{label}</dt>
          <dd>{n === undefined || n === null ? <span className="sk sk-word" aria-hidden="true" /> : n.toLocaleString("en-GB")}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The firms as the board in a lobby: the best known first, each with its floors and how many programmes it has. */
function Firms({ open }) {
  const all = open ? firmsOf(open).sort((a, b) => fame(b.name) - fame(a.name) || b.floors.length - a.floors.length || a.name.localeCompare(b.name)) : null;
  const shown = all?.slice(0, 24);
  const rest = all ? all.length - shown.length : 0;
  return (
    <section className="firms" aria-label="Firms on the tracker">
      <InView as="h2" className="section-title a-view">
        Firms with programmes listed today
      </InView>
      {/* Keyed on loading so the names reveal when they arrive, even if the list was already on screen. */}
      <InView as="ul" key={shown ? "names" : "loading"} id="firm-list" className="directory a-view-list pop" margin="-40px">
        {shown
          ? shown.map(({ name, floors }, i) => (
              <li key={name} style={stagger(i, 14)}>
                <a href={firmPath(name) ?? `/opportunities?q=${encodeURIComponent(name)}`}>
                  <Floors states={floors.map((f) => f.state)} />
                  <span className="directory-name">{name}</span>
                  <span className="directory-n">{floors.length}</span>
                </a>
              </li>
            ))
          : Array.from({ length: 8 }, (_, i) => <li key={i} className="sk sk-word" />)}
      </InView>
      {rest > 0 && (
        <a href="/firms" className="directory-more">
          See all {all.length} firms
        </a>
      )}
    </section>
  );
}

/** Where to look if the link doesn't turn up: university inboxes hold new senders. */
function sentTip(address) {
  return /\.(ac\.uk|edu)$/i.test(address)
    ? "Not there? University email often holds new senders in Junk or Quarantine, so check there, or use a personal Gmail or iCloud address."
    : "Check your spam folder if it’s not there in a minute.";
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
        <p>
          The next closing dates, live. <a href="/closing">See what’s closing, day by day</a>, or <a href="/opening">what opens next</a>.
        </p>
      </InView>
      {listed && <Closings listings={listed} />}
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
          {listed ? `See all ${listed.length.toLocaleString("en-GB")}` : "See all"}
        </a>
      </div>
    </section>
  );
}

const AHEAD = 42;
const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" });

/** How many programmes close on each of the next six weeks' days: a column a day, a floor a programme. */
function Closings({ listings }) {
  const [at, setAt] = useState(null);
  const days = Array.from({ length: AHEAD }, (_, i) => ({ i, date: DAY.format(new Date(Date.now() + i * 86_400_000)), n: 0 }));
  for (const l of listings) {
    const d = l.deadline ? daysUntil(l.deadline) : -1;
    if (d >= 0 && d < AHEAD) days[d].n++;
  }
  const max = Math.max(...days.map((d) => d.n));
  if (!max) return null;
  const busiest = days.find((d) => d.n === max);
  const shown = at ?? busiest;
  return (
    <figure className="closings night">
      <figcaption>
        <strong>{shown.n}</strong> {shown.n === 1 ? "programme closes" : "programmes close"} {shown.i === 0 ? "today" : shown.i === 1 ? "tomorrow" : `on ${shown.date}`}
        {!at && <span>, the busiest day in the next six weeks</span>}
      </figcaption>
      <ol onMouseLeave={() => setAt(null)}>
        {days.map((d) => (
          <li key={d.i} className={`${d.i <= 7 ? "is-hot" : ""}${shown === d || shown.i === d.i ? " is-at" : ""}`} onMouseEnter={() => setAt(d)} onClick={() => setAt(d)}>
            <span className="closings-bar" style={{ height: `${(d.n / max) * 100}%` }} />
            <span className={d.i % 7 ? "visually-hidden" : "closings-day"}>
              {d.i ? d.date.replace(/^\w+,? /, "") : "Today"}
              <span className="visually-hidden">: {d.n}</span>
            </span>
          </li>
        ))}
      </ol>
      <p className="closings-key">
        <span className="is-hot">Closes within a week</span>
        <span>Closes later</span>
      </p>
    </figure>
  );
}
