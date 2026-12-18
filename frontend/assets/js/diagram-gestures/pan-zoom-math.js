/**
 * Pan and zoom maths for the timeline, arbor and map diagrams.
 *
 * Pure and DOM-free: pan-zoom.js owns the events and the transform write, and
 * calls these functions so every diagram clamps, zooms and reveals the same
 * way. A view is `{x, y, scale}`: a world point (wx, wy) sits at screen
 * (x + wx * scale, y + wy * scale), matching `transform-origin: 0 0` on the
 * world element (diagram-viewport.css). A content box is
 * `{minX, minY, maxX, maxY}` in world pixels at scale 1, and a viewport size
 * is `{width, height}` in screen pixels.
 *
 * @module diagram-gestures/pan-zoom-math
 */

/**
 * Whether a view can be drawn: finite pan and a positive finite scale.
 *
 * @param {{x:number, y:number, scale:number}} view
 * @returns {boolean}
 */
export function isFiniteView(view) {
  return Boolean(
    view &&
      Number.isFinite(view.x) &&
      Number.isFinite(view.y) &&
      Number.isFinite(view.scale) &&
      view.scale > 0,
  );
}

/**
 * Clamp a scale to the caller's limits. A limit that is not a positive
 * number is ignored, so a caller with no limits still gets a usable scale.
 *
 * @param {number} scale
 * @param {{minScale?:number, maxScale?:number}} [limits]
 * @returns {number}
 */
export function clampScale(scale, limits) {
  let result = scale;
  if (limits && Number.isFinite(limits.minScale) && limits.minScale > 0) {
    result = Math.max(limits.minScale, result);
  }
  if (limits && Number.isFinite(limits.maxScale) && limits.maxScale > 0) {
    result = Math.min(limits.maxScale, result);
  }
  return result;
}

/**
 * Keep the middle of the viewport on the diagram. The world point under the
 * viewport centre is clamped into the content box, so a drag, zoom, key,
 * jump or resize can never leave the diagram wholly off screen, and there
 * is no dead zone on the way back: the stored view itself is clamped, not
 * only the drawn transform.
 *
 * A viewport with no size yet (hidden, or an image still loading) and a
 * content box with no area return the view unchanged; pan-zoom.js clamps
 * again once the size is known.
 *
 * @param {{x:number, y:number, scale:number}} view
 * @param {{width:number, height:number}} viewportSize
 * @param {{minX:number, minY:number, maxX:number, maxY:number}} contentBox
 * @returns {{x:number, y:number, scale:number}}
 */
export function clampView(view, viewportSize, contentBox) {
  if (!isFiniteView(view)) return view;
  if (
    !viewportSize ||
    !(viewportSize.width > 0) ||
    !(viewportSize.height > 0) ||
    !contentBox ||
    !Number.isFinite(contentBox.minX) ||
    !Number.isFinite(contentBox.minY) ||
    !Number.isFinite(contentBox.maxX) ||
    !Number.isFinite(contentBox.maxY) ||
    contentBox.maxX < contentBox.minX ||
    contentBox.maxY < contentBox.minY
  ) {
    return { ...view };
  }

  const centreX = (viewportSize.width / 2 - view.x) / view.scale;
  const centreY = (viewportSize.height / 2 - view.y) / view.scale;
  const clampedX = Math.max(contentBox.minX, Math.min(contentBox.maxX, centreX));
  const clampedY = Math.max(contentBox.minY, Math.min(contentBox.maxY, centreY));

  return {
    x: viewportSize.width / 2 - clampedX * view.scale,
    y: viewportSize.height / 2 - clampedY * view.scale,
    scale: view.scale,
  };
}

/**
 * Zoom by `factor` while the world point under `point` (screen pixels,
 * measured from the viewport's top-left) stays under it. Buttons and keys
 * pass the viewport centre as the point, so they zoom about the middle of
 * the view instead of jumping sideways.
 *
 * @param {{x:number, y:number, scale:number}} view
 * @param {{x:number, y:number}} point
 * @param {number} factor - above 1 zooms in, below 1 zooms out
 * @param {{minScale?:number, maxScale?:number}} [limits]
 * @returns {{x:number, y:number, scale:number}}
 */
