import { useEffect } from "react";

/** "Barclays moved to Applied. Undo": slides up, and away after 6 seconds. */
export default function Toast({ toast, onDone }) {
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(onDone, 6000);
    return () => clearTimeout(timer);
  }, [toast, onDone]);
  return (
    <div className="toast-wrap">
        {toast && (
          <div key={toast.id} className="toast a-toast" id="toast" role="status" aria-live="polite">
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
