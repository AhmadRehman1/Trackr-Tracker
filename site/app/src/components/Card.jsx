import { memo, useRef, useState } from "react";
import { ADD_DATE_LABELS, NEXT_STAGE, NEXT_STEP_LABELS, STATUS_LABELS } from "../lib/constants.js";
import { checkedLabel, countdown, daysUntil, deadlineStatus, describeWhen, displayTitle, dueLabel, isRegisterInterest, notOpenYet, openedLabel, verifiedLabel } from "../lib/dates.js";
import { SOON_DAYS } from "../lib/constants.js";
import { isNew, statusMatches } from "../lib/listings.js";
import { firmPath } from "../lib/firms.js";
import { bestRun, firmDrills } from "../lib/firm-drills.js";
import { flash, Reveal, stagger, Words } from "../lib/motion.jsx";
import { signupHref } from "../lib/arrival.js";
import { firstYearsOf, WIDE_KINDS } from "../lib/tags.js";

// Which rows have their details or note box open, kept outside the cards: a
// row drawn again from scratch (the list regrouping, a tab switch, an update
// arriving just after you tap) opens as you left it, rather than snapping
// shut under your finger.
const openRows = new Set();
const openNotes = new Set();
// On the board: the date field and practice links, opened by hand.
const openDates = new Set();
const openPractice = new Set();

/** A boolean kept in one of the sets above, so it survives the card being drawn again. */
function useKept(set, key, initial = false) {
  const [on, setOn] = useState(() => initial || set.has(key));
  return [
    on,
    (next) => {
      if (next) set.add(key);
      else set.delete(key);
      setOn(next);
    },
  ];
}

/**
 * One listing: firm, title (linking to the firm's page), what it is, how to
 * apply, and your status, next-step date and note. In a list it glides to
 * its new place when the list changes, and between stages in My applications.
 */
