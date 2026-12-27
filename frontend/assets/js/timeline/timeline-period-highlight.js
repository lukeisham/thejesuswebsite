/**
 * Timeline period highlight.
 *
 * A soft column behind the dots that shows the span of one period. A mouse or
 * the keyboard on a period caption shows it while it stays there; a click or a
 * tap keeps it, until a second click on that caption or Escape.
 *
 * timeline-render.js mounts it after it builds the caption strip, and syncs it
 * with every view change. The captions name their period in `data-period`. The
 * column lives in the container, outside `.timeline-world`, so it reaches the
 * full height at any zoom; its style is in components/timeline-era-headings.css.
 *
 * @module timeline/timeline-period-highlight
 */

import { createElement, delegate } from "../utils/dom.js";
import { getPeriodIndex } from "./timeline-data.js";
import { isMousePointer } from "./timeline-input-guards.js";

const CAPTION = ".timeline-period-caption";

/** Kept across renders, so fresh data does not drop the reader's choice. */
let pinned = null;
/** The period under the mouse or keyboard focus; it shows over the pinned one. */
let pointed = null;

let columnEl = null;
let stripEl = null;
let layout = null;
let view = { panX: 0, scale: 1 };

function draw() {
  if (!columnEl) return;
  const period = pointed ?? pinned;
  const index = period === null ? -1 : getPeriodIndex(period);
  columnEl.hidden = index < 0;
  if (index >= 0) {
    columnEl.style.left = `${view.panX + layout.starts[index] * view.scale}px`;
    columnEl.style.width = `${layout.widths[index] * view.scale}px`;
  }
  for (const caption of stripEl.querySelectorAll(CAPTION)) {
    caption.classList.toggle("timeline-period-caption--lit", caption.dataset.period === period);
    caption.setAttribute("aria-pressed", String(caption.dataset.period === pinned));
  }
}

function point(period) {
  pointed = period;
  draw();
}

document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  pinned = null;
  point(null);
});

/**
 * Move the column with the world.
 *
 * @param {{panX: number, scale: number}} state
 * @returns {void}
 */
export function syncPeriodHighlight({ panX, scale }) {
  view = { panX, scale };
  draw();
}

/**
 * Add the column to a freshly rendered timeline and listen on its captions.
 *
 * @param {HTMLElement} containerEl - the .timeline-container element
 * @param {HTMLElement} strip - the period caption strip
 * @param {{starts:number[], widths:number[]}} periodLayout
 * @returns {void}
 */
export function mountPeriodHighlight(containerEl, strip, periodLayout) {
  containerEl.querySelector(".timeline-period-highlight")?.remove();
  columnEl = createElement("div", { className: "timeline-period-highlight" });
  columnEl.hidden = true;
  // First child, so the world and its dots paint over it.
  containerEl.prepend(columnEl);
  stripEl = strip;
  layout = periodLayout;
  pointed = null;

  delegate(strip, CAPTION, "pointerover", (e, caption) => {
    if (isMousePointer(e)) point(caption.dataset.period);
  });
  delegate(strip, CAPTION, "pointerout", (e, caption) => {
    if (isMousePointer(e) && !caption.contains(e.relatedTarget)) point(null);
  });
  delegate(strip, CAPTION, "focusin", (_e, caption) => {
    if (caption.matches(":focus-visible")) point(caption.dataset.period);
  });
  delegate(strip, CAPTION, "focusout", () => point(null));
  delegate(strip, CAPTION, "click", (_e, caption) => {
    pinned = pinned === caption.dataset.period ? null : caption.dataset.period;
    // A second click must clear the column even while the mouse stays on it.
    point(pinned);
  });
}
