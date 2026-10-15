import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BASE } from "../lib/motion.js";

/** "Barclays moved to Applied. Undo": slides up, and away after 6 seconds. */
export default function Toast({ toast, onDone }) {
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(onDone, 6000);
    return () => clearTimeout(timer);
  }, [toast, onDone]);
  return (
    <div className="toast-wrap">
      <AnimatePresence>
        {toast && (
          <motion.div key={toast.id} className="toast" id="toast" role="status" aria-live="polite" initial={{ opacity: 0, y: 40, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1, transition: BASE }} exit={{ opacity: 0, y: 24, transition: { duration: 0.2 } }}>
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
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
