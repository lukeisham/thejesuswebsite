/**
 * The globe of one place, turned by drag, wheel or arrow keys. record-detail.js loads
 * this module with import() for a record that has a position, and styles the
 * holder through components/globe.css, which reads the globe__ classes set here.
 *
 * @module globe-view
 */

import { areaPath, CENTRE, circleRing, linePath, projector, RADIUS, screenPoint, VIEW_SIZE } from "./globe-projection.js";
import { LAKES, LAND } from "./land.js";

// [lat, lng]. Every globe marks it, so a reader can place the event against it.
const JERUSALEM = [31.78, 35.23];
const DIAMOND = 7;
// The opening view leans towards the place without putting a pole in the middle.
const OPENING_TILT_SHARE = 0.8;
const OPENING_TILT_MAX = 35;
const DRAG_TILT_MAX = 80;
const DRAG_DEGREES_ACROSS = 180;
const KEY_STEP = 10;
// Pixels in one line, for a mouse that reports its wheel in lines.
const LINE_PX = 16;
const KEY_TURNS = {
  ArrowLeft: [0, -KEY_STEP],
  ArrowRight: [0, KEY_STEP],
  ArrowUp: [KEY_STEP, 0],
  ArrowDown: [-KEY_STEP, 0],
};

const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));

const range = (from, to, step) => Array.from({ length: (to - from) / step + 1 }, (_, i) => from + i * step);
const GRID_LINES = [
  ...range(-180, 150, 30).map((lng) => range(-80, 80, 4).map((lat) => [lat, lng])),
  ...range(-60, 60, 30).map((lat) => range(-180, 180, 4).map((lng) => [lat, lng])),
];

function shape(tag, className, parent, attributes = {}) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  node.setAttribute("class", className);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  parent.append(node);
  return node;
}

// Builds the drawing once and returns the function that redraws it for a view.
function drawing(svg, { lat, lng, radiusKm }) {
  const disc = { cx: CENTRE, cy: CENTRE, r: RADIUS };
  shape("circle", "globe__sea", svg, disc);
  const grid = shape("path", "globe__grid", svg);
  const land = shape("path", "globe__land", svg);
  const lakes = shape("path", "globe__lake", svg);
  shape("circle", "globe__rim", svg, disc);
  // The event marks come after the city, so an event near Jerusalem is on top.
  const city = shape("path", "globe__city", svg);
  const area = radiusKm ? shape("path", "globe__area", svg) : null;
  const region = radiusKm ? [circleRing(lat, lng, radiusKm)] : null;
  const marks = radiusKm ? [] : [shape("circle", "globe__ring", svg, { r: 12 }), shape("circle", "globe__dot", svg, { r: 5 })];

  return ([viewLat, viewLng]) => {
    const project = projector(viewLat, viewLng);
    grid.setAttribute("d", GRID_LINES.map((line) => linePath(line, project)).join(""));
    land.setAttribute("d", areaPath(LAND, project));
    lakes.setAttribute("d", areaPath(LAKES, project));

    const jerusalem = project(...JERUSALEM);
    const [x, y] = screenPoint(jerusalem);
    city.setAttribute("d", jerusalem[2] > 0
      ? `M${x} ${y - DIAMOND}l${DIAMOND} ${DIAMOND}l${-DIAMOND} ${DIAMOND}l${-DIAMOND} ${-DIAMOND}z`
      : "");

    if (area) area.setAttribute("d", areaPath(region, project));
    const place = project(lat, lng);
    const [px, py] = screenPoint(place);
    for (const mark of marks) {
      mark.setAttribute("cx", px);
      mark.setAttribute("cy", py);
      mark.setAttribute("display", place[2] > 0 ? "inline" : "none");
    }
  };
}

/**
 * @param {HTMLElement} container - An empty holder. It takes focus.
 * @param {object} place
 * @param {number} place.lat
 * @param {number} place.lng
 * @param {number|null} [place.radiusKm] - Set for a region, which is shaded.
 * @param {string} place.label - What the globe shows, as a sentence.
 * @returns {void}
 */
export function mountGlobe(container, { lat, lng, radiusKm, label }) {
  const svg = shape("svg", "globe__drawing", container, { viewBox: `0 0 ${VIEW_SIZE} ${VIEW_SIZE}`, "aria-hidden": "true" });
  const redraw = drawing(svg, { lat, lng, radiusKm });
  let view = [clamp(lat * OPENING_TILT_SHARE, OPENING_TILT_MAX), lng];
  let waiting = false;
  // A pointer can report more often than the screen refreshes, so the moves of
  // one frame are drawn once.
  const turn = (up, east) => {
    view = [clamp(view[0] + up, DRAG_TILT_MAX), ((view[1] + east + 540) % 360) - 180];
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(() => {
      waiting = false;
      redraw(view);
    });
  };

  container.tabIndex = 0;
  // "application" makes a screen reader pass the arrow keys through.
  container.setAttribute("role", "application");
  container.setAttribute("aria-label", `${label} Drag or use the arrow keys to turn the globe.`);

  let last = null;
  let pointer = null;
  container.addEventListener("pointerdown", (event) => {
    // A second finger would otherwise take over and make the globe jump.
    if (event.button !== 0 || last) return;
    pointer = event.pointerId;
    last = [event.clientX, event.clientY];
    container.setPointerCapture(event.pointerId);
  });
  container.addEventListener("pointermove", (event) => {
    if (!last || event.pointerId !== pointer) return;
    const perPixel = DRAG_DEGREES_ACROSS / container.clientWidth;
    const dx = event.clientX - last[0];
    // A finger's up and down movement scrolls the page (touch-action: pan-y).
    const dy = event.pointerType === "touch" ? 0 : event.clientY - last[1];
    last = [event.clientX, event.clientY];
    turn(dy * perPixel, -dx * perPixel);
  });
  const stop = (event) => {
    if (event.pointerId === pointer) last = null;
  };
  container.addEventListener("pointerup", stop);
  container.addEventListener("pointercancel", stop);
  container.addEventListener("lostpointercapture", stop);
  // The wheel moves what the pointer is over, as on the maps and diagrams
  // (diagram-gestures/pan-zoom.js): inside the box the globe, outside it the
  // page. Ctrl or Cmd stays with the browser, since the globe has no zoom.
  container.addEventListener("wheel", (event) => {
    if (event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? LINE_PX : event.deltaMode === 2 ? container.clientWidth : 1;
    const perPixel = (DRAG_DEGREES_ACROSS / container.clientWidth) * unit;
    const sideways = event.shiftKey && !event.deltaX;
    const dx = sideways ? event.deltaY : event.deltaX;
    const dy = sideways ? 0 : event.deltaY;
    turn(-dy * perPixel, dx * perPixel);
  }, { passive: false });
  container.addEventListener("keydown", (event) => {
    if (!Object.hasOwn(KEY_TURNS, event.key) || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    turn(...KEY_TURNS[event.key]);
  });

  redraw(view);
}
