import { useEffect, useRef, useState } from "react";
import { EASE, reducedMotion } from "./motion.jsx";

// Dragging a card to another stage with a mouse or a pen, where the stages
// sit side by side. Not on touch, where a drag is a scroll: there, and on a
// keyboard, the card's own stage menu does the same. This only says which
// card was let go over which stage; the board saves it as the menu would.

const START = 6; // px the pointer moves before it's a drag, not a click
const WIDE = "(min-width: 1024px)";
const CARD = ".board-card";
// Pressing these is for them, not the start of a drag (links can be dragged by, and still open on a click).
const CONTROLS = "button, select, input, textarea, label, summary";

/**
 * `root` holds the cards (.board-card, each with data-card) and the places
 * to let go (data-stage). Calls onDrop(key, stage) and returns the stage the
 * card being dragged came from, or null.
 */
export function useDragToStage(root, onDrop) {
  const [from, setFrom] = useState(null);
  const drop = useRef(onDrop);
  drop.current = onDrop;

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let drag = null;

    const over = (stage) => {
      if (drag.over === stage) return;
      drag.over?.removeAttribute("data-over");
      drag.over = stage;
      stage?.setAttribute("data-over", "");
    };
    const place = () => {
      drag.ghost.style.transform = `translate(${drag.x - drag.dx}px, ${drag.y - drag.dy}px)`;
      const stage = document.elementFromPoint(drag.x, drag.y)?.closest("[data-stage]");
      over(stage && el.contains(stage) && stage.dataset.stage !== drag.from ? stage : null);
    };

    const start = () => {
      const { card } = drag;
      const box = card.getBoundingClientRect();
      const ghost = card.cloneNode(true);
      ghost.classList.remove("a-card");
      ghost.classList.add("board-ghost");
      ghost.setAttribute("aria-hidden", "true");
      ghost.inert = true;
      for (const node of [ghost, ...ghost.querySelectorAll("[id]")]) node.removeAttribute("id");
      // A copied menu forgets what was chosen in it.
      const menu = ghost.querySelector("select");
      if (menu) menu.value = card.querySelector("select").value;
      ghost.style.width = `${box.width}px`;
      document.body.append(ghost);
      Object.assign(drag, { ghost, box, dx: drag.x0 - box.left, dy: drag.y0 - box.top });
      card.setAttribute("data-dragging", "");
      document.documentElement.classList.add("is-dragging");
      getSelection()?.removeAllRanges();
      setFrom(drag.from);
      place();
    };

    // The copy travels to where the card now is (or back where it came from), then the card itself shows.
    const settle = ({ ghost, card, key }, moved) => {
      const done = () => {
        ghost.remove();
        card.removeAttribute("data-dragging");
        document.getElementById(`card-${key}`)?.removeAttribute("data-dragging");
      };
      if (reducedMotion() || !ghost.animate) return done();
      const target = moved ? document.getElementById(`card-${key}`) : card;
      const to = target?.getBoundingClientRect();
      // It sorted to a place that's off the screen: fade out where it was dropped.
      const seen = to && to.bottom > 80 && to.top < innerHeight;
      target?.setAttribute("data-dragging", "");
      const end = seen ? { transform: `translate(${to.left}px, ${to.top}px)` } : { transform: ghost.style.transform, opacity: 0 };
      const anim = ghost.animate([{ transform: ghost.style.transform, opacity: 1 }, end], { duration: 300, easing: EASE, fill: "forwards" });
      anim.onfinish = done;
      anim.oncancel = done;
    };

    const finish = (letGo) => {
      const last = drag;
      drag = null;
      removeEventListener("pointermove", onMove);
      removeEventListener("pointerup", onUp);
      removeEventListener("pointercancel", onCancel);
      removeEventListener("keydown", onKey, true);
      removeEventListener("scroll", onScroll);
      removeEventListener("blur", onCancel);
      if (!last?.ghost) return;
      last.over?.removeAttribute("data-over");
      document.documentElement.classList.remove("is-dragging");
      setFrom(null);
      // Letting go over a link in the card isn't a click on it.
      const swallow = (e) => {
        e.preventDefault();
        e.stopPropagation();
      };
      addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => removeEventListener("click", swallow, { capture: true }), 0);
      const stage = letGo && last.over?.dataset.stage;
      if (stage) drop.current(last.key, stage);
      // Once the board has been drawn with the card in its new stage.
      if (stage) requestAnimationFrame(() => settle(last, true));
      else settle(last, false);
    };

    const onMove = (e) => {
      if (e.pointerId !== drag.id) return;
      drag.x = e.clientX;
      drag.y = e.clientY;
      if (!drag.ghost) {
        if (Math.hypot(drag.x - drag.x0, drag.y - drag.y0) < START) return;
        start();
      } else place();
    };
    const onUp = (e) => e.pointerId === drag.id && finish(true);
    const onCancel = () => finish(false);
    const onScroll = () => drag.ghost && place();
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      finish(false);
    };
    const onDown = (e) => {
      if (drag || e.pointerType === "touch" || e.button !== 0 || !matchMedia(WIDE).matches) return;
      const card = e.target.closest(CARD);
      if (!card || e.target.closest(CONTROLS)) return;
      drag = { id: e.pointerId, card, key: card.dataset.card, from: card.closest("[data-stage]")?.dataset.stage, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY };
      addEventListener("pointermove", onMove);
      addEventListener("pointerup", onUp);
      addEventListener("pointercancel", onCancel);
      addEventListener("keydown", onKey, true);
      addEventListener("scroll", onScroll, { passive: true });
      addEventListener("blur", onCancel);
    };
    // A link's own drag (its address, to another window) would take over from the card's.
    const onDragStart = (e) => drag && e.preventDefault();

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("dragstart", onDragStart);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("dragstart", onDragStart);
      if (drag) finish(false);
    };
  }, [root]);

  return from;
}
