import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useApp } from "../App.jsx";
import { STATUS_LABELS } from "../lib/constants.js";
import { SORTS } from "../lib/listings.js";
import { ACTIVE, CLOSED, floorOf } from "../lib/board.js";
import { daysUntil, formatDate } from "../lib/dates.js";
import { useDragToStage } from "../lib/drag.js";
import { store } from "../lib/storage.js";
import { flash, Reveal, reducedMotion, useGlide } from "../lib/motion.jsx";
import Quiet from "./Quiet.jsx";
import BoardCard, { openCards } from "./BoardCard.jsx";
import { SkeletonCard } from "./Card.jsx";

// Said once under a stage's heading, not on every card in it.
const STAGE_NOTES = { online_test: "Tests usually expire 2–7 days after the invite." };
// What an empty stage is for (wide screens show every stage, so the board keeps its shape).
const STAGE_EMPTY = {
  applied: "Nothing applied for yet. Set a listing to Applied and it lands here.",
  online_test: "No tests yet. When an invite arrives, paste it above.",
  interview: "No interviews yet. When you’re invited, paste the email above.",
  offer: "No offers yet. This is where they land.",
};

// Asked once, when there are applications to share reply times from.
const OFFER_FROM = 3;
// A season worth a picture: this many applications.
const RECAP_FROM = 5;

/** A stage as a tower: a floor for each application in it, red when its date is within a week, lit when it's later. The words beside it say the same. */
function Tower({ floors }) {
  return (
    <span className="stage-tower" aria-hidden="true">
      {[...floors].sort((a, b) => b - a).map((f, i) => (
        <i key={i} data-floor={f} />
      ))}
    </span>
  );
}

