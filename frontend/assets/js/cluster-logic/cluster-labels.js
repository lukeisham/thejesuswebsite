/**
 * Timeline cluster labels module.
 *
 * Pure, DOM-free module that decides whether each event label shows in full,
 * truncated to one line, or not at all, from the density tier and, for a dense
 * period, the zoom scale.
 *
 * Called by timeline-render.js and, through
 * cluster-logic-bridge/timeline-bridge.js, by the admin timeline-events.js.
 * Both draw again when the zoom crosses `DENSE_LABEL_SCALE`.
 *
 * @module cluster-logic/cluster-labels
 */

import {
  DENSITY_COMPACT,
  getClusterDensity,
} from "./cluster-density.js";
import { isDensePeriod } from "./period-layout.js";

/** Label display modes. */
export const LABEL_FULL = "full";
export const LABEL_TRUNCATED = "truncated";
export const LABEL_HIDDEN = "hidden";

/** Zoom scale from which a dense period shows its labels. Below it the columns
 * are too close on screen for any label. */
export const DENSE_LABEL_SCALE = 2.8;

/** Events in one period from which each label is one line. Their dots are too
 * close in one column for taller labels to fit beside them. */
const CROWDED_PERIOD_COUNT = 4;

/**
 * Compute the label display mode for every event descriptor.
 *
 * With a zoom scale, a dense period hides its labels below `DENSE_LABEL_SCALE`
 * and truncates them from it. The timeline passes a scale. Map pins
 * (cluster-map-pins.js) pass none, so a large pin cluster follows the tier rule
 * alone. In the compact tier any other period truncates labels (2 or 3 events)
 * or hides them (4 or more). In the other tiers the timeline truncates them from
 * `CROWDED_PERIOD_COUNT` events and everything else shows them in full.
 *
 * @param {Array<{event: Object, timeline_period?: string}>} descriptors
 *   Flattened list of positioned events. `timeline_period` is the period the
 *   event is drawn in; without it the event's own period counts.
 * @param {string} densityTier - from getClusterDensity.
 * @param {number} [zoomScale] - current timeline zoom scale
 * @returns {Array<{event: Object, mode: string}>}
 *   One entry per descriptor, in the same order.
 */
export function computeLabelModes(descriptors, densityTier, zoomScale) {
  const periodOf = (d) => d.timeline_period ?? d.event.timeline_period;
  const counts = new Map();
  for (const d of descriptors) {
    counts.set(periodOf(d), (counts.get(periodOf(d)) || 0) + 1);
  }

  return descriptors.map((desc) => {
    const count = counts.get(periodOf(desc));
    let mode = LABEL_FULL;
    if (zoomScale !== undefined && isDensePeriod(count)) {
      mode = zoomScale >= DENSE_LABEL_SCALE ? LABEL_TRUNCATED : LABEL_HIDDEN;
    } else if (densityTier === DENSITY_COMPACT) {
      if (count >= 4) mode = LABEL_HIDDEN;
      else if (count >= 2) mode = LABEL_TRUNCATED;
    } else if (zoomScale !== undefined && count >= CROWDED_PERIOD_COUNT) {
      mode = LABEL_TRUNCATED;
    }
    return { event: desc.event, mode };
  });
}

export { getClusterDensity };
