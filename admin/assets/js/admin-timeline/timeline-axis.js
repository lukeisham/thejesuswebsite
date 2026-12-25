/**
 * Admin timeline axis module.
 *
 * Renders the horizontal axis line, the era divider lines and the Parables box for the timeline
 * editor, in world coordinates, and holds the period layout that every other
 * editor script reads (`getPeriodLayout`). timeline-events.js builds the layout
 * from the loaded records and passes it to `renderAxis`. The axis is `CANVAS_HEIGHT_PX` tall, the height of the public
 * timeline's dot field, so a dot at a given percentage sits at the same pixel
 * height as on the public page. Zoom is a CSS transform on the
 * `.admin-timeline-world` wrapper; the axis itself always renders at scale 1.
 * The era heading band is drawn by timeline-events.js.
 *
 * Connections: `Axis.init` is called by the inline script in
 * admin/diagrams/timeline.html, which hands in `#timeline-axis`. `renderAxis`
 * empties that element, so the dots, labels and leaders that
 * timeline-events.js renders into it exist only after `init` has run; init
 * runs first. `periodToX` and `periodWidth` place each dot for
 * timeline-events.js and timeline-node-drag.js; timeline-transform.js and
 * timeline-zoom.js read the layout for era jumps and pan limits. `eraStartX` must match the public
 * `layoutEraMarkersHorizontal` (setup/ARCHITECTURE/timeline.md, row 7).
 * Reads `AdminTimelineGeometry`, and `AdminTimelinePeriodLayout` and
 * `AdminTimelineParables` from cluster-logic-bridge/timeline-bridge.js. All
 * load first.
 *
 * The maths functions are DOM-free so tests can check round-trip stability and
 * era-boundary mapping (admin/tests/admin-timeline.test.js).
 *
 * @module admin-timeline/timeline-axis
 */

window.AdminTimelineAxis = {};
const Axis = window.AdminTimelineAxis;

/* ── Constants from timeline-geometry.js ───────────────────────────────────── */

const ERA_ORDER = window.AdminTimelineGeometry.ERA_ORDER;
const PERIOD_ORDER = window.AdminTimelineGeometry.TIMELINE_PERIODS;
const ERA_STARTS = window.AdminTimelineGeometry.ERA_STARTS;

/** Height of the dot field, equal to the public timeline's (guide row 2). */
const CANVAS_HEIGHT_PX = window.AdminTimelineGeometry.CANVAS_HEIGHT_PX;

/* ── State ─────────────────────────────────────────────────────────────────── */

/** @type {HTMLElement|null} */
let axisContainer = null;

/** @type {{starts: number[], widths: number[], total: number}|null} */
let periodLayout = null;

/* ── Pure helpers ──────────────────────────────────────────────────────────── */

/**
 * Return the ordinal index of a period within the canonical order.
 * Unknown values sort last.
 *
 * @param {string} period
 * @returns {number}
 */
Axis.periodOrdinal = function (period) {
  var index = PERIOD_ORDER.indexOf(period);
  return index === -1 ? PERIOD_ORDER.length : index;
};

/**
 * The period that a record is drawn in. A record with no period is drawn under
 * the first one, so the dot, its drag start and its label all use the same slot.
 * timeline-events.js and timeline-node-drag.js both call this.
 *
 * @param {{timeline_period?: string|null}} event
 * @returns {string}
 */
Axis.placementPeriod = function (event) {
  return event.timeline_period || PERIOD_ORDER[0];
};

/**
 * Return the ordinal index of an era within the canonical order. No page code
 * calls it; admin/tests/admin-timeline.test.js does.
 *
 * @param {string} era
 * @returns {number}
 */
Axis.eraOrdinal = function (era) {
  var index = ERA_ORDER.indexOf(era);
  return index === -1 ? ERA_ORDER.length : index;
};

/**
 * The period layout that the editor is drawn on; before records load, every
 * period is empty.
 *
 * @returns {{starts: number[], widths: number[], total: number}}
 */
Axis.getPeriodLayout = function () {
  if (!periodLayout) {
    periodLayout = window.AdminTimelinePeriodLayout.computePeriodLayout(
      PERIOD_ORDER.map(function () {
        return 0;
      }),
    );
  }
  return periodLayout;
};

/**
 * Convert a timeline period to the x-position of its centre in world pixels.
 * Zoom is NOT applied here — positions are always at scale 1. An unknown period
 * sits after the last one.
 *
 * @param {string} period - the timeline_period value
 * @returns {number} x-position in world pixels
 */
Axis.periodToX = function (period) {
  return window.AdminTimelinePeriodLayout.periodCentre(
    Axis.getPeriodLayout(),
    Axis.periodOrdinal(period),
  );
};