/** My applications: what you're still in for, one column per stage. Cards are dragged between stages, or moved with their own menu, and glide to their place. */
export default function Pipeline() {
  const { data, updateView, saveProgress, showToast, demo, setSettingsOpen } = useApp();
  // Your own calendar feed is in Settings, where few people look.
  const openCalendar = () => {
    setSettingsOpen(true);
    // Once Settings has opened (Reveal grows it), or the scroll aims at where the box was.
    requestAnimationFrame(() =>
      requestAnimationFrame(async () => {
        const box = document.getElementById("calendar-box");
        await Promise.allSettled((box?.closest(".settings")?.parentElement?.getAnimations?.() ?? []).map((a) => a.finished));
        box?.scrollIntoView({ block: "center", behavior: reducedMotion() ? "auto" : "smooth" });
        document.getElementById("cal-apple")?.focus({ preventScroll: true });
      }),
    );
  };
  const mine = useRef(null);
  const board = useRef(null);
  const [showClosed, setShowClosed] = useState(false);
  // The card whose date is being typed keeps its place until you're done:
  // the stage is in date order, and a card moving mid-date is hard to follow.
  const [held, setHeld] = useState(null);
  useGlide(board);

  // The one way a card changes stage: the menu, "Move to …" and a drag all come here.
  const now = useRef(data);
  now.current = data;
  const moved = useRef(null);
  const move = useCallback(
    (listing, to) => {
      const key = listing.key;
      const { status = "not_started", nextStep = null } = now.current.progress[key] ?? {};
      if (to === status) return;
      const focus = document.activeElement;
      moved.current = { key, focus: !!document.getElementById(`card-${key}`)?.contains(focus) && focus.matches(":focus-visible") };
      saveProgress(key, { status: to });
      // A test or an interview needs its date (and its practice): the card opens on them.
      const opened = ["online_test", "interview"].includes(to) && !openCards.has(key);
      if (opened) openCards.add(key);
      showToast(`${listing.company} moved to ${STATUS_LABELS[to]}.`, () => {
        if (opened) openCards.delete(key);
        moved.current = { key };
        saveProgress(key, { status, nextStep });
      });
    },
    [saveProgress, showToast],
  );
  // The moved card in its new stage: outlined, and still holding the focus if a keyboard moved it.
  useLayoutEffect(() => {
    const m = moved.current;
    if (!m) return;
    moved.current = null;
    const el = document.getElementById(`card-${m.key}`);
    if (!el) return;
    flash(el);
    if (m.focus) el.querySelector("select")?.focus();
  });

  // "Paste an invite email" (Invite.jsx): its code comes on its own, once the
  // board is up, so it's there offline too. null: closed, else the email it opens with.
  const [invite, setInvite] = useState(null);
  const [Invite, setInviteCode] = useState(null);
  const loadInvite = useCallback(() => import("./Invite.jsx").then((m) => setInviteCode(() => m.default)), []);
  useEffect(() => {
    const t = setTimeout(() => loadInvite().catch(() => {}), 1200); // tried again when it's asked for
    return () => clearTimeout(t);
  }, [loadInvite]);
  const openInvite = useCallback(
    (text = "") => {
      setInvite(text);
      loadInvite().catch(() => {
        setInvite(null);
        showToast("Couldn’t open that. Check your connection and try again.");
      });
    },
    [loadInvite, showToast],
  );
  // An email pasted anywhere on the board, not into a box, is meant for it.
  useEffect(() => {
    const onPaste = (e) => {
      if (e.target.closest?.("input, textarea, select, dialog, [contenteditable]") || document.querySelector("dialog[open]")) return;
      const text = e.clipboardData?.getData("text/plain") ?? "";
      if (text.trim().length > 80) openInvite(text);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [openInvite]);
  const onInvite = ({ listing, status, nextStep, note }) => {
    const { key, company } = listing;
    const before = { status: "not_started", nextStep: null, note: "", ...now.current.progress[key] };
    const added = note && !before.note.includes(note) ? { note: `${before.note ? `${before.note.trimEnd()}\n` : ""}${note}`.slice(0, 2000) } : {};
    moved.current = { key };
    saveProgress(key, { status, ...(nextStep && { nextStep }), ...added });
    const opened = ["online_test", "interview"].includes(status) && !openCards.has(key);
    if (opened) openCards.add(key);
    const day = nextStep ? `, ${formatDate(nextStep)}` : "";
    showToast(before.status === status ? `${company} saved: ${STATUS_LABELS[status]}${day}.` : `${company} moved to ${STATUS_LABELS[status]}${day}.`, () => {
      if (opened) openCards.delete(key);
      moved.current = { key };
      saveProgress(key, { status: before.status, nextStep: before.nextStep, note: before.note });
    });
    // Once it has glided to its new stage: before that, it isn't where it will be.
    setTimeout(() => document.getElementById(`card-${key}`)?.scrollIntoView({ block: "start", behavior: reducedMotion() ? "auto" : "smooth" }), reducedMotion() ? 0 : 480);
  };

  // "Share your season" (Recap.jsx), fetched when it's asked for.
  const [recap, setRecap] = useState(false);
  const [Recap, setRecapCode] = useState(null);
  const openRecap = () => {
    setRecap(true);
    if (!Recap)
      import("./Recap.jsx").then(
        (m) => setRecapCode(() => m.default),
        () => {
          setRecap(false);
          showToast("Couldn’t open that. Check your connection and try again.");
        },
      );
  };

  // The plan for the next online test (TestPlan.jsx), fetched only by someone who has one coming.
  const [TestPlan, setPlanCode] = useState(null);
  const [planFailed, setPlanFailed] = useState(false);
  const wantsPlan = !!data && Object.values(data.progress).some((p) => p.status === "online_test" && p.nextStep);
  useEffect(() => {
    if (wantsPlan && !TestPlan) import("./TestPlan.jsx").then((m) => setPlanCode(() => m.default), () => setPlanFailed(true));
  }, [wantsPlan, TestPlan]);

  const dragging = useDragToStage(mine, (key, to) => {
    const listing = now.current.listings.find((l) => l.key === key);
    if (listing) move(listing, to);
  });

  if (!data) {
    return (
      <section id="mine" ref={mine} role="tabpanel" aria-labelledby="tab-mine">
        <ol className="cards">{Array.from({ length: 3 }, (_, i) => <SkeletonCard key={i} />)}</ol>
      </section>
    );
  }
  const statusOf = (key) => data.progress[key]?.status ?? "not_started";
  const sortDate = (key) => (held?.key === key ? held.nextStep : data.progress[key]?.nextStep) ?? "9999";
  const tracked = data.listings.filter((l) => statusOf(l.key) !== "not_started");
  const byNextStep = (a, b) => sortDate(a.key).localeCompare(sortDate(b.key)) || SORTS.date(a, b);
  const stages = Object.fromEntries([...ACTIVE, ...CLOSED].map((s) => [s, tracked.filter((l) => statusOf(l.key) === s).sort(byNextStep)]));
  const floors = (status) => stages[status].map((l) => floorOf(data.progress[l.key]));
  const active = ACTIVE.some((s) => stages[s].length);
  const closed = CLOSED.reduce((n, s) => n + stages[s].length, 0);

  const testAhead = !planFailed && stages.online_test.some((l) => data.progress[l.key].nextStep && daysUntil(data.progress[l.key].nextStep) >= 0);

  const onFocus = (e) => {
    const key = e.target.type === "date" && e.target.closest("[data-card]")?.dataset.card;
    if (key) setHeld({ key, nextStep: data.progress[key]?.nextStep });
  };
  const onBlur = () => held && setHeld(null);

  const stage = (status) => {
    const items = stages[status];
    const soon = floors(status).filter((f) => f === 2).length;
    return (
      <section key={status} id={`stage-${status}`} data-stage={status} data-flip={`stage-${status}`} className={`stage stage-${status}${items.length ? "" : " is-empty"} a-fade`} aria-labelledby={`stage-${status}-h`}>
        <div className="stage-head">
          <Tower floors={floors(status)} />
          <h2 id={`stage-${status}-h`}>
            {STATUS_LABELS[status]}
            <span key={items.length} className="count a-tick">
              {" "}
              {items.length}
            </span>
          </h2>
          {soon > 0 && <p className="stage-soon">{soon} this week</p>}
        </div>
        {STAGE_NOTES[status] && items.length > 0 && (
          <p className="stage-note">
            {STAGE_NOTES[status]}
            {status === "online_test" && (
              <>
                {" "}
                <a href="/practice">Practise with timed drills</a>
              </>
            )}
          </p>
        )}
        {items.length ? (
          <ol className="cards">
            {items.map((l, i) => (
              <BoardCard key={l.key} listing={l} progress={data.progress[l.key]} onMove={move} saveProgress={saveProgress} showToast={showToast} index={i} demo={demo} emailsOff={data.me?.emailsOn === false} />
            ))}
          </ol>
        ) : (
          <p className="stage-empty">{STAGE_EMPTY[status] ?? "Nothing here yet."}</p>
        )}
      </section>
    );
  };

  return (
    <section id="mine" ref={mine} role="tabpanel" aria-labelledby="tab-mine" onFocusCapture={onFocus} onBlurCapture={onBlur}>
      {testAhead && (TestPlan ? <TestPlan data={data} demo={demo} openCalendar={openCalendar} /> : <div className="plan night is-waiting" aria-hidden="true" />)}
      <button type="button" id="invite-open" className="assistant-launcher invite-open press" aria-haspopup="dialog" onClick={() => openInvite()}>
        <span className="launcher-label">Paste an invite email</span>
        <span className="launcher-hint">Invited to a test or an interview? We’ll find the stage and the date.</span>
      </button>
      {invite !== null && Invite && (
        <Invite
          data={data}
          initial={invite}
          onSave={onInvite}
          onClose={() => {
            setInvite(null);
            requestAnimationFrame(() => document.getElementById("invite-open")?.focus({ preventScroll: true }));
          }}
        />
      )}
      <Quiet data={data} onMove={move} saveProgress={saveProgress} showToast={showToast} />
      {active && <StageBar stages={stages} floors={floors} />}
      {active && (
        <p className="board-key">
          <span className="key-hot">Date within a week</span>
          <span className="key-lit">Later date, or an offer</span>
          <span className="key-dim">No date yet</span>
          <span className="board-hint">Drag a card to its next stage, or use the menu on it.</span>
        </p>
      )}
      <div id="pipeline" ref={board}>
        {active ? (
          ACTIVE.map(stage)
        ) : (
          // Nothing tracked yet, or everything tracked is rejected or not interested: one empty state, two wordings.
          <div className="empty-board night a-fade">
            <p>{closed ? "Nothing in progress. Find the next one to apply for." : "Nothing here yet. Set a listing’s status to Applied (or anything else) and it shows up here, grouped by stage."}</p>
            <button type="button" className="button" onClick={() => updateView({ tab: "browse" })}>
              Browse opportunities
            </button>
            <ol className="climb" aria-hidden="true">
              {ACTIVE.map((s) => (
                <li key={s}>{STATUS_LABELS[s]}</li>
              ))}
            </ol>
          </div>
        )}
      </div>
      {closed > 0 && (
        <div className="closed-stages">
          <button type="button" className="closed-toggle" aria-expanded={showClosed} onClick={() => setShowClosed(!showClosed)}>
            <span className="apply-caret" aria-hidden="true"></span>
            Rejected and not interested <span className="count">{closed}</span>
          </button>
          <Reveal show={showClosed} className="closed-wrap">
            <div className="closed-board">{CLOSED.filter((s) => stages[s].length).map(stage)}</div>
          </Reveal>
        </div>
      )}
      {tracked.length >= RECAP_FROM && (
        <p className="recap-open">
          <button type="button" className="button quiet press" id="recap-open" onClick={openRecap}>
            Share your season
          </button>
          <span>A picture of how it’s going, with no firms named.</span>
        </p>
      )}
      {tracked.length >= OFFER_FROM && <ShareTimes />}
      {recap && Recap && (
        <Recap
          data={data}
          onClose={() => {
            setRecap(false);
            requestAnimationFrame(() => document.getElementById("recap-open")?.focus({ preventScroll: true }));
          }}
        />
      )}
      {/* While a card is being dragged: the two stages that aren't columns, at the foot of the screen. */}
      {dragging && (
        <div className="drop-tray" aria-hidden="true">
          {CLOSED.filter((s) => s !== dragging).map((s) => (
            <div key={s} data-stage={s}>
              {STATUS_LABELS[s]}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/**
 * Phones and tablets, where the stages are one under another: every stage and
 * its count, kept under the header, showing which one you're in. A tap goes
 * to it. (The address's # holds the tracker's link, so these aren't anchors.)
 */
function StageBar({ stages, floors }) {
  const bar = useRef(null);
  const [at, setAt] = useState(() => ACTIVE.find((s) => stages[s].length));
  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      // Hidden on wide screens, which show every stage at once.
      if (!bar.current?.offsetParent) return;
      const line = bar.current.getBoundingClientRect().bottom + 48;
      // The last stage whose heading has reached the bar.
      const shown = ACTIVE.map((s) => document.getElementById(`stage-${s}`)).filter((el) => el?.offsetParent);
      const reached = shown.filter((el) => el.getBoundingClientRect().top <= line);
      setAt((reached.at(-1) ?? shown[0])?.dataset.stage);
    };
    const onScroll = () => (frame ||= requestAnimationFrame(read));
    read();
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onScroll);
    };
  }, [stages]);
  return (
    <nav ref={bar} className="stage-bar" aria-label="Stages">
      {ACTIVE.map((s) => (
        <button
          key={s}
          type="button"
          disabled={!stages[s].length}
          aria-current={at === s && stages[s].length ? "true" : undefined}
          onClick={() => document.getElementById(`stage-${s}`)?.scrollIntoView({ block: "start", behavior: reducedMotion() ? "auto" : "smooth" })}
        >
          <span className="stage-bar-n">
            <Tower floors={floors(s)} />
            {stages[s].length}
          </span>{" "}
          {STATUS_LABELS[s]}
        </button>
      ))}
    </nav>
  );
}

/** Asks, once, whether to share reply times (Settings has the switch). Nothing's shared unless they say so. */
function ShareTimes() {
  const { data, demo, setData, call, showToast } = useApp();
  const [asked, setAsked] = useState(() => !!store("asked-timings"));
  if (demo || asked || !data?.me || data.me.shareTimings !== false) return null;
  const answer = async (yes) => {
    try {
      if (yes) {
        const me = await call("PUT", "/api/me/settings", { shareTimings: true });
        setData((d) => ({ ...d, me }));
        showToast("Thank you. You can turn it off in Settings.");
      }
      store("asked-timings", "1");
      setAsked(true);
    } catch {
      showToast("Couldn’t save that. Check your connection and try again.");
    }
  };
  return (
    <section className="share-times" aria-labelledby="share-times-h">
      <h2 id="share-times-h">How long do firms take to reply?</h2>
      <p>
        Share when your applications move on, and each firm’s page can say. We note the date you mark each stage, from now on. A figure shows once at least 5 people have shared one, and never says whose. Turn it off in Settings and your dates are deleted.
      </p>
      <p className="button-row">
        <button type="button" className="button quiet press" onClick={() => answer(true)}>
          Share my dates
        </button>
        <button type="button" className="link-button" onClick={() => answer(false)}>
          No thanks
        </button>
      </p>
    </section>
  );
}
