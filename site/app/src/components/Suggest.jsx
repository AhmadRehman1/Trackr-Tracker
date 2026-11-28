import { useEffect, useRef, useState } from "react";
import { useApp } from "../App.jsx";
import { DEFAULT_TYPES } from "../lib/constants.js";
import { post } from "../lib/api.js";
import { reducedMotion } from "../lib/motion.jsx";
import Card, { SkeletonCard } from "./Card.jsx";

// "Find programmes for you", in the panel the corner button opens
// (Assistant.jsx): someone describes what they
// want in their own words, and the Worker (POST /api/suggest; see
// site/src/suggest.js, which asks Cloudflare's free Workers AI) picks
// today's listings that fit, each with a line on why. Ones already on your
// tracker are left out here, so that list never leaves the device. The
// picks are ordinary cards, so they can be marked straight away.

// Shown while it works, one after another (the last stays until the answer).
const STEPS = ["Reading what you asked", "Choosing the firms that fit", "Finding their programmes on today’s list", "Writing why each one fits"];
const STEP_MS = 1400;
const SHOWN = 8;

// What to look through: the three answers to "What are you applying for?", in short.
const GROUPS = [
  { id: "early", label: "Spring weeks, insight and events", types: ["spring", "insight", "work", "events"] },
  { id: "internships", label: "Internships", types: ["internships"] },
  { id: "placements", label: "Placements", types: ["placements"] },
];

// The last question and answer, kept while the page is open, so closing the
// panel (or switching tabs) doesn't lose them. `pending`: a question is on its
// way; `shown`: the open panel's own setter, so an answer that arrives after
// the panel was closed and opened again lands in it.
let kept = null;
let pending = false;
let shown = null;

/**
 * `onStatus({ busy })` and `onStatus({ count })` tell the corner button
 * what's happening; `open` is whether the panel is open (the answer's
 * heading takes focus when it lands in an open panel).
 */
