/**
 * Timeline cluster placement module.
 *
 * Pure, DOM-free module that assigns cross-axis offsets to the events that
 * share a timeline period. A non-dense period follows the node patterns in
 * `setup/ARCHITECTURE/visual-placement.md`: a solo node sits on the spine, a
 * single-node staircase runs through consecutive periods, and a period with
 * several nodes groups them by book. A dense period fills columns.
 *
 * Called by timeline-render.js and, through
 * cluster-logic-bridge/timeline-bridge.js, by the admin timeline-events.js.
 * A dense period's columns use the numbers that widen the period in
 * period-layout.js, so they always fit inside it. The periods and their order
 * come from the caller; findRuns in period-patterns.js needs that order, or a
 * gap in the list would join the periods either side of it.
 *
 * @module cluster-logic/cluster-placement
 */

import { DENSE_COLUMN_OPTIONS, isDensePeriod } from "./period-layout.js";
import { findRuns, groupByBook } from "./period-patterns.js";
import { boxPixelsToCrossAxisPixels } from "./timeline-offsets.js";

/** Cross-axis distance between the rows of a dense period. */
const DENSE_ROW_PX = 16;

/** Distance between adjacent dots in a column, in screen pixels. */
const DOT_PITCH_PX = 12;

/** Distance below the last dot of a book group before the next group starts. */
const BOOK_GAP_PX = 24;

/** Farthest a whole column may sit from the spine, in screen pixels. */
const SPINE_LIMIT_PX = 132;

// The pattern distances are screen pixels across the axis at zoom 1. yOffset is
// the cross-axis-pixel unit that crossAxisToTopPercent expects, so the whole
// column is converted once here (timeline-offsets.js).
const DOT_PITCH = boxPixelsToCrossAxisPixels(DOT_PITCH_PX);
const BOOK_GAP = boxPixelsToCrossAxisPixels(BOOK_GAP_PX);
const SPINE_LIMIT = boxPixelsToCrossAxisPixels(SPINE_LIMIT_PX);

/**
 * Compute dot positions for every event, keyed by period.
 *
 * The returned positions are DEFAULTS: callers apply stored
 * `timeline_offset_x` / `timeline_offset_y` overrides on top when present.
 * Those overrides are the admin's manual-correction escape hatch and must
 * win over the computed value — a change that forgets to check them
 * silently discards admin edits.
 *
 * A dense period fills columns of `rowsPerColumn`, centred on its period. A
 * non-dense period places a solo node on the spine, a run node on its
 * staircase step, and the nodes of each book group in a column. The column of
 * the largest book group starts at the spine and grows up; every other group
 * starts `BOOK_GAP_PX` below the last dot before it and grows down. A column
 * that still passes the spine limit shifts as a whole until it fits.
 *
 * @param {Map<string, Array>} groupedEvents - Map from period to events array
 * @param {{periodOrder: string[], columns?: {rowsPerColumn:number, columnPitchPx:number}}} options
 *   periodOrder is the canonical period list; columns are the dense period
 *   options that widen the period in period-layout.js
 * @returns {Map<string, Array<{event: Object, yOffset: number, xFan: number}>>}
 *   Map from period to arrays of positioned event descriptors
 */
export function computeDotPositions(
  groupedEvents,
  { periodOrder, columns = DENSE_COLUMN_OPTIONS } = {},
) {
  if (typeof groupedEvents?.get !== "function") {
    console.warn("cluster-placement: groupedEvents is not a Map", { groupedEvents });
    return new Map();
  }

  const runSteps = findRuns(groupedEvents, periodOrder);
  const positioned = new Map();

  for (const [period, events] of groupedEvents) {
    if (isDensePeriod(events.length)) {
      const { rowsPerColumn, columnPitchPx } = columns;
      const columnCount = Math.ceil(events.length / rowsPerColumn);
      const densePositions = [];
      for (let i = 0; i < events.length; i++) {
        densePositions.push({
          event: events[i],
          yOffset: ((i % rowsPerColumn) - (rowsPerColumn - 1) / 2) * DENSE_ROW_PX,
          xFan: (Math.floor(i / rowsPerColumn) - (columnCount - 1) / 2) * columnPitchPx,
        });
      }
      positioned.set(period, densePositions);
      continue;
    }

    if (events.length === 1) {
      const event = events[0];
      const step = runSteps.get(event.id);
      positioned.set(period, [
        { event, yOffset: step === undefined ? 0 : step * DOT_PITCH, xFan: 0 },
      ]);
      continue;
    }

    if (events.length === 0) {
      positioned.set(period, []);
      continue;
    }

    const groups = groupByBook(events);
    const stack = [];
    let previousBottom = 0;

    groups.forEach((group, groupIndex) => {
      const base = groupIndex === 0 ? 0 : previousBottom + BOOK_GAP;
      group.events.forEach((event, index) => {
        const offset = groupIndex === 0 ? base - index * DOT_PITCH : base + index * DOT_PITCH;
        stack.push({ event, yOffset: offset, xFan: 0 });
      });
      // The first group grows up from the spine, so its bottom stays at base.
      const lastIndex = group.events.length - 1;
      previousBottom = groupIndex === 0 ? base : base + lastIndex * DOT_PITCH;
    });

    const lowest = Math.min(...stack.map((p) => p.yOffset));
    const highest = Math.max(...stack.map((p) => p.yOffset));
    let shift = 0;
    if (lowest < -SPINE_LIMIT) shift = -SPINE_LIMIT - lowest;
    else if (highest > SPINE_LIMIT) shift = SPINE_LIMIT - highest;
    if (shift !== 0) {
      for (const spot of stack) spot.yOffset += shift;
    }

    positioned.set(period, stack);
  }

  return positioned;
}
