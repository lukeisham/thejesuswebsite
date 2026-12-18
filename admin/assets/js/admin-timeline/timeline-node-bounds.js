/**
 * Admin timeline node bounds module.
 *
 * Clamps a timeline node's offsets while it is dragged. Called by
 * timeline-node-drag.js on every pointer move and on drop.
 *
 * Both clamps delegate to `window.AdminTimelineOffsets`
 * (cluster-logic-bridge/timeline-bridge.js, which must load first; the call
 * happens at drag time and has no guard). The limits therefore come from
 * cluster-logic/timeline-offsets.js, the same module whose limits the API
 * matches in `validateOffsets` (setup/ARCHITECTURE/timeline.md, row 2); no
 * limit arithmetic lives here.
 *
 * - offsetX is measured from the period centre in units of the base period. A
 *   drag stops just inside the period's edge (`DRAG_MARGIN_X`), so the dot stays
 *   in its period. A dot saved further out keeps its own start as the limit, so
 *   grabbing it does not pull it back across the period; it can still move
 *   inwards.
 * - offsetY is a fraction of the canvas height from the spine, limited to the
 *   range the API stores.
 *
 * @module admin-timeline/timeline-node-bounds
 */

window.AdminTimelineNodeBounds = {};

(function () {
  var Bounds = window.AdminTimelineNodeBounds;

  /**
   * @param {number} fraction - offset fraction
   * @param {number} startFraction - the offset where the drag began
   * @param {number} periodWidthPx - width of the node's period, world pixels
   * @returns {number} the fraction, clamped by `clampDragOffsetX`
   */
  Bounds.clampOffsetX = function (fraction, startFraction, periodWidthPx) {
    return window.AdminTimelineOffsets.clampDragOffsetX(fraction, startFraction, periodWidthPx);
  };

  /**
   * @param {number} fraction - offset fraction
   * @returns {number} the fraction, limited to `OFFSET_LIMIT_Y` either way
   */
  Bounds.clampOffsetY = function (fraction) {
    return window.AdminTimelineOffsets.clampOffsetY(fraction);
  };
})();