export function zoomAt(view, point, factor, limits) {
  if (
    !isFiniteView(view) ||
    !point ||
    !Number.isFinite(point.x) ||
    !Number.isFinite(point.y) ||
    !Number.isFinite(factor) ||
    factor <= 0
  ) {
    return view;
  }
  const scale = clampScale(view.scale * factor, limits);
  const ratio = scale / view.scale;
  return {
    x: point.x - (point.x - view.x) * ratio,
    y: point.y - (point.y - view.y) * ratio,
    scale,
  };
}

/**
 * The view after two fingers move: the world point under the old midpoint
 * ends up under the new midpoint, at a scale changed by the ratio of the
 * finger distances. Points are screen pixels from the viewport's top-left.
 *
 * @param {Array<{x:number, y:number}>} previousPoints - the two fingers before
 * @param {Array<{x:number, y:number}>} nextPoints - the two fingers after
 * @param {{x:number, y:number, scale:number}} view
 * @param {{minScale?:number, maxScale?:number}} [limits]
 * @returns {{x:number, y:number, scale:number}}
 */
export function pinch(previousPoints, nextPoints, view, limits) {
  const usable = (points) =>
    Array.isArray(points) &&
    points.length >= 2 &&
    points.every((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y));
  if (!isFiniteView(view) || !usable(previousPoints) || !usable(nextPoints)) {
    return view;
  }

  const midpoint = (points) => ({
    x: (points[0].x + points[1].x) / 2,
    y: (points[0].y + points[1].y) / 2,
  });
  const distance = (points) =>
    Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y);

  const previousMid = midpoint(previousPoints);
  const nextMid = midpoint(nextPoints);
  const previousDistance = distance(previousPoints);
  const nextDistance = distance(nextPoints);
  if (!(previousDistance > 0) || !(nextDistance > 0)) return view;

  // Move with the midpoint first, then zoom about where it now is, so the
  // world point between the fingers tracks them.
  const moved = {
    x: view.x + (nextMid.x - previousMid.x),
    y: view.y + (nextMid.y - previousMid.y),
    scale: view.scale,
  };
  return zoomAt(moved, nextMid, nextDistance / previousDistance, limits);
}

/**
 * Pan the least amount that brings `box` (world pixels) inside the
 * viewport, keeping `margin` screen pixels clear at the edge it crosses.
 * A box already inside returns the view unchanged, so focusing a visible
 * dot, node or pin moves nothing. A box wider than the viewport is aligned
 * to its left/top edge plus the margin.
 *
 * @param {{x:number, y:number, scale:number}} view
 * @param {{width:number, height:number}} viewportSize
 * @param {{minX:number, minY:number, maxX:number, maxY:number}} box
 * @param {number} [margin] - screen pixels kept clear
 * @returns {{x:number, y:number, scale:number}}
 */
export function revealBox(view, viewportSize, box, margin = 0) {
  if (
    !isFiniteView(view) ||
    !viewportSize ||
    !(viewportSize.width > 0) ||
    !(viewportSize.height > 0) ||
    !box ||
    !Number.isFinite(box.minX) ||
    !Number.isFinite(box.minY) ||
    !Number.isFinite(box.maxX) ||
    !Number.isFinite(box.maxY)
  ) {
    return view;
  }
  const clear = Number.isFinite(margin) && margin > 0 ? margin : 0;

  const axis = (pan, min, max, size) => {
    const start = pan + min * view.scale;
    const end = pan + max * view.scale;
    if (end - start > size - clear * 2) return pan + (clear - start);
    if (start < clear) return pan + (clear - start);
    if (end > size - clear) return pan - (end - (size - clear));
    return pan;
  };

  return {
    x: axis(view.x, box.minX, box.maxX, viewportSize.width),
    y: axis(view.y, box.minY, box.maxY, viewportSize.height),
    scale: view.scale,
  };
}
