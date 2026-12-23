/**
 * Timeline node placement.
 *
 * Pure, DOM-free. An admin places each node by dragging it, and that stored
 * offset is where it is drawn. A node with no stored offset waits in a plain
 * column in the middle of its period, so it can be seen and picked up.
 *
 * Called by timeline-render.js and, through
 * cluster-logic-bridge/timeline-bridge.js, by the admin timeline-events.js.
 * Both must draw through this function, or a node shows in the editor at
 * another spot than on the public page.
 *
 * @module cluster-logic/manual-placement
 */

import { DENSE_COLUMN_OPTIONS } from "./period-layout.js";
import {
  offsetXToPixels,
  offsetYToPixels,
  boxPixelsToCrossAxisPixels,
  crossAxisToTopPercent,
  clampToPeriod,
} from "./timeline-offsets.js";

/** Distance between adjacent dots in a column, in screen pixels at zoom 1. */
const DOT_PITCH_PX = 12;

const DOT_PITCH = boxPixelsToCrossAxisPixels(DOT_PITCH_PX);

/**
 * Where to draw one node of a period.
 *
 * The column wraps with the numbers that widen the period in period-layout.js,
 * so an unplaced node never spills into the next period. `index` counts every
 * node of the period, placed or not, so dragging one node never moves another.
 *
 * @param {Object} node
 * @param {number} node.index - position of the node in its period's list
 * @param {number} node.count - number of nodes in the period
 * @param {number|null|undefined} node.offsetX - `timeline_offset_x`
 * @param {number|null|undefined} node.offsetY - `timeline_offset_y`
 * @param {number} node.centre - centre of the period, world pixels
 * @param {number} node.width - width of the period, world pixels
 * @returns {{x: number, topPercent: number}} world pixels along the axis, and
 *   the CSS `top` of the dot as a percentage
 */
export function placeNode({ index, count, offsetX, offsetY, centre, width }) {
  const { rowsPerColumn, columnPitchPx } = DENSE_COLUMN_OPTIONS;
  const column = Math.floor(index / rowsPerColumn);
  const columns = Math.ceil(count / rowsPerColumn);
  const rows = Math.min(rowsPerColumn, count - column * rowsPerColumn);

  const fromCentre =
    offsetX === null || offsetX === undefined
      ? (column - (columns - 1) / 2) * columnPitchPx
      : offsetXToPixels(clampToPeriod(offsetX, width));
  const fromSpine =
    offsetY === null || offsetY === undefined
      ? ((index % rowsPerColumn) - (rows - 1) / 2) * DOT_PITCH
      : offsetYToPixels(offsetY);

  return { x: centre + fromCentre, topPercent: crossAxisToTopPercent(fromSpine) };
}
