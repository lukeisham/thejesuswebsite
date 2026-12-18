/**
 * Timeline transform math module.
 *
 * Pure, DOM-free functions for computing pan/zoom transform parameters to
 * centre an era in the viewport.  All inputs are numbers; all outputs are
 * plain objects.  Exported for both the frontend chip-jump feature and the
 * `timeline-nav.js` module that drives it.
 *
 * Coordinate model (matching timeline-zoom.js):
 *   - transform-origin: 0 0 on .timeline-world
 *   - A world point (wx, wy) maps to viewport coordinates as:
 *       vx = panX + wx * scale
 *       vy = panY + wy * scale
 *   - To centre world point (wx, wy) at viewport centre (vw/2, vh/2):
 *       panX = vw/2 - wx * scale
 *       panY = vh/2 - wy * scale
 *
 * See also:
 *   - timeline-data.js     (ERA_BOUNDARIES, period indices)
 *   - cluster-logic/period-layout.js (the layout that the era functions take;
 *     timeline-nav.js passes the drawn one from timeline-render.js)
 *   - timeline-zoom.js     (`setTransform` calls `clampPan`)
 *
 * @module timeline/timeline-transform
 */

import { ERA_BOUNDARIES } from "./timeline-data.js";

/**
 * Return the world-pixel bounding box for an era: from the left edge of its
 * first period to the right edge of its last. "all" / "All" gives the whole
 * timeline.
 *
 * @param {string} eraKey — a key of ERA_BOUNDARIES, or "all"/"All"
 * @param {{starts:number[], widths:number[], total:number}} layout - the period layout
 * @returns {{ minX: number, maxX: number, minY: number, maxY: number }|null}
 *   null if the era key is unrecognised.
 */
export function getEraWorldBounds(eraKey, layout) {
  if (eraKey === "all" || eraKey === "All") {
    return { minX: 0, maxX: layout.total, minY: 0, maxY: 0 };
  }

  const bounds = ERA_BOUNDARIES[eraKey];
  if (!bounds) {
    console.warn(
      "timeline-transform: getEraWorldBounds — unrecognised era key",
      { eraKey },
    );
    return null;
  }

  return {
    minX: layout.starts[bounds.start],
    maxX: layout.starts[bounds.end] + layout.widths[bounds.end],
    minY: 0,
    maxY: 0,
  };
}

/**
 * Compute the pan offset needed to centre an era horizontally in the viewport
 * at the given zoom scale. The vertical pan is always 0: the era is not
 * centred vertically.
 *
 * The formula accounts for transform-origin: 0 0 on .timeline-world:
 *   panX = viewportWidth/2 - eraCentreX * scale
 *   panY = 0
 *
 * `panY` stays 0 because the world has no vertical era bounds: an era is a
 * span along the time axis only, and the dots sit around a fixed spine, so
 * there is no vertical centre to move to. The admin timeline-transform.js
 * returns the same 0.
 *
 * @param {string}  eraKey         — canonical era key, or "all"/"All"
 * @param {{starts:number[], widths:number[], total:number}} layout - the period layout
 * @param {number}  viewportWidth  — width of the viewport in CSS pixels
 * @param {number}  [scale=1.0]    — desired zoom scale
 * @returns {{ panX: number, panY: number }|null}
 *   null if the era key is unrecognised.
 */
export function computePanForEra(eraKey, layout, viewportWidth, scale) {
  if (scale == null) scale = 1.0;

  const bounds = getEraWorldBounds(eraKey, layout);
  if (!bounds) return null;

  const eraCentreX = (bounds.minX + bounds.maxX) / 2;

  const panX = viewportWidth / 2 - eraCentreX * scale;
  const panY = 0;

  return { panX, panY };
}

/**
 * Clamp a pan offset so the world remains at least partially visible within
 * the viewport — never pan so far that the entire world is off-screen.
 *
 * The world extends horizontally from 0 to worldWidth pixels (at scale 1).
 * After clamping, at least one edge of the world will be inside or touching
 * the viewport.
 *
 * @param {number} panX        — proposed pan X
 * @param {number} panY        — proposed pan Y
 * @param {number} scale       — current zoom scale
 * @param {number} worldWidth  — total world width in base pixels (at scale 1)
 * @returns {{ panX: number, panY: number }}
 */
export function clampPan(panX, panY, scale, worldWidth) {
  // At the current scale, the world spans worldWidth * scale viewport pixels.
  // Pan must keep at least some portion visible — don't pan past the edges.
  const scaledWorld = worldWidth * scale;

  // Allow panning up to 90% past the left edge so a sliver stays visible.
  const minPanX = -scaledWorld * 0.9;
  const maxPanX = worldWidth * 0.1; // keep a sliver of the right edge

  return {
    panX: Math.max(minPanX, Math.min(maxPanX, panX)),
    panY: panY,
  };
}
