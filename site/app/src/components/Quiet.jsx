import { useState } from "react";
import { quietOnes, spell } from "../lib/board.js";
import { displayTitle } from "../lib/dates.js";
import { Reveal } from "../lib/motion.jsx";
import { replyIn } from "../lib/reply-time.js";

// "3 applications have gone quiet": the ones with no news for weeks, folded
// under one line, each with what to do about it. Most firms never write to
// say no, so without this the board fills up with ones that are over.

const SHOWN = 5;
const WHAT = { online_test: "Your test was", interview: "Your interview was" };

export default function Quiet({ data, onMove, saveProgress, showToast }) {
  const [open, setOpen] = useState(false);
  const quiet = quietOnes(data.listings, data.progress);
  if (!quiet.length) return null;
  return (
    <section className="gone-quiet" aria-labelledby="quiet-toggle">
      <button type="button" id="quiet-toggle" className="quiet-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="apply-caret" aria-hidden="true"></span>
        {quiet.length === 1 ? `${quiet[0].l.company} has gone quiet` : `${quiet.length} applications have gone quiet`}
      </button>
      <Reveal show={open}>
        <ul>
          {quiet.slice(0, SHOWN).map(({ l, days, since }) => (
            <li key={l.key}>
              <p>
                <strong>{l.company}</strong> <span>{displayTitle(l)}</span>
                <span className="quiet-when">
                  {since === "news" ? `Nothing new for ${spell(days)}` : `${WHAT[since]} ${spell(days)} ago`}
                  {since === "news" && data.replies?.[l.company] && data.progress[l.key].status === "applied" && `. ${l.company} usually replies in about ${replyIn(data.replies[l.company])}`}
                </span>
              </p>
              <div className="quiet-actions">
                <button
                  type="button"
                  className="button quiet press"
                  onClick={() => {
                    // Saved as it is: that's news, so it's three weeks before it's asked about again.
                    saveProgress(l.key, { status: data.progress[l.key].status });
                    showToast(`${l.company}: still waiting. We’ll ask again if it stays quiet.`);
                  }}
                >
                  Still waiting<span className="visually-hidden"> for {l.company}</span>
                </button>
                <button type="button" className="button quiet press" onClick={() => onMove(l, "rejected")}>
                  It was a no<span className="visually-hidden"> from {l.company}</span>
                </button>
              </div>
            </li>
          ))}
        </ul>
        {quiet.length > SHOWN && <p className="quiet-more">And {quiet.length - SHOWN} more, once these are done.</p>}
      </Reveal>
    </section>
  );
}