/**
 * Width of a period in world pixels. An unknown period has the base width.
 *
 * @param {string} period
 * @returns {number}
 */
Axis.periodWidth = function (period) {
  return (
    Axis.getPeriodLayout().widths[Axis.periodOrdinal(period)] ||
    window.AdminTimelineGeometry.BASE_PX_PER_PERIOD
  );
};

/**
 * Convert an x-position (world pixels) to the period that holds it. No page code
 * calls it; admin/tests/admin-timeline.test.js checks it against `periodToX`.
 *
 * @param {number} x - x-position in world pixels
 * @returns {string} the timeline_period value, the first or last one outside the axis
 */
Axis.xToPeriod = function (x) {
  const starts = Axis.getPeriodLayout().starts;
  let index = 0;
  while (index < starts.length - 1 && starts[index + 1] <= x) index++;
  return PERIOD_ORDER[index];
};

/**
 * Convert a timeline era to the x-position where its band starts (world pixels):
 * the left edge of its first period. The era heading bars
 * (`computeEraBandLayout`) and the public `.timeline-era-marker` start there too,
 * so a divider at the period centre would sit inside the bar.
 *
 * @param {string} era
 * @returns {number}
 */
Axis.eraStartX = function (era) {
  const firstPeriod = ERA_STARTS[era];
  if (!firstPeriod) return 0;
  return Axis.getPeriodLayout().starts[Axis.periodOrdinal(firstPeriod)];
};

/**
 * The total width of the timeline at world scale.
 *
 * @returns {number}
 */
Axis.totalWidth = function () {
  return Axis.getPeriodLayout().total;
};

/* ── Rendering ─────────────────────────────────────────────────────────────── */

/**
 * Draw the axis inside the container (`#timeline-axis`).
 *
 * @param {HTMLElement} container
 * @param {{starts: number[], widths: number[], total: number}} [layout] - the
 *   period layout; without it every period is empty
 * @returns {void}
 */
Axis.init = function (container, layout) {
  if (!container) {
    console.warn("AdminTimelineAxis.init: container not provided");
    return;
  }
  axisContainer = container;
  Axis.renderAxis(layout);
};

/**
 * Render the horizontal axis line and the era divider lines, in world pixels at
 * scale 1. Empties the container first, which removes any dots that
 * timeline-events.js rendered into it.
 *
 * @param {{starts: number[], widths: number[], total: number}} [layout] - a new
 *   period layout to keep and draw
 * @returns {void}
 */
Axis.renderAxis = function (layout) {
  if (layout) periodLayout = layout;
  if (!axisContainer) return;
  axisContainer.innerHTML = "";

  const totalWidth = Axis.totalWidth();
  axisContainer.style.position = "relative";
  axisContainer.style.width = totalWidth + "px";
  axisContainer.style.minHeight = CANVAS_HEIGHT_PX + "px";

  // The first era needs no divider: it starts at the left edge of the world.
  for (let eraIndex = 1; eraIndex < ERA_ORDER.length; eraIndex++) {
    const divider = document.createElement("div");
    divider.className = "admin-timeline-era-divider";
    divider.style.position = "absolute";
    divider.style.left = Axis.eraStartX(ERA_ORDER[eraIndex]) + "px";
    divider.style.top = "0";
    divider.style.height = "100%";
    axisContainer.appendChild(divider);
  }

  const axisLine = document.createElement("div");
  axisLine.className = "admin-timeline-axis-line";
  axisLine.style.position = "absolute";
  axisLine.style.left = "0";
  axisLine.style.width = totalWidth + "px";
  axisLine.style.top = CANVAS_HEIGHT_PX / 2 + "px";
  axisContainer.appendChild(axisLine);

  renderParablesBox();
};

/**
 * Draw the public page's "Parables" box, so an admin who drags a parable dot
 * sees its edges (guide row 24). Its place along the axis comes from
 * timeline-parables.js; its top edge and height are in timeline-canvas.css.
 *
 * @returns {void}
 */
function renderParablesBox() {
  if (!window.AdminTimelineParables) {
    console.warn("AdminTimelineAxis: window.AdminTimelineParables is missing. The Parables box is not drawn.");
    return;
  }
  const extent = window.AdminTimelineParables.computeParablesBox(PERIOD_ORDER, Axis.getPeriodLayout());
  const box = document.createElement("div");
  box.className = "admin-timeline-parables";
  box.textContent = "Parables";
  box.style.left = extent.left + "px";
  box.style.width = extent.width + "px";
  axisContainer.appendChild(box);
}
