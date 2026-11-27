import { useRef, useState } from "react";
import { useApp } from "../App.jsx";
import { DEFAULT_TYPES } from "../lib/constants.js";
import { post } from "../lib/api.js";
import Card, { SkeletonCard } from "./Card.jsx";

// "Find programmes for you", above the list: someone describes what they
// want in their own words, and the Worker (POST /api/suggest, which asks an
// OpenAI model; see site/src/suggest.js) picks from today's listings, each
// with a line on why. The picks are ordinary cards, so they can be marked
// straight away. Shown only when the Worker has an OpenAI key (it marks the
// page <body data-suggest="on">).

/** Whether the site has suggestions switched on. */
export const suggestOn = () => typeof document !== "undefined" && document.body.dataset.suggest === "on";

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
  const setResult = (r) => {
    kept = r?.busy ? kept : { ask, groups, result: r };
    setResultState(r);
  };
  if (!data) return null;

  const run = async (e) => {
    e?.preventDefault();
    const text = ask.trim();
    if (text.length < 3) {
      setResult({ error: "Say what you’re looking for first: the area, the kind of firm, where, and your year." });
      field.current?.focus();
      return;
    }
    // Listings already on your tracker are left out of the picks.
    const skip = Object.entries(data.progress)
      .filter(([, p]) => (p.status ?? "not_started") !== "not_started")
      .map(([key]) => key)
      .slice(0, 400);
    const types = GROUPS.filter((g) => groups.includes(g.id)).flatMap((g) => g.types);
    setResult({ busy: true });
    try {
      const res = await post("/api/suggest", { ask: text, types, skip, ...(data.me?.university ? { university: data.me.university } : {}) }, demo ? null : token);
      if (!res.ok) return setResult({ error: res.data.error ?? "Couldn’t get suggestions just now. Try again in a minute.", retry: true });
      setResult({ asked: text, picks: res.data.picks ?? [], note: res.data.note ?? "", looked: res.data.looked ?? 0 });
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
  const busy = !!result?.busy;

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
            {busy ? "Finding programmes…" : "Suggest programmes"}
          </button>
          {groups.length === 0 && <span className="hint">Choose at least one kind to look through.</span>}
        </div>
        <p className="hint suggest-privacy">
          What you write is sent to OpenAI to choose from the list, and we don’t keep it. Leave out your name and contact details. <a href="/privacy#sharing">Privacy policy</a>
        </p>
      </form>
      <div className="suggest-results" aria-live="polite" aria-busy={busy}>
        {busy ? (
          <ol className="cards" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <SkeletonCard key={i} />
            ))}
          </ol>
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
            <div className="suggest-summary a-fade">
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
