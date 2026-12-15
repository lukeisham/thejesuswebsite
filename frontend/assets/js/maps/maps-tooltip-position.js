/**
 * Map tooltip position.
 *
 * Pure position maths for the map tooltip, shared by every map page
 * through maps-interactions.js. No DOM reads: the caller measures the
 * tooltip and the window and passes the sizes in.
 *
 * @module maps/maps-tooltip-position
 */

/**
 * The window point an event happened at, for mouse and touch alike.
 * A touch event carries no clientX of its own, so the point comes from
 * its first touch; without one the tooltip position would be NaN.
 *
 * @param {MouseEvent|TouchEvent} e
 * @returns {{x: number, y: number}|null} Window coordinates, or null
 *   when the event has no point.
 */
export function eventPoint(e) {
  const touch = e?.touches?.[0] ?? e?.changedTouches?.[0];
  const x = e?.clientX ?? touch?.clientX;
  const y = e?.clientY ?? touch?.clientY;
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    console.warn("eventPoint: event has no point", e);
    return null;
  }
  return { x, y };
}

/**
 * Where the tooltip's top-left corner goes, in window coordinates.
 * `.map-tooltip` is `position: fixed` (maps-canvas.css), so left and
 * top are measured from the window, never from the map container:
 * container coordinates put the tooltip away from its pin whenever
 * the container is offset in the window or the page is scrolled.
 *
 * @param {{x: number, y: number}} point - The pointer, in window coordinates.
 * @param {{width: number, height: number}} size - The tooltip's measured size.
 * @param {{width: number, height: number}} viewport - The window's size.
 * @returns {{left: number, top: number}} Window coordinates, never negative.
 */
export function placeTooltip(point, size, viewport) {
  let left = point.x + 16;
  if (left + size.width > viewport.width) {
    left = point.x - size.width - 16;
  }

  let top = point.y - 8;
  if (top < 0) {
    top = point.y + 16;
  }
  if (top + size.height > viewport.height) {
    top = point.y - size.height - 8;
  }

  return { left: Math.max(0, left), top: Math.max(0, top) };
}
