// The site's motion: noticeable but calm, never bouncy (see
// .claude/skills/trackr-design). Things rise into place one after another,
// cards glide when the list changes, panels open smoothly. Movement is
// switched off for people who ask for reduced motion (<MotionConfig
// reducedMotion="user"> in main.jsx); they still get the fades.

export const EASE = [0.25, 1, 0.5, 1];
export const FAST = { duration: 0.2, ease: EASE };
export const BASE = { duration: 0.55, ease: EASE };
export const SLOW = { duration: 0.7, ease: EASE };
// Cards gliding to their new place in a list: soft, no overshoot.
export const GLIDE = { type: "spring", stiffness: 300, damping: 32, mass: 1 };

/** Fades in and rises into place; `i` staggers a list. */
export const rise = {
  hidden: { opacity: 0, y: 24 },
  shown: (i = 0) => ({ opacity: 1, y: 0, transition: { ...BASE, delay: Math.min(i, 12) * 0.07 } }),
};

/** For sections further down: rises a little more as it scrolls into view. */
export const reveal32 = {
  initial: { opacity: 0, y: 32 },
  whileInView: { opacity: 1, y: 0, transition: SLOW },
  viewport: { once: true, margin: "-60px" },
};

/** Firm names and similar: pops in, one after another. */
export const pop = {
  hidden: { opacity: 0, scale: 0.9, y: 8 },
  shown: (i = 0) => ({ opacity: 1, scale: 1, y: 0, transition: { ...BASE, delay: Math.min(i, 14) * 0.05 } }),
};

/** Opens downwards from its own height (expanding panels). */
export const reveal = {
  style: { overflow: "hidden" },
  initial: { height: 0, opacity: 0 },
  animate: { height: "auto", opacity: 1, transition: { height: BASE, opacity: FAST } },
  exit: { height: 0, opacity: 0, transition: { height: { duration: 0.3, ease: EASE }, opacity: { duration: 0.12 } } },
};

/** Drops in from just above (menus, panels). */
export const drop = {
  initial: { opacity: 0, y: -8 },
  animate: { opacity: 1, y: 0, transition: FAST },
  exit: { opacity: 0, y: -8, transition: { duration: 0.12 } },
};
