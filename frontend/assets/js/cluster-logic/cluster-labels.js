/**
 * Timeline cluster labels module.
 *
 * Pure, DOM-free module that decides whether each map pin label shows in
 * full, truncated to one line, or not at all, from the density tier.
 *
 * Called by cluster-map-pins.js.
 *
 * @module cluster-logic/cluster-labels
 */

import {
  DENSITY_COMPACT,
  getClusterDensity,
} from "./cluster-density.js";

/** Label display modes. */
export const LABEL_FULL = "full";
export const LABEL_TRUNCATED = "truncated";
export const LABEL_HIDDEN = "hidden";

/**
 * Compute the label display mode for every event descriptor. In the compact
 * tier a cluster truncates labels (2 or 3 events) or hides them (4 or more).
 * In the other tiers every label shows in full.
 *
 * @param {Array<{event: Object, timeline_period?: string}>} descriptors
 *   Flattened list of positioned events. `timeline_period` names the cluster
 *   the event is drawn in; without it the event's own period counts.
 * @param {string} densityTier - from getClusterDensity.
 * @returns {Array<{event: Object, mode: string}>}
 *   One entry per descriptor, in the same order.
 */
export function computeLabelModes(descriptors, densityTier) {
  const periodOf = (d) => d.timeline_period ?? d.event.timeline_period;
  const counts = new Map();
  for (const d of descriptors) {
    counts.set(periodOf(d), (counts.get(periodOf(d)) || 0) + 1);
  }

  return descriptors.map((desc) => {
    const count = counts.get(periodOf(desc));
    let mode = LABEL_FULL;
    if (densityTier === DENSITY_COMPACT) {
      if (count >= 4) mode = LABEL_HIDDEN;
      else if (count >= 2) mode = LABEL_TRUNCATED;
    }
    return { event: desc.event, mode };
  });
}

export { getClusterDensity };
