/**
 * Timeline period layout.
 *
 * Pure, DOM-free. The only place that turns a period index into a position
 * along the time axis (setup/ARCHITECTURE/timeline.md, row 19). A period is as
 * wide as its nodes need, so no period position can be worked out from its
 * index alone.
 *
 * Called by timeline-render.js, timeline-zoom.js and manual-placement.js on
 * the public page, and by the admin editor through
 * cluster-logic-bridge/timeline-bridge.js. timeline-transform.js and
 * timeline-era-heading-placement.js take a layout as input.
 *
 * @module cluster-logic/period-layout
 */

import { BASE_PX_PER_PERIOD } from "../timeline/timeline-geometry.js";

/** Periods that are wider than `BASE_PX_PER_PERIOD` whatever their node count,
 * by index in the period list (`TIMELINE_PERIODS` in timeline-data.js, mirrored
 * by the admin timeline-geometry.js;
 * period-layout.test.js checks the two names).
 * 0, PreIncarnation: its era has no other period, and at zoom 1 its heading must
 * fit over its own bar, or that heading and the next one stack in two lanes
 * (timeline-era-heading-placement.js).
 * 8, OldTestamentIsaiah: its dots are stacked by hand, one column per chapter,
 * and clampToPeriod would squeeze the outer columns of a narrower period.
 * 11-14, Early Life; 15-17, Life; 22-26, Judean Ministry: these eras get extra
 * room along the axis. */
export const MIN_PERIOD_PX = new Map([
  [0, 170],
  [8, 600],
  [11, 160], [12, 160], [13, 160], [14, 160],
  [15, 170], [16, 170], [17, 170],
  [22, 260], [23, 260], [24, 260], [25, 260], [26, 260],
]);

/** A period with more nodes than this is dense: it widens to fit them. */
const DENSE_ABOVE = 10;

/** Columns of the unplaced nodes of a period. `placeNode` wraps them with the
 * same two numbers, so a period is always wide enough for its columns. */
export const DENSE_COLUMN_OPTIONS = { rowsPerColumn: 10, columnPitchPx: 40 };

/**
 * @typedef {Object} PeriodLayout
 * @property {number[]} starts - left edge of each period, world pixels
 * @property {number[]} widths - length of each period along the time axis
 * @property {number} total - length of the whole timeline
 */

/**
 * Whether a period with this many nodes is dense.
 *
 * @param {number} count
 * @returns {boolean}
 */
export function isDensePeriod(count) {
  return count > DENSE_ABOVE;
}

/**
 * Lay the periods end to end. A period that is not dense keeps
 * `BASE_PX_PER_PERIOD`, or its `MIN_PERIOD_PX`; a dense one is as wide as its
 * columns, and no narrower than that.
 *
 * @param {number[]} counts - number of nodes in each period, by period index
 * @param {{rowsPerColumn:number, columnPitchPx:number}} [options]
 * @returns {PeriodLayout}
 */
export function computePeriodLayout(counts, options = DENSE_COLUMN_OPTIONS) {
  const layout = { starts: [], widths: [], total: 0 };
  if (!Array.isArray(counts)) {
    console.warn("period-layout: counts is not a list", { counts });
    return layout;
  }

  for (let i = 0; i < counts.length; i++) {
    let count = counts[i];
    if (!Number.isFinite(count) || count < 0) {
      console.warn("period-layout: invalid node count, using 0", { index: i, count });
      count = 0;
    }
    const columns = Math.ceil(count / options.rowsPerColumn);
    const narrowest = MIN_PERIOD_PX.get(i) ?? BASE_PX_PER_PERIOD;
    const width = isDensePeriod(count)
      ? Math.max(narrowest, columns * options.columnPitchPx)
      : narrowest;
    layout.starts.push(layout.total);
    layout.widths.push(width);
    layout.total += width;
  }
  return layout;
}

/**
 * Centre of a period along the time axis. A stored x offset is measured from
 * here. An index past the last period gives the centre of one base slot after
 * the end, where the editor draws a record with an unknown period.
 *
 * @param {PeriodLayout} layout
 * @param {number} index - period index
 * @returns {number} world pixels
 */
export function periodCentre(layout, index) {
  if (!(index >= 0 && index < layout.widths.length)) {
    console.warn("period-layout: no period at this index", { index });
    return layout.total + BASE_PX_PER_PERIOD / 2;
  }
  return layout.starts[index] + layout.widths[index] / 2;
}

/**
 * The periods to draw for a view of the timeline: those that touch
 * the view or one view's width to either side of it.
 *
 * @param {PeriodLayout} layout
 * @param {number} panX - horizontal pan, screen pixels
 * @param {number} scale - zoom scale, above 0
 * @param {number} viewportWidth - width of the view, screen pixels
 * @returns {{first:number, last:number}} indexes, inclusive; `last` is below
 *   `first` when the view holds no period. Bad input gives every period.
 */
export function visiblePeriodRange(layout, panX, scale, viewportWidth) {
  const count = layout.widths.length;
  if (!Number.isFinite(panX) || !(scale > 0) || !(viewportWidth > 0)) {
    console.warn("period-layout: invalid view, drawing every period", { panX, scale, viewportWidth });
    return { first: 0, last: count - 1 };
  }

  const left = (-panX - viewportWidth) / scale;
  const right = (2 * viewportWidth - panX) / scale;
  let first = 0;
  while (first < count && layout.starts[first] + layout.widths[first] <= left) first++;
  let last = count - 1;
  while (last >= 0 && layout.starts[last] >= right) last--;
  return { first, last };
}
