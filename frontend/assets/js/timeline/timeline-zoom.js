/**
 * Timeline zoom and pan module.
 *
 * The gestures themselves belong to diagram-gestures/pan-zoom.js, shared
 * with the arbor and the maps; this module mounts that controller on the
 * timeline container, builds the zoom controls, and keeps the names the
 * rest of the timeline calls: `getScale`, `getPan`, `onTransformChange`,
 * `mountZoomControls` and `setTransform`. A press on a dot or a stack can
 * become a drag; a press on the control bar cannot.
 *
 * `renderTimeline` (timeline-render.js) replaces the world element on every
 * render and calls `mountZoomControls` again, so the view is kept here and
 * reapplied to the new world: a re-render with new data keeps the reader's
 * place, clamped to the new content box.
 *
 * The content box is the drawn world: as wide as `.timeline-inner`, whose
 * width carries the wider dense periods, and as tall as the container, so
 * the middle of the view stays on the diagram while the home view (pan
 * 0, 0, scale 1, under the era heading band) is never clamped away.
 *
 * Listeners registered with `onTransformChange` receive `{panX, panY,
 * scale}` after each applied view; the era heading band and the drawn
 * period range follow the view through them. `onGestureStart` listeners
 * run when a press becomes a drag or pinch, so the tooltip can hide.
 * The live scale is also published as `--timeline-zoom-scale` on the world
 * for the line-stability and stack stylesheets.
 *
 * @module timeline/timeline-zoom
 */

import { mountPanZoom } from "../diagram-gestures/pan-zoom.js";

/** Minimum zoom scale. */
export const SCALE_MIN = 0.3;

/** Maximum zoom scale. */
export const SCALE_MAX = 3.0;

/** One button press zooms by this factor, about the middle of the view. */
const ZOOM_FACTOR = 1.25;

/** The home view: the start of the timeline at scale 1. */
const HOME_VIEW = { x: 0, y: 0, scale: 1 };

let controller = null;
let viewportEl = null;
let worldEl = null;
let view = { ...HOME_VIEW };

/** @type {Array<(transform:{panX:number, panY:number, scale:number}) => void>} */
const transformListeners = [];

/** @type {Array<() => void>} */
const gestureListeners = [];

/**
 * Get the current zoom scale.
 *
 * @returns {number}
 */
export function getScale() {
  return view.scale;
}

/**
 * Get the current pan offset.
 *
 * @returns {{x: number, y: number}}
 */
export function getPan() {
  return { x: view.x, y: view.y };
}

/**
 * Register a listener called after each applied view, with the new
 * `{panX, panY, scale}`.
 *
 * @param {(transform:{panX:number, panY:number, scale:number}) => void} listener
 */
export function onTransformChange(listener) {
  transformListeners.push(listener);
}

/**
 * Register a listener called when a press becomes a drag or pinch.
 *
 * @param {() => void} listener
 */
export function onGestureStart(listener) {
  gestureListeners.push(listener);
}

/**
 * The diagram's extent in world pixels, for the controller's clamp. Read
 * from the drawn inner element, so a wider dense period widens the box.
 */
function getContentBox() {
  const inner = worldEl && worldEl.querySelector(".timeline-inner");
  const width = inner ? inner.offsetWidth || 0 : 0;
  const top = worldEl ? worldEl.offsetTop || 0 : 0;
  const left = worldEl ? worldEl.offsetLeft || 0 : 0;
  const height = viewportEl ? viewportEl.clientHeight || 0 : 0;
  return {
    minX: -left,
    minY: -top,
    maxX: width - left,
    maxY: height - top,
  };
}

/** Keep the view, publish the scale, and tell the listeners. */
function handleChange(next) {
  view = { ...next };
  if (worldEl) {
    worldEl.style.setProperty("--timeline-zoom-scale", String(next.scale));
  }
  for (const listener of transformListeners) {
    listener({ panX: next.x, panY: next.y, scale: next.scale });
  }
}

/**
 * Build one zoom control button.
 *
 * @param {string} icon - icon class from components/icons.css
 * @param {string} label - accessible name
 * @param {() => void} onClick
 * @returns {HTMLButtonElement}
 */
function controlButton(icon, label, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "btn btn--secondary";
  button.setAttribute("aria-label", label);
  button.innerHTML =
    `<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">` +
    `<use href="/assets/images/feather-sprite.svg#${icon}"></use></svg>`;
  button.addEventListener("click", onClick);
  return button;
}

/**
 * Mount the gesture controller and the zoom controls on the timeline
 * container. Called by `renderTimeline` after each render, with a fresh
 * world element; the previous controller is destroyed and the kept view is
 * reapplied, so new data does not move the reader.
 *
 * @param {HTMLElement} viewport - the `.timeline-container` element
 */
export function mountZoomControls(viewport) {
  if (!viewport) {
    console.warn("timeline-zoom: mountZoomControls called without a viewport");
    return;
  }
  const world = viewport.querySelector(".timeline-world");
  if (!world) {
    console.warn("timeline-zoom: no .timeline-world to mount on");
    return;
  }

  if (controller) controller.destroy();
  viewportEl = viewport;
  worldEl = world;
  world.classList.add("diagram-world");

  const controls = document.createElement("div");
  controls.className = "timeline-controls";
  controls.setAttribute("data-diagram-controls", "");
  controls.setAttribute("role", "toolbar");
  controls.setAttribute("aria-label", "Zoom controls");
  controls.appendChild(
    controlButton("icon-zoom-out", "Zoom out", () => {
      if (controller) controller.zoomBy(1 / ZOOM_FACTOR);
    }),
  );
  controls.appendChild(
    controlButton("icon-maximize", "Back to start", () => {
      if (controller) controller.goHome();
    }),
  );
  controls.appendChild(
    controlButton("icon-zoom-in", "Zoom in", () => {
      if (controller) controller.zoomBy(ZOOM_FACTOR);
    }),
  );
  viewport.appendChild(controls);

  const keptView = { ...view };
  controller = mountPanZoom({
    viewport,
    world,
    getContentBox,
    getHomeView: () => ({ ...HOME_VIEW }),
    limits: { minScale: SCALE_MIN, maxScale: SCALE_MAX },
    onChange: handleChange,
    onGestureStart: () => {
      for (const listener of gestureListeners) listener();
    },
  });
  // Mounting applies the home view; put the reader back where they were.
  controller.setView(keptView);
}

/**
 * Move the view to an exact pan and scale, clamped to the content box.
 * Era jumps (timeline-nav.js) and stack zooms (timeline-interactions.js)
 * go through here, so they clamp like every other move.
 *
 * @param {number} panX
 * @param {number} panY
 * @param {number} scale
 */
export function setTransform(panX, panY, scale) {
  if (
    !Number.isFinite(panX) ||
    !Number.isFinite(panY) ||
    !Number.isFinite(scale) ||
    scale <= 0
  ) {
    console.warn("timeline-zoom: ignoring a non-finite transform", {
      panX,
      panY,
      scale,
    });
    return;
  }
  const next = {
    x: panX,
    y: panY,
    scale: Math.max(SCALE_MIN, Math.min(SCALE_MAX, scale)),
  };
  if (controller) {
    controller.setView(next);
  } else {
    view = next;
  }
}
