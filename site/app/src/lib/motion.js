// The site's motion: quick, calm and small (see .claude/skills/trackr-design).
// Everything is switched off for people who ask for reduced motion
// (<MotionConfig reducedMotion="user"> in main.jsx).

export const EASE = [0.2, 0.8, 0.2, 1];
export const FAST = { duration: 0.16, ease: EASE };
export const BASE = { duration: 0.24, ease: EASE };
export const SLOW = { duration: 0.4, ease: EASE };
// Cards gliding to their new place in a list.
export const GLIDE = { type: "spring", stiffness: 520, damping: 44, mass: 0.9 };

/** Fades in and rises a few pixels; `i` staggers a list. */
export const rise = {
  hidden: { opacity: 0, y: 6 },
  shown: (i = 0) => ({ opacity: 1, y: 0, transition: { ...BASE, delay: Math.min(i, 10) * 0.035 } }),
};

/** Opens downwards from its own height (expanding panels). */
export const reveal = {
  style: { overflow: "hidden" },
  initial: { height: 0, opacity: 0 },
  animate: { height: "auto", opacity: 1, transition: { height: BASE, opacity: FAST } },
  exit: { height: 0, opacity: 0, transition: { height: BASE, opacity: { duration: 0.1 } } },
};

/** Drops in from just above (menus, panels). */
export const drop = {
  initial: { opacity: 0, y: -4 },
  animate: { opacity: 1, y: 0, transition: FAST },
  exit: { opacity: 0, y: -4, transition: { duration: 0.1 } },
};