export default function Suggest({ onStatus = () => {}, open = true }) {
  const { data, demo, token, saveProgress, showToast } = useApp();
  const [ask, setAsk] = useState(kept?.ask ?? "");
  // Starts on what you're applying for.
  const [groups, setGroups] = useState(() => kept?.groups ?? GROUPS.filter((g) => g.types.some((t) => (data?.me?.types ?? DEFAULT_TYPES).includes(t))).map((g) => g.id));
  // null, { busy }, { error, retry }, or the answer: { asked, picks, note, looked }.
  const [result, setResultState] = useState(pending ? { busy: true } : (kept?.result ?? null));
  const field = useRef(null);
  const results = useRef(null);
  const [step, setStep] = useState(0);
  const busy = !!result?.busy;
  const setResult = (r) => {
    pending = !!r?.busy;
    kept = { ask, groups, result: r?.busy ? null : r };
    (shown ?? setResultState)(r);
  };
  useEffect(() => {
    shown = setResultState;
    return () => {
      if (shown === setResultState) shown = null;
    };
  }, []);
  // While it works, the status moves on a step at a time, and stops at the last.
  useEffect(() => {
    if (!busy) return;
    setStep(0);
    const timer = setInterval(() => setStep((n) => Math.min(n + 1, STEPS.length - 1)), STEP_MS);
    return () => clearInterval(timer);
  }, [busy]);
  useEffect(() => onStatus({ busy }), [busy, onStatus]);
  const openRef = useRef(open);
  openRef.current = open;
  // The answer can start below what the panel shows: scroll the panel to it,
  // and (in an open panel) put focus on its heading, so a screen reader starts there.
  useEffect(() => {
    const el = results.current;
    const box = el?.closest(".assistant-body");
    if (!result?.picks || !el || !box || !openRef.current) return;
    const below = el.getBoundingClientRect().top - box.getBoundingClientRect().top;
    if (below > box.clientHeight * 0.5) box.scrollTo({ top: box.scrollTop + below - 12, behavior: reducedMotion() ? "auto" : "smooth" });
    document.getElementById("suggest-found")?.focus({ preventScroll: true });
  }, [result]);
  if (!data) return null;

  const run = async (e) => {
    e?.preventDefault();
    // The button stays focusable while it works (aria-disabled), so a second press does nothing.
    if (busy || groups.length === 0) return;
    const text = ask.trim();
    if (text.length < 3) {
      setResult({ error: "Say what you’re looking for first: the area, the kind of firm, where, and your year." });
      field.current?.focus();
      return;
    }
    const types = GROUPS.filter((g) => groups.includes(g.id)).flatMap((g) => g.types);
    // Focus stays in the panel, on the button (on a phone that also puts the keyboard away).
    if (document.activeElement === field.current) e?.currentTarget?.querySelector?.("button[type=submit]")?.focus();
    setResult({ busy: true });
    try {
      const res = await post("/api/suggest", { ask: text, types, ...(data.me?.university ? { university: data.me.university } : {}) }, demo ? null : token);
      if (!res.ok || !Array.isArray(res.data.picks)) return setResult({ error: res.data.error ?? "Couldn’t get suggestions just now. Try again in a minute.", retry: true });
      // Leaving out what's already on your tracker, here, once: marking a pick afterwards doesn't take it off the list.
      const tracked = (key) => (data.progress[key]?.status ?? "not_started") !== "not_started";
      const listed = new Set(data.listings.map((l) => l.key));
      const picks = res.data.picks.filter((p) => listed.has(p.key) && !tracked(p.key)).slice(0, SHOWN);
      setResult({ asked: text, picks, note: res.data.note ?? "", looked: res.data.looked ?? 0 });
      onStatus({ count: picks.length });
    } catch {
      setResult({ error: "Couldn’t reach the site. Check your connection and try again.", retry: true });
    } finally {
      // Said here as well, in case the panel was closed (and this unmounted) while it worked.
      onStatus({ busy: false });
    }
  };
  const clear = () => {
    kept = null;
    setResultState(null);
    setAsk("");
    onStatus({ count: null });
    field.current?.focus();
  };

  const byKey = new Map(data.listings.map((l) => [l.key, l]));
  const picks = result?.picks?.filter((p) => byKey.has(p.key)) ?? null;

  return (
    <div className="suggest" id="suggest">
      <p className="hint suggest-intro">Say what you want in your own words, and we’ll pick from today’s list.</p>
      <form className="suggest-form" id="suggest-form" onSubmit={run}>
        <label className="suggest-field">
          <span>What are you looking for?</span>
          <textarea
            id="suggest-ask"
            ref={field}
            rows={2}
            maxLength={500}
            placeholder="e.g. M&A at a boutique bank in London. I’m a first year."
            value={ask}
            onChange={(e) => setAsk(e.target.value)}
            onKeyDown={(e) => {
              // Enter asks; Shift+Enter is a new line.
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) run(e);
            }}
          />
        </label>
        <p className="suggest-label" id="suggest-types">
          Look through
        </p>
        <div className="chips" role="group" aria-labelledby="suggest-types">
          {GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              className="chip"
              aria-pressed={groups.includes(g.id)}
              data-group={g.id}
              onClick={() => setGroups((was) => (was.includes(g.id) ? was.filter((x) => x !== g.id) : [...was, g.id]))}
            >
              {g.label}
            </button>
          ))}
        </div>
        <div className="suggest-actions">
          <button type="submit" className="primary lift" aria-disabled={busy || groups.length === 0}>
            <span key={busy ? "busy" : "idle"} className="a-swap">
              {busy ? "Finding programmes…" : "Suggest programmes"}
            </span>
          </button>
          {groups.length === 0 && <span className="hint">Choose at least one kind to look through.</span>}
        </div>
        <p className="hint suggest-privacy">
          An AI model on Cloudflare, which runs this site, reads what you write to search the list. We don’t keep it. Leave out your name and contact details. <a href="/privacy#sharing">Privacy policy</a>
        </p>
      </form>
      {/* What a screen reader hears: that it's looking, then what it found (not every card). */}
      <p className="visually-hidden" role="status">
        {busy ? "Finding programmes…" : picks ? `${picks.length} ${picks.length === 1 ? "programme" : "programmes"} found` : ""}
      </p>
      <div className="suggest-results" ref={results}>
        {busy ? (
          <>
            <div className="suggest-working a-fade">
              <p className="suggest-status">
                <span key={step} className="a-swap">
                  {STEPS[step]}…
                </span>
              </p>
              <span className="suggest-rail" aria-hidden="true" />
            </div>
            <ol className="cards suggest-cards" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <SkeletonCard key={i} />
              ))}
            </ol>
          </>
        ) : result?.error ? (
          <div className="suggest-message a-fade">
            <p>{result.error}</p>
            {result.retry && (
              <button type="button" className="button" onClick={run}>
                Try again
              </button>
            )}
          </div>
        ) : picks && picks.length === 0 ? (
          <div className="suggest-message a-fade">
            <p>
              <strong>Nothing on today’s list fits “{result.asked}”.</strong> {result.note || "Try a broader area, another kind of programme, or fewer conditions."}
            </p>
            <button
              type="button"
              className="button"
              onClick={() => field.current?.select()}
            >
              Try different words
            </button>
          </div>
        ) : picks ? (
          <>
            <div className="suggest-summary a-rise">
              <h3 id="suggest-found" tabIndex={-1}>
                <span className="num">{picks.length}</span> {picks.length === 1 ? "pick" : "picks"} for “{result.asked}”{" "}
                <span className="muted">
                  from <span className="num">{result.looked}</span> programmes on today’s list
                </span>
              </h3>
              {result.note && <p className="suggest-note">{result.note}</p>}
              <button type="button" className="link-button" onClick={clear}>
                Clear suggestions
              </button>
            </div>
            <ol className="cards suggest-cards">
              {picks.map((p, i) => (
                <Card
                  key={p.key}
                  listing={byKey.get(p.key)}
                  progress={data.progress[p.key]}
                  firstUpload={data.firstUpload}
                  saveProgress={saveProgress}
                  showToast={showToast}
                  index={i}
                  demo={demo}
                  why={p.why}
                />
              ))}
            </ol>
            <p className="hint">Chosen automatically, so check each programme’s own page before you apply.</p>
          </>
        ) : null}
      </div>
    </div>
  );
}
