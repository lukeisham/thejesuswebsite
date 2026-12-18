/**
 * Timeline cluster placement module.
 *
 * Pure, DOM-free module that assigns vertical (or horizontal in vertical mode)
 * offsets to events that share a timeline period. A period stacks them in one
 * column centred on the spine; a dense period fills several columns.
 *
 * Called by timeline-render.js and, through
 * cluster-logic-bridge/timeline-bridge.js, by the admin timeline-events.js.
 * A dense period's columns use the numbers that widen the period in
 * period-layout.js, so they always fit inside it.
 *
 * @module cluster-logic/cluster-placement
 */

import {
  DENSITY_COMPACT,
  DENSITY_NORMAL,
  DENSITY_SPREAD,
  getClusterDensity,
} from "./cluster-density.js";
import { DENSE_COLUMN_OPTIONS, isDensePeriod } from "./period-layout.js";

/** Cross-axis distance between the rows of a dense period. */
const DENSE_ROW_PX = 16;

/**
 * Dot spacing values (pixels between adjacent dots in a stack) per density tier.
 */
const SPACING = {
  [DENSITY_COMPACT]: 12,
  [DENSITY_NORMAL]: 16,
  [DENSITY_SPREAD]: 22,
};

/**
 * Extra horizontal fan-out (pixels) applied when spread — dots still form a
 * column but spread slightly within the period slot for visual clarity.
 */
const FAN_SPREAD = 6;

/**
 * Compute dot positions for every event, keyed by period.
 *
 * The returned positions are DEFAULTS: callers apply stored
 * `timeline_offset_x` / `timeline_offset_y` overrides on top when present.
 * Those overrides are the admin's manual-correction escape hatch and must
 * win over the computed value — a change that forgets to check them
 * silently discards admin edits.
 *
 * A period that is not dense forms one column centred on the spine. A dense
 * period fills columns of `rowsPerColumn`, centred on its period.
 *
 * @param {Map<string, Array>} groupedEvents  - Map from period → events array
 * @param {number}             pxPerPeriod    - sets the density tier
 * @param {{rowsPerColumn:number, columnPitchPx:number}} [options] - columns of a
 *   dense period; the vertical layout passes `DENSE_ROW_OPTIONS`
 * @returns {Map<string, Array<{event: Object, yOffset: number, xFan: number}>>}
 *   Map from period → array of positioned event descriptors.
 */
export function computeDotPositions(groupedEvents, pxPerPeriod, options = DENSE_COLUMN_OPTIONS) {
  const density = getClusterDensity(null, pxPerPeriod);
  const spacing = SPACING[density];
  const useFan = density === DENSITY_SPREAD;
  const positioned = new Map();

  for (const [period, events] of groupedEvents) {
    const count = events.length;
    const positions = [];

    if (isDensePeriod(count)) {
      const { rowsPerColumn, columnPitchPx } = options;
      const columns = Math.ceil(count / rowsPerColumn);
      for (let i = 0; i < count; i++) {
        positions.push({
          event: events[i],
          yOffset: ((i % rowsPerColumn) - (rowsPerColumn - 1) / 2) * DENSE_ROW_PX,
          xFan: (Math.floor(i / rowsPerColumn) - (columns - 1) / 2) * columnPitchPx,
        });
      }
      positioned.set(period, positions);
      continue;
    }

    for (let i = 0; i < count; i++) {
      // Centre the stack: for N dots spaced S apart, the total height is (N-1)*S.
      // The middle sits at offset 0, with dots above going negative and below positive.
      const stackHeight = (count - 1) * spacing;
      const startOffset = -stackHeight / 2;
      const yOffset = startOffset + i * spacing;

      // Slight horizontal fan when spread — alternates left/right from centre
      let xFan = 0;
      if (useFan && count > 1) {
        const dir = i % 2 === 0 ? -1 : 1;
        const step = Math.floor(i / 2) + 1;
        xFan = dir * step * FAN_SPREAD;
      }

      positions.push({
        event: events[i],
        yOffset,
        xFan,
      });
    }

    positioned.set(period, positions);
  }

  return positioned;
}
