/**
 * Timeline zoom and pan module.
 *
 * The gestures themselves belong to diagram-gestures/pan-zoom.js, shared
 * with the arbor and the maps; this module mounts that controller on the
 * timeline container, builds the zoom controls, and keeps the names the
 * rest of the timeline calls: `getScale`, `getPan`, `onTransformChange`,
 * `mountZoomControls`, `setTransform` and `setHomeView`. A press on a dot or a stack can
 * become a drag. The controls go in the footer slot
 * `#diagram-controls-slot` of the timeline pages (layout/footer.css).
 *
 * `renderTimeline` (timeline-render.js) replaces the world element on every
 * render and calls `mountZoomControls` again, so the view is kept here and
 * reapplied to the new world: a re-render with new data keeps the reader's
 * place, clamped to the new content box.
 *
 * The content box is the drawn world: as wide as `.timeline-inner`, whose
 * width carries the wider dense periods, and as tall as the container, so
 * the middle of the view stays on the diagram while the start view (pan
 * 0, 0, scale 1, under the era heading band) is never clamped away.
 *
 * A zoom keeps the bottom of the period caption strip still, and the start
 * view is lowered until the Parables box is midway between that strip and the
 * spine. The two together keep the box midway at every zoom, until the reader
 * drags up or down (timeline.md row 25).
 *
 * The home view is where Back to start, `0` and `Home` go: the start view,
 * unless timeline-nav.js names another with `setHomeView` for an era page.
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

/** The start of the timeline at scale 1, before `getStartPanY` lowers it. */
const START_VIEW = { x: 0, y: 0, scale: 1 };

let controller = null;
let viewportEl = null;
let worldEl = null;
let view = { ...START_VIEW };
/** True once `view` was set on a box with a size, so a render keeps it. */
let placed = false;
/** @type {() => ({x:number, y:number, scale:number}|null)} */
let homeView = () => startView();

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
 * The bottom of the period caption strip, in the units of the pan's y.
 * Null before a render has drawn the strip.
 */
function getZoomAnchorY() {
  const band = viewportEl?.querySelector(".timeline-period-band");
  if (!band || !worldEl) return null;
  return band.offsetTop + band.offsetHeight - worldEl.offsetTop;
}

/**
 * The pan's y at the start view: it puts the Parables box midway between the
 * caption strip and the spine. 0 before a render has drawn all three.
 *
 * @returns {number} screen pixels at scale 1
 */
export function getStartPanY() {
  const anchor = getZoomAnchorY();
  const box = worldEl?.querySelector(".timeline-parables");
  const spine = worldEl?.querySelector(".timeline-spine");
  if (anchor === null || !box || !spine) return 0;
  // The spine is centred on its `top` by a transform, which offsetTop ignores.
  const gapBelow = spine.offsetTop - spine.offsetHeight / 2 - box.offsetTop - box.offsetHeight;
  const gapAbove = box.offsetTop - anchor;
  // The box and the spine move together, so only the gap above grows.
  return gapBelow - gapAbove;
}

function startView() {
  return { ...START_VIEW, y: getStartPanY() };
}

/**
 * The diagram's extent in world pixels, for the controller's clamp. Read
 * from the drawn inner element, so a wider dense period widens the box.
 *
 * @param {number} scale - the scale being clamped
 */
function getContentBox(scale) {
  const inner = worldEl && worldEl.querySelector(".timeline-inner");
  const width = inner ? inner.offsetWidth || 0 : 0;
  const top = worldEl ? worldEl.offsetTop || 0 : 0;
  const left = worldEl ? worldEl.offsetLeft || 0 : 0;
  const height = viewportEl ? viewportEl.clientHeight || 0 : 0;
  return {
    minX: -left,
    minY: -top,
    maxX: width - left,
    // Zoomed out, a view anchored under the headings has its middle far below
    // the world; a shorter box would push the diagram back down.
    maxY: Math.max(height - top, (height / 2 - (getZoomAnchorY() ?? 0)) / scale),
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
 * Name the view that Back to start, `0` and `Home` restore. It is asked for
 * at each use, because the period widths and the box width can change after
 * the page opens. A null answer gives the start of the timeline.
 *
 * @param {() => ({x:number, y:number, scale:number}|null)} provider
 */
export function setHomeView(provider) {
  homeView = provider;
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
  controls.className = "diagram-controls";
  controls.setAttribute("role", "toolbar");
  controls.setAttribute("aria-label", "Zoom controls");
  const zoomOut = controlButton("icon-zoom-out", "Zoom out", () => {
    if (controller) controller.zoomBy(1 / ZOOM_FACTOR);
  });
  const reset = controlButton("icon-maximize", "Back to start", () => {
    if (controller) controller.goHome();
  });
  const zoomIn = controlButton("icon-zoom-in", "Zoom in", () => {
    if (controller) controller.zoomBy(ZOOM_FACTOR);
  });
  // footer.css hides these two on a phone.
  zoomOut.setAttribute("data-zoom-step", "");
  zoomIn.setAttribute("data-zoom-step", "");
  controls.append(zoomOut, reset, zoomIn);

  // replaceChildren, so a redraw never doubles the toolbar.
  const slot = document.getElementById("diagram-controls-slot");
  if (slot) {
    slot.replaceChildren(controls);
  } else {
    console.warn("timeline-zoom: no #diagram-controls-slot for the zoom controls");
  }

  const keptView = placed ? { ...view } : null;
  controller = mountPanZoom({
    viewport,
    world,
    controls,
    getContentBox,
    getHomeView: () => homeView() ?? startView(),
    getZoomAnchorY,
    limits: { minScale: SCALE_MIN, maxScale: SCALE_MAX },
    onChange: handleChange,
    onGestureStart: () => {
      for (const listener of gestureListeners) listener();
    },
  });
  // Mounting applies the home view; put the reader back where they were.
  if (keptView) controller.setView(keptView);
  placed = viewport.clientHeight > 0;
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
