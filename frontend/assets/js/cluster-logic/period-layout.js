/**
 * Timeline period layout.
 *
 * Pure, DOM-free. The only place that turns a period index into a position
 * along the time axis (setup/ARCHITECTURE/timeline.md, row 19). A period is as
 * wide as its nodes need, so no period position can be worked out from its
 * index alone.
 *
 * Called by timeline-render.js, timeline-zoom.js, cluster-placement.js and
 * cluster-labels.js on the public page, and by the admin editor through
 * cluster-logic-bridge/timeline-bridge.js. timeline-transform.js and
 * timeline-era-heading-placement.js take a layout as input.
 *
 * @module cluster-logic/period-layout
 */

import { BASE_PX_PER_PERIOD } from "../timeline/timeline-geometry.js";

/** A period with more nodes than this is dense: its nodes sit in columns. */
const DENSE_ABOVE = 10;

/** Columns of a dense period on the horizontal layout and in the editor.
 * `computeDotPositions` places the nodes with the same two numbers, so a period
 * is always wide enough for its columns. */
export const DENSE_COLUMN_OPTIONS = { rowsPerColumn: 10, columnPitchPx: 40 };

/** The vertical (mobile) layout scrolls, so a dense period takes one node per row. */
export const DENSE_ROW_OPTIONS = { rowsPerColumn: 1, columnPitchPx: 24 };

/**
 * @typedef {Object} PeriodLayout
 * @property {number[]} starts - left (or top) edge of each period, world pixels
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
 * `BASE_PX_PER_PERIOD`; a dense one is as wide as its columns.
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
    const width = isDensePeriod(count)
      ? Math.max(BASE_PX_PER_PERIOD, columns * options.columnPitchPx)
      : BASE_PX_PER_PERIOD;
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
 * The periods to draw for a view of the horizontal timeline: those that touch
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