function Card({ listing, progress, firstUpload, listStatus, saveProgress, showToast, index = 0, leaving = false, compact = false, board = false, showKind = true, demo = false, why = null, onTag = null }) {
  const status = progress?.status ?? "not_started";
  const when = describeWhen(listing);
  // Where it stands (open, may close early, rolling, closing date not confirmed, opening soon, closed): dates.js.
  const standing = deadlineStatus(listing);
  const [noteOpen, setNoteOpenState] = useState(() => !!progress?.note || openNotes.has(listing.key));
  const setNoteOpen = (open) => {
    if (open) openNotes.add(listing.key);
    else openNotes.delete(listing.key);
    setNoteOpenState(open);
  };
  const card = useRef(null);
  const [dateOpen, setDateOpen] = useKept(openDates, listing.key);
  const [practiceOpen, setPracticeOpen] = useKept(openPractice, listing.key);
  // In a firm's list a listing is one row; "Details" opens the rest.
  const [more, setMoreState] = useState(() => openRows.has(listing.key));
  const setMore = (open) => {
    if (open) openRows.add(listing.key);
    else openRows.delete(listing.key);
    setMoreState(open);
  };

  const setStatus = (next) => {
    // Undo goes back to the status the card showed, even after two quick changes.
    const before = status;
    saveProgress(listing.key, { status: next });
    // Moved to Online test, at a firm we have drills for: they show straight away.
    if (next === "online_test" && firmDrills(listing.company)) setPracticeOpen(true);
    // A brief accent outline, so you see which card changed.
    flash(card.current);
    // If the card is about to leave this list (or moves on the board), say where it went, with an undo.
    if (board || (listStatus && !statusMatches(next, listStatus))) {
      showToast(`${listing.company} moved to ${STATUS_LABELS[next]}.`, () => saveProgress(listing.key, { status: before }));
    }
  };
  const onStatus = (e) => setStatus(e.target.value);

  // A link to this listing on its firm's page, with a preview that names it, for group chats.
  const share = async () => {
    const url = new URL(firmPath(listing.company, listing.key), location.origin).toString();
    const title = `${listing.company}: ${displayTitle(listing)}`;
    const text = `${title}${when ? ` (${when.label.toLowerCase()})` : ""}. Found on Ahmad’s Trackr:`;
    try {
      if (navigator.share) return await navigator.share({ title, text, url });
      await navigator.clipboard.writeText(`${text} ${url}`);
      showToast("Link copied. Paste it into a group chat.");
    } catch {
      // Closed the share sheet, or copying isn't allowed.
    }
  };
  const shareButton = firmPath(listing.company) && (
    <button type="button" className="share-toggle" onClick={share}>
      Share<span className="visually-hidden"> {displayTitle(listing)}</span>
    </button>
  );

  // A wrong date, a dead link, a closed programme: sent with the listing named (Footer.jsx opens the form).
  const reportButton = (
    <button type="button" className="share-toggle" onClick={() => dispatchEvent(new CustomEvent("trackr:report", { detail: { key: listing.key, company: listing.company, title: displayTitle(listing) } }))}>
      Report a problem<span className="visually-hidden"> with {displayTitle(listing)}</span>
    </button>
  );

  // "Tell me when it opens": on anything not taking applications yet. Without
  // a tracker it's the way in: sign up, and the emailed link follows it.
  const following = !!progress?.follow;
  const opensLater =
    listing.active && notOpenYet(listing) && !(listing.deadline && daysUntil(listing.deadline) < 0) && !["not_interested", "rejected"].includes(status);
  const onFollow = () => {
    saveProgress(listing.key, { follow: !following });
    showToast(following ? `No email when ${listing.company} opens, then.` : `We’ll email you the morning ${listing.company} opens.`);
  };
  const followButton =
    opensLater &&
    (demo ? (
      <a className="follow-toggle" href={`${signupHref()}&follow=${encodeURIComponent(listing.key)}`} rel="nofollow">
        Tell me when it opens<span className="visually-hidden">: {displayTitle(listing)}</span>
      </a>
    ) : (
      <button type="button" className="follow-toggle" aria-pressed={following} onClick={onFollow}>
        {following ? "We’ll email you when it opens" : "Tell me when it opens"}
        <span className="visually-hidden">: {displayTitle(listing)}</span>
      </button>
    ));

  const link = /^https?:\/\//i.test(listing.url ?? "") ? { href: listing.url } : {};
  const classes = ["card", "a-card", (status === "not_interested" || status === "rejected") && "is-done", leaving && "is-leaving"].filter(Boolean).join(" ");

  // Internships and placements say whether first years can apply; everything else on the list is for them.
  const wide = WIDE_KINDS.includes(listing.kind);
  const firstYears = firstYearsOf(listing);
  const badges = (
    <>
      {wide && firstYears === "yes" && <span className="badge first">Open to first years</span>}
      {isRegisterInterest(listing) && <span className="badge register">Register interest</span>}
      {listing.active && isNew(listing, firstUpload) && <span className="badge new">New</span>}
      {!listing.active && <span className="badge closed">Closed</span>}
    </>
  );
  // The closing date with a countdown ("Closes 14 Jan · 38 days left"); with no date, what's known instead.
  const left = listing.deadline && daysUntil(listing.deadline) > SOON_DAYS ? countdown(listing) : null;
  const whenLabel = when ? (
    <span className={`when${when.urgent ? " urgent" : when.soon ? " soon" : ""}`}>
      {when.label}
      {left && <span className="left"> · {left}</span>}
    </span>
  ) : (
    listing.active && standing.id !== "closed" && <span className={`when undated is-${standing.id}`}>{standing.id === "opening" || standing.id === "due" ? standing.label : standing.id === "rolling" ? "Rolling" : "Date not confirmed"}</span>
  );
  const title = (
    <a className="title" target="_blank" rel="noopener noreferrer" {...link}>
      {displayTitle(listing)}
      <span className="visually-hidden"> (opens in a new tab)</span>
    </a>
  );
  const checked = checkedLabel(listing);
  const opened = openedLabel(listing);
  const verified = verifiedLabel(listing);
  // The same programme on other sites: one row, with their links.
  const alsoOn = (listing.alsoOn ?? []).filter((c) => c?.via && c.via !== listing.via && /^https?:\/\//i.test(c.url ?? ""));
  const meta = (
    <div className="meta">
      {listing.active && <span className={`standing is-${standing.id}`}>{standing.label}</span>}
      {listing.kind && !(compact && showKind) && <span className="kind">{listing.kind}</span>}
      {[(listing.details ?? "").replace(/^Register interest( · )?/, ""), listing.via && `via ${listing.via}`].filter(Boolean).map((part) => (
        <span key={part}>{part}</span>
      ))}
      {alsoOn.length > 0 && (
        <span className="also-on">
          Also on{" "}
          {alsoOn.map((c, i) => (
            <span key={c.via}>
              {i > 0 && ", "}
              <a href={c.url} target="_blank" rel="noopener noreferrer">
                {c.via}
                <span className="visually-hidden"> (opens in a new tab)</span>
              </a>
            </span>
          ))}
        </span>
      )}
      {opened && <span className="opened">{opened}</span>}
      {verified && <span className={`verified${listing.verified?.by === "firm" ? " by-firm" : ""}`}>{verified}</span>}
      {checked && <span className="checked">{checked}</span>}
    </div>
  );
  const yearsLine = wide && (
    <p className="first-years">
      <strong>{FIRST_YEARS[firstYears]}</strong>
      {listing.firstYearsWhy && <span className="why-years"> {listing.firstYearsWhy}</span>}
    </p>
  );
  const tagsLine = listing.tags?.length > 0 && (
    <p className="tags">
      <span className="visually-hidden">Tags: </span>
      {listing.tags.map((t) =>
        onTag ? (
          <button key={t} type="button" className="tag" onClick={() => onTag(t)}>
            {t}
            <span className="visually-hidden">: show only these</span>
          </button>
        ) : (
          <span key={t} className="tag">
            {t}
          </span>
        ),
      )}
    </p>
  );
  const statusSelect = (
    <label className="status">
      <span className="visually-hidden">Status</span>
      <select value={status} data-status={status} onChange={onStatus}>
        {Object.entries(STATUS_LABELS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
  // On the board: one tap to the next stage; the select is still there for jumps (Applied to Rejected).
  const nextStage = board && NEXT_STAGE[status];
  const moveButton = nextStage && (
    <button type="button" className="move-toggle" onClick={() => setStatus(nextStage)}>
      Move to {STATUS_LABELS[nextStage]}
      <span className="visually-hidden">: {displayTitle(listing)}</span>
    </button>
  );
  const addNote = !noteOpen && (
    <button
      className="note-toggle"
      type="button"
      onClick={() => {
        setNoteOpen(true);
        requestAnimationFrame(() => document.getElementById(`note-${listing.key}`)?.focus());
      }}
    >
      Add note
    </button>
  );
  // On the board a card stays short: the date field and practice links wait behind a text button.
  const nextStep = progress?.nextStep ?? null;
  // At the online test stage, this site's drills for the firm's test (lib/firm-drills.js), if we have any.
  const drills = status === "online_test" ? firmDrills(listing.company) : null;
  const hasPractice = (["online_test", "interview"].includes(status) && listing.apply?.practice?.length > 0) || !!drills;
  const showDate = !!NEXT_STEP_LABELS[status] && (!board || !!nextStep || dateOpen);
  const showPractice = hasPractice && (!board || practiceOpen);
  const addDate = board && NEXT_STEP_LABELS[status] && !nextStep && !dateOpen && (
    <button
      className="note-toggle"
      type="button"
      onClick={() => {
        setDateOpen(true);
        requestAnimationFrame(() => document.getElementById(`next-${listing.key}`)?.focus());
      }}
    >
      {ADD_DATE_LABELS[status]}
      <span className="visually-hidden">: {displayTitle(listing)}</span>
    </button>
  );
  const practiceToggle = board && hasPractice && (
    <button className="note-toggle" type="button" aria-expanded={practiceOpen} onClick={() => setPracticeOpen(!practiceOpen)}>
      Practice
      <span className="visually-hidden"> for {displayTitle(listing)}</span>
    </button>
  );

  return (
    <li ref={card} id={board ? `card-${listing.key}` : undefined} data-flip={leaving ? undefined : listing.key} className={compact ? `${classes} compact` : board ? `${classes} board-card` : classes} style={stagger(index, 10)}>
      {compact ? (
        <>
          <div className="row-main">
            <div className="row-title">
              {title}
              {showKind && listing.kind && <span className="kind">{listing.kind}</span>}
              {badges}
            </div>
            {whenLabel}
            {followButton}
            {statusSelect}
            <button type="button" className="row-more" aria-expanded={more} onClick={() => setMore(!more)}>
              {more ? "Less" : "Details"}
              <span className="visually-hidden"> about {displayTitle(listing)}</span>
            </button>
          </div>
          <Reveal show={more} className="row-details">
            {meta}
            {yearsLine}
            {tagsLine}
            <Apply app={listing.apply} />
            <div className="actions">
              {addNote}
              {shareButton}
              {reportButton}
            </div>
          </Reveal>
        </>
      ) : (
        <>
          <div className="card-head">
            <div className="firm-line">
              {firmPath(listing.company) ? (
                <a className="firm" href={firmPath(listing.company)}>
                  {listing.company}
                </a>
              ) : (
                <span className="firm">{listing.company}</span>
              )}
              {badges}
            </div>
            {whenLabel}
          </div>
          {title}
          {/* A suggestion's reason it fits what was asked ("Find programmes for you"). */}
          {why && (
            <p className="why">
              <span className="why-label">Why it fits </span>
              {/* Each word rises into place in turn, as if being written (styles.css, .why .w). */}
              <Words text={why} />
            </p>
          )}
          {/* On the My applications board a card is just what you need to keep moving: the details are on the list. */}
          {!board && meta}
          {!board && yearsLine}
          {!board && tagsLine}
          {!board && <Apply app={listing.apply} />}
          {board ? (
            // On the board: the stage and one tap to the next first; the extras wait quietly at the foot of the card.
            <div className="actions board-actions">
              {statusSelect}
              {moveButton}
            </div>
          ) : (
            <div className="actions">
              {statusSelect}
              {followButton}
              {addNote}
              {shareButton}
              {reportButton}
            </div>
          )}
        </>
      )}
      <Reveal show={showDate} className="next-row">
        {showDate && <NextStep listing={listing} status={status} nextStep={nextStep} saveProgress={saveProgress} hint={!board} />}
      </Reveal>
      <Reveal show={showPractice} className="practice-quick">
        {drills && (
          <span className="practice-line practice-ours">
            <span className="label">Practise here </span>
            {drills.drills.slice(0, 3).map((d) => {
              // Done before on this device: your best so far beside it.
              const best = bestRun(d.slug);
              return (
                <a key={d.slug} href={`/practice/${d.slug}`}>
                  {d.name}
                  {best && <span className="practice-best"> · best {best}</span>}
                </a>
              );
            })}
            <a href={`/practice#firm-${drills.slug}`}>
              {drills.drills.length > 3 ? `All ${drills.drills.length} for ${drills.name}` : `More on ${drills.name}’s test`}
            </a>
          </span>
        )}
        {["online_test", "interview"].includes(status) && listing.apply?.practice?.length > 0 && (
          <span className="practice-line">
            <span className="label">{drills ? "From the test provider " : "Practice "}</span>
            {listing.apply.practice.map((p) => (
              <PracticeItem key={p.label} p={p} />
            ))}
          </span>
        )}
      </Reveal>
      <Reveal show={noteOpen} as="label" className="note">
            <span className="note-label">Notes</span>
            <textarea
              id={`note-${listing.key}`}
              rows={2}
              maxLength={2000}
              placeholder="e.g. used CV v3, HireVue done 12 Oct"
              defaultValue={progress?.note ?? ""}
              onChange={(e) => saveProgress(listing.key, { note: e.target.value }, 700)}
            />
      </Reveal>
      {board && (followButton || addDate || practiceToggle || addNote) && (
        <div className="actions-more">
          {followButton}
          {addDate}
          {practiceToggle}
          {addNote}
        </div>
      )}
    </li>
  );
}

// Only the card that changed is drawn again: with hundreds of listings,
// redrawing them all on every tick is what makes a list feel slow. `index`
// only staggers a card's entrance, so a change to it alone is ignored.
export default memo(
  Card,
  (a, b) => a.listing === b.listing && a.progress === b.progress && a.firstUpload === b.firstUpload && a.listStatus === b.listStatus && a.leaving === b.leaving && a.compact === b.compact && a.board === b.board && a.showKind === b.showKind && a.saveProgress === b.saveProgress && a.showToast === b.showToast && a.demo === b.demo && a.why === b.why && a.onTag === b.onTag,
);

// What a card says about first years applying to an internship or placement.
const FIRST_YEARS = { yes: "First years can apply.", no: "First years can’t apply.", unclear: "Not stated whether first years can apply." };

/** "Next step" date for listings in progress: when the test is due or the interview is. */
function NextStep({ listing, status, nextStep, saveProgress, hint = true }) {
  const [label] = NEXT_STEP_LABELS[status];
  const days = nextStep ? daysUntil(nextStep) : null;
  return (
    <>
      <label className="next">
        <span className="next-label">{label}</span>
        <input id={`next-${listing.key}`} type="date" defaultValue={nextStep ?? ""} onChange={(e) => saveProgress(listing.key, { nextStep: e.target.value || null })} />
      </label>
      {nextStep ? (
        <span key={nextStep} className={`next-badge a-fade${days <= 1 ? " urgent" : ""}`}>
          {dueLabel(nextStep)}
        </span>
      ) : (
        // Test invites don't wait: say so while there's no date yet (on the board, once, under the stage's heading).
        hint && status === "online_test" && <span className="next-hint">Tests usually expire 2–7 days after the invite.</span>
      )}
    </>
  );
}

/** How to apply: what to submit, the stages, the firm's assessments, flags and practice. Opens smoothly. */
function Apply({ app }) {
  const [open, setOpen] = useState(false);
  const summary = app?.applyWith ? `How to apply: ${app.applyWith}` : "How to apply";
  return (
    <div className="apply">
      <button type="button" className="apply-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="apply-caret" aria-hidden="true"></span>
        {summary}
      </button>
      <Reveal show={open} className="apply-wrap">
            <div className="apply-body">
              {!app ? (
                <span className="hint">Requirements not listed, so check the listing.</span>
              ) : (
                <>
                  {app.applyWith && <Line label="Apply with" value={app.applyWith} />}
                  {app.then && <Line label="Then" value={app.then} />}
                  {app.assessment && (
                    <div>
                      <span className="label">Assessments </span>
                      {app.assessment}
                    </div>
                  )}
                  {app.flags?.length > 0 && (
                    <div>
                      {app.flags.map((f) => (
                        <span key={f.text} className={`flag ${f.tone ?? ""}`}>
                          {f.text}
                        </span>
                      ))}
                    </div>
                  )}
                  {app.note && <div>{app.note}</div>}
                  {app.practice?.length > 0 && (
                    <div className="practice">
                      <span className="label">{practiceHeading(app.practice)} </span>
                      {app.practice.map((p) => (
                        <PracticeItem key={p.label} p={p} />
                      ))}
                    </div>
                  )}
                  {app.inferred && <div className="hint">From the listing text, so double-check.</div>}
                  {app.credit && <div className="hint">{app.credit}</div>}
                </>
              )}
            </div>
      </Reveal>
    </div>
  );
}

function practiceHeading(practice) {
  const named = practice.filter((p) => p.named).length;
  return named === practice.length ? "Prepare" : named === 0 ? "General practice (the firm's test provider isn't confirmed)" : "Practice";
}

function Line({ label, value }) {
  return (
    <div>
      <span className="label">{label} </span>
      <strong>{value}</strong>
    </div>
  );
}

/** A practice link, or a plain tip for providers with no official practice. */
function PracticeItem({ p }) {
  if (!p.url || !/^https:\/\//.test(p.url)) return <span className="tip">{p.label}</span>;
  return (
    <a href={p.url} target="_blank" rel="noopener noreferrer">
      {p.label}
    </a>
  );
}

export function SkeletonCard() {
  return (
    <li className="card skeleton" aria-hidden="true">
      <span className="sk" style={{ width: "38%" }} />
      <span className="sk" style={{ width: "72%" }} />
      <span className="sk" style={{ width: "26%" }} />
    </li>
  );
}
