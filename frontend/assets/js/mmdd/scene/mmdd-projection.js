/**
 * The 2.5D projection of the depth diagrams (setup/STYLE_GUIDE/mmdd.md §15.1).
 * The artwork, the record cards and the flow line all go through `project`, so
 * a change here moves them together.
 *
 * At the focus depth it equals the transform of diagram-gestures/pan-zoom.js
 * (screen = world x scale + view), so a zoom at the pointer stays true.
 *
 * @module mmdd/scene/mmdd-projection
 */

/** The camera's distance from the focus depth, world units. */
export const FOCAL = 1000;
/** Nothing is drawn nearer to the camera than this. */
export const NEAR = 200;
/** One diagram is a square tile of this side. */
export const TILE = 1000;

function opacityFor(k) {
  if (k <= 1) return Math.max(0.35, k);
  return Math.max(0, Math.min(1, 1 - (k - 1.5)));
}

/**
 * Where a world point lands on screen.
 *
 * @param {{x: number, y: number, z: number}} point - World units; larger z is farther.
 * @param {{x: number, y: number, scale: number, focus: number}} camera - The
 *   pan and zoom view, and the depth that is drawn at true size.
 * @param {{width: number, height: number}} size - The diagram box.
 * @returns {{x: number, y: number, scale: number, k: number, opacity: number, visible: boolean}}
 *   `scale` is screen pixels for one world unit; `k` is the depth part of it.
 */
export function project(point, camera, size) {
  const distance = FOCAL + point.z - camera.focus;
  const visible = distance >= NEAR;
  const k = FOCAL / Math.max(distance, NEAR);
  const centreX = size.width / 2;
  const centreY = size.height / 2;
  return {
    x: centreX + (point.x * camera.scale + camera.x - centreX) * k,
    y: centreY + (point.y * camera.scale + camera.y - centreY) * k,
    scale: camera.scale * k,
    k,
    opacity: visible ? opacityFor(k) : 0,
    visible: visible && opacityFor(k) > 0,
  };
}
