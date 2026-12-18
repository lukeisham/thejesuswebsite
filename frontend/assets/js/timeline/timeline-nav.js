/**
 * Timeline navigation module.
 *
 * `jumpToEra(eraKey)` is called by the era filter chips in
 * timeline-interactions.js, after the chip has already filtered the dots, so
 * a failed jump never undoes the filter. It moves the world through
 * timeline-zoom.js `setTransform`, with the pan from timeline-transform.js
 * worked out on the period layout that timeline-render.js drew
 * (`getPeriodLayout`) and on the width of the timeline container, at every
 * screen width. Reduced motion needs no help here: the global rule in
 * base/animations.css shortens the world transition.
 *
 * @module timeline/timeline-nav
 */

import { computePanForEra, getEraWorldBounds } from "./timeline-transform.js";
import { setTransform } from "./timeline-zoom.js";
import { getPeriodLayout } from "./timeline-render.js";

/**
 * Jump the viewport to centre an era at normal zoom (scale 1.0).
 *
 * "All" / "all" resets to the home view: scale 1.0, pan (0, 0).
 *
 * If the era has no data or is unrecognised, logs a warning and bails
 * gracefully — the chip's filter action has already succeeded
 * independently, so a failed jump is a no-op from the user's perspective.
 *
 * @param {string} eraKey — canonical era key, "all", or "All"
 * @returns {void}
 */
export function jumpToEra(eraKey) {
  if (!eraKey) {
    console.warn("timeline-nav: jumpToEra called without an era key");
    return;
  }

  if (eraKey === "all" || eraKey === "All") {
    setTransform(0, 0, 1.0);
    return;
  }

  const layout = getPeriodLayout();
  const bounds = getEraWorldBounds(eraKey, layout);
  if (!bounds) {
    console.warn("timeline-nav: unrecognised or empty era, bailing", {
      eraKey,
    });
    return;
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
    return;
  }

  setTransform(pan.panX, pan.panY, 1.0);
}
