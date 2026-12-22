import { useEffect, useState } from "react";

/** "Barclays moved to Applied. Undo": slides up, and away after 6 seconds. It waits while you're pointing at it or on its button. */
export default function Toast({ toast, onDone }) {
  const [held, setHeld] = useState(false);
  useEffect(() => setHeld(false), [toast]);
  useEffect(() => {
    if (!toast || held) return;
    const timer = setTimeout(onDone, 6000);
    return () => clearTimeout(timer);
  }, [toast, held, onDone]);
  return (
    <div className="toast-wrap">
        {toast && (
          <div key={toast.id} className="toast a-toast" id="toast" role="status" aria-live="polite" onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onFocusCapture={() => setHeld(true)} onBlurCapture={() => setHeld(false)}>
            <span id="toast-text">{toast.text}</span>{" "}
            {toast.undo && (
            <button
              type="button"
              className="link-button"
              id="toast-undo"
              onClick={() => {
                toast.undo();
                onDone();
              }}
            >
              Undo
            </button>
            )}
          </div>
        )}
    </div>
  );
}
