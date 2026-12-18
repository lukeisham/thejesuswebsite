/**
 * Shared timeline geometry module.
 *
 * The pixel constants of the timeline's world coordinates at scale 1. Zoom is a
 * CSS transform on a wrapper element (timeline-zoom.js). Where a period sits is
 * not here: cluster-logic/period-layout.js works it out from the node counts.
 *
 * The admin editor cannot import ES modules in its classic scripts, so it
 * keeps a copy of `BASE_PX_PER_PERIOD` and `TIMELINE_CANVAS_HEIGHT_PX` in
 * admin/assets/js/admin-timeline/timeline-geometry.js (`BASE_PX_PER_PERIOD`,
 * `CANVAS_HEIGHT_PX`). api/tests/guide-timeline.test.js fails when
 * the two copies differ. A stored `timeline_offset_x` or `timeline_offset_y`
 * is converted to pixels with these two values on both sides, so a mismatch
 * shows a node at one spot in the editor and another on the public page.
 *
 * Read by cluster-logic/period-layout.js (narrowest period),
 * cluster-logic/timeline-offsets.js (offset unit), timeline-render.js and
 * timeline-interactions.js.
 *
 * @module timeline/timeline-geometry
 */

/** Narrowest period at scale 1, and the unit of a stored `timeline_offset_x`.
 * Zoom is applied by the CSS transform wrapper, never by changing this value. */
export const BASE_PX_PER_PERIOD = 100;

/** Height in pixels of the timeline canvas inner box. A stored
 * `timeline_offset_y` is scaled by this height; `offsetYToPixels` in
 * cluster-logic/timeline-offsets.js says how it maps to a dot position. */
export const TIMELINE_CANVAS_HEIGHT_PX = 280;
