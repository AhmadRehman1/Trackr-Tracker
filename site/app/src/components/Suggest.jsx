import { useEffect, useRef, useState } from "react";
import { useApp } from "../App.jsx";
import { DEFAULT_TYPES } from "../lib/constants.js";
import { post } from "../lib/api.js";
import { reducedMotion } from "../lib/motion.jsx";
import Card, { SkeletonCard } from "./Card.jsx";

// "Find programmes for you", above the list: someone describes what they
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

// The last answer, kept while the page is open, so switching tabs and back doesn't lose it.
let kept = null;

export default function Suggest() {
  const { data, demo, token, saveProgress, showToast } = useApp();
  const [ask, setAsk] = useState(kept?.ask ?? "");
  // Starts on what you're applying for.
  const [groups, setGroups] = useState(() => kept?.groups ?? GROUPS.filter((g) => g.types.some((t) => (data?.me?.types ?? DEFAULT_TYPES).includes(t))).map((g) => g.id));
  // null, { busy }, { error, retry }, or the answer: { asked, picks, note, looked }.
  const [result, setResultState] = useState(kept?.result ?? null);
  // On phones the form folds away until asked for; on wide screens it's always open.
  const [open, setOpen] = useState(!!kept?.result);
  const field = useRef(null);
  const results = useRef(null);
  const [step, setStep] = useState(0);
  const busy = !!result?.busy;
  const setResult = (r) => {
    kept = r?.busy ? kept : { ask, groups, result: r };
    setResultState(r);
  };
  // While it works, the status moves on a step at a time, and stops at the last.
  useEffect(() => {
    if (!busy) return;
    setStep(0);
    const timer = setInterval(() => setStep((n) => Math.min(n + 1, STEPS.length - 1)), STEP_MS);
    return () => clearInterval(timer);
  }, [busy]);
  // On a phone the answer can start below the screen: bring it up.
  useEffect(() => {
    const el = results.current;
    if (!result?.picks || !el || typeof el.scrollIntoView !== "function") return;
    if (el.getBoundingClientRect().top > innerHeight * 0.6) el.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
  }, [result]);
  if (!data) return null;

  const run = async (e) => {
    e?.preventDefault();
    const text = ask.trim();
    if (text.length < 3) {
      setResult({ error: "Say what you’re looking for first: the area, the kind of firm, where, and your year." });
      field.current?.focus();
      return;
    }
    const types = GROUPS.filter((g) => groups.includes(g.id)).flatMap((g) => g.types);
    setResult({ busy: true });
    try {
      const res = await post("/api/suggest", { ask: text, types, ...(data.me?.university ? { university: data.me.university } : {}) }, demo ? null : token);
      if (!res.ok || !Array.isArray(res.data.picks)) return setResult({ error: res.data.error ?? "Couldn’t get suggestions just now. Try again in a minute.", retry: true });
      // Leaving out what's already on your tracker, here, once: marking a pick afterwards doesn't take it off the list.
      const tracked = (key) => (data.progress[key]?.status ?? "not_started") !== "not_started";
      const listed = new Set(data.listings.map((l) => l.key));
      const picks = res.data.picks.filter((p) => listed.has(p.key) && !tracked(p.key)).slice(0, SHOWN);
      setResult({ asked: text, picks, note: res.data.note ?? "", looked: res.data.looked ?? 0 });
    } catch {
      setResult({ error: "Couldn’t reach the site. Check your connection and try again.", retry: true });
    }
  };
  const clear = () => {
    kept = null;
    setResultState(null);
    setAsk("");
    field.current?.focus();
  };

  const byKey = new Map(data.listings.map((l) => [l.key, l]));
  const picks = result?.picks?.filter((p) => byKey.has(p.key)) ?? null;

  return (
    <section className={`suggest${open ? " open" : ""}`} id="suggest" aria-labelledby="suggest-title">
      <div className="suggest-head">
        <h2 id="suggest-title">Find programmes for you</h2>
        <p className="hint">Say what you want in your own words, and we’ll pick from today’s list.</p>
        <button type="button" className="suggest-toggle" aria-expanded={open} aria-controls="suggest-form" onClick={() => setOpen(!open)}>
          {open ? "Hide" : "Describe what you want"}
        </button>
      </div>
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
          <button type="submit" className="primary lift" disabled={busy || groups.length === 0}>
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
      <div className="suggest-results" ref={results} aria-live="polite" aria-busy={busy}>
        {busy ? (
          <>
            <div className="suggest-working a-fade">
              <p className="suggest-status">
                <span key={step} className="a-swap">
                  {STEPS[step]}…
                </span>
              </p>
              <span className="suggest-rail" aria-hidden="true" style={{ "--p": (step + 1) / STEPS.length }} />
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
              onClick={() => {
                setOpen(true);
                requestAnimationFrame(() => field.current?.select());
              }}
            >
              Try different words
            </button>
          </div>
        ) : picks ? (
          <>
            <div className="suggest-summary a-rise">
              <p>
                <strong>
                  <span className="num">{picks.length}</span> {picks.length === 1 ? "pick" : "picks"} for “{result.asked}”
                </strong>{" "}
                <span className="muted">
                  from <span className="num">{result.looked}</span> programmes on today’s list
                </span>
              </p>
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
    </section>
  );
}
