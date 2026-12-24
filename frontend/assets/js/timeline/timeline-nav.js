/**
 * Timeline navigation module.
 *
 * `jumpToEra(eraKey)` is called by the era filter chips in
 * timeline-interactions.js, after the chip has already filtered the dots, so
 * a failed jump never undoes the filter. An era page calls `openAtEra`, which
 * also makes that era the home view. Both move the world through
 * timeline-zoom.js, with the pan from timeline-transform.js
 * worked out on the period layout that timeline-render.js drew
 * (`getPeriodLayout`) and on the width of the timeline container, at every
 * screen width. Reduced motion needs no help here: the global rule in
 * base/animations.css shortens the world transition.
 *
 * @module timeline/timeline-nav
 */

import { computePanForEra, getEraWorldBounds } from "./timeline-transform.js";
import { setTransform, setHomeView, getStartPanY } from "./timeline-zoom.js";
import { getPeriodLayout } from "./timeline-render.js";

/**
 * The view that centres an era at normal zoom (scale 1.0) on the layout and
 * box as they are now. "All" / "all" is the start of the timeline.
 *
 * @param {string} eraKey
 * @returns {{x:number, y:number, scale:number}|null} null, with a warning,
 *   if the era has no data or is unrecognised.
 */
function eraView(eraKey) {
  if (eraKey === "all" || eraKey === "All") return { x: 0, y: getStartPanY(), scale: 1 };

  const layout = getPeriodLayout();
  const bounds = getEraWorldBounds(eraKey, layout);
  if (!bounds) {
    console.warn("timeline-nav: unrecognised or empty era, bailing", {
      eraKey,
    });
    return null;
  }

  // The container's width, not the window's: the era is centred in the
  // diagram box, which is narrower than the window on a wide screen.
  const container = document.getElementById("timeline-container");
  const viewportWidth =
    container && container.clientWidth > 0
      ? container.clientWidth
      : window.innerWidth;
  const pan = computePanForEra(eraKey, layout, viewportWidth, 1.0);
  if (!pan) {
    console.warn("timeline-nav: could not compute pan for era", { eraKey });
    return null;
  }

  return { x: pan.panX, y: pan.panY + getStartPanY(), scale: 1 };
}

/**
 * Jump the viewport to centre an era. A failed jump moves nothing, because
 * the chip's filter action has already succeeded independently.
 *
 * @param {string} eraKey — canonical era key, "all", or "All"
 * @returns {void}
 */
export function jumpToEra(eraKey) {
  if (!eraKey) {
    console.warn("timeline-nav: jumpToEra called without an era key");
    return;
  }

  const view = eraView(eraKey);
  if (view) setTransform(view.x, view.y, view.scale);
}

/**
 * Open the timeline at an era: move there, and make it the view that Back to
 * start, `0` and `Home` restore. Call it after the first render, which builds
 * the period layout.
 *
 * @param {string} eraKey — canonical era key
 * @returns {void}
 */
export function openAtEra(eraKey) {
  // Set before the jump, so the controller sees the reader as at home and
  // re-centres the era when the box is resized.
  setHomeView(() => eraView(eraKey));
  jumpToEra(eraKey);
}
