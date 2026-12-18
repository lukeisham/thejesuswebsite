/**
 * Timeline render module.
 *
 * Builds the DOM timeline inside `.timeline-container`. Computes horizontal
 * (desktop/tablet) or vertical (mobile, < 768px) positions from the period
 * layout (cluster-logic/period-layout.js), stacks the events of a period, draws
 * era markers and labels, and handles loading / empty states.
 *
 * The horizontal layout holds dots, labels and stacks only for the periods in or
 * near the view, so thousands of events stay usable. It draws again when a pan
 * or zoom changes those periods. The vertical layout draws every period.
 *
 * Zoom and pan are a CSS transform on a `.timeline-world` wrapper (the arbor
 * diagram works the same way), so all positions are world pixels at scale 1.
 *
 * The admin editor (admin/assets/js/admin-timeline/timeline-events.js) draws
 * the same layout from the same stored offsets. Both convert offsets with
 * cluster-logic/timeline-offsets.js and place horizontal labels with
 * cluster-logic/cluster-label-layout.js. Only the vertical (mobile) layout uses
 * cluster-label-collision.js, and the admin editor has no vertical layout.
 * setup/ARCHITECTURE/timeline.md lists the invariants and
 * api/tests/guide-timeline.test.js checks them.
 *
 * Called by timeline-interactions.js, which fetches the events, calls
 * `applyEraFilter` / `clearFilteredOut` and delegates clicks on `.timeline-stack`,
 * and wires the detail panel to the dots and labels built here (via their
 * `data-*` attributes). It calls `refreshDrawnPeriods` when a keyboard user
 * focuses a dot. timeline-nav.js reads `getPeriodLayout`.
 *
 * @module timeline/timeline-render
 */

import {
  TIMELINE_PERIODS,
  ERA_BOUNDARIES,
  ERA_LABELS,
  getPeriodIndex,
} from "./timeline-data.js";
import { createElement, batchWrite } from "../utils/dom.js";
import { debounce } from "../utils/debounce.js";
import { getClusterDensity } from "../cluster-logic/cluster-density.js";
import { computeDotPositions } from "../cluster-logic/cluster-placement.js";
import {
  computeLabelModes,
  DENSE_LABEL_SCALE,
  LABEL_FULL,
  LABEL_TRUNCATED,
  LABEL_HIDDEN,
} from "../cluster-logic/cluster-labels.js";
import {
  computePeriodLayout,
  periodCentre,
  isDensePeriod,
  visiblePeriodRange,
  DENSE_COLUMN_OPTIONS,
  DENSE_ROW_OPTIONS,
} from "../cluster-logic/period-layout.js";
import {
  BASE_PX_PER_PERIOD,
  TIMELINE_CANVAS_HEIGHT_PX,
} from "./timeline-geometry.js";
import {
  getScale,
  getPan,
  mountZoomControls,
  onTransformChange,
  setWorldWidth,
} from "./timeline-zoom.js";
import {
  resolveLabelCollisions as resolveCollisionsShared,
  tierShift,
} from "../cluster-logic/cluster-label-collision.js";
import {
  layoutLabelsBesideNodes,
  computeLeaderLine,
  DOT_CLEARANCE_PX,
} from "../cluster-logic/cluster-label-layout.js";
import { computeZoomStacks, STACK_MAX_DOTS } from "../cluster-logic/timeline-zoom-stacks.js";
import {
  offsetXToPixels,
  offsetYToPixels,
  crossAxisToTopPercent,
  crossAxisToVerticalLeftPx,
  clampToPeriod,
} from "../cluster-logic/timeline-offsets.js";
import {
  computeEraBandLayout,
  computeEraHeadingPositions,
} from "./timeline-era-heading-placement.js";

// ─── Era Headings ───────────────────────────────────────────────────────────

/** Width and height of a dot box in world pixels. Equals the `.timeline-dot`
 * size in timeline-dots.css and `DOT_SIZE` in timeline-era-heading-placement.js,
 * which estimates the same box. */
const DOT_BOX_PX = 10;

/**
 * Render the era headings of the vertical (mobile) layout: <h3> elements left
 * of the spine, placed by `computeEraHeadingPositions` so they avoid the event
 * boxes. The horizontal layout uses `renderEraBand` instead.
 *
 * @param {HTMLElement} inner — the .timeline-inner element
 * @param {Array<{era:string, y:number}>} dots — era and position of each dot
 * @param {Array<{era:string,x:number,y:number,width:number,height:number}>} labelBounds
 *   measured label boxes in world coordinates, so headings avoid label text
 *   as well as dots
 */
function renderEraHeadings(inner, dots, labelBounds) {
  const eventBounds = dots.map(({ era, y }) => ({
    era,
    x: 0,
    y,
    width: DOT_BOX_PX,
    height: DOT_BOX_PX,
  }));
  eventBounds.push(...labelBounds);

  const headings = computeEraHeadingPositions(ERA_BOUNDARIES, eventBounds, periodLayout, getScale());

  for (const h of headings) {
    const heading = createElement("h3", {
      className: `timeline-era-heading era--${eraKebab(h.era)} tier-${h.tier}`,
      style: `left:${h.x}px;top:${h.y}px`,
      textContent: ERA_LABELS[h.era] || h.era,
    });
    inner.appendChild(heading);
  }
}

/**
 * CSS class suffix for an era key, for example "GalileeMinistry" becomes
 * "galilee-ministry".
 *
 * @param {string} era
 * @returns {string}
 */
function eraKebab(era) {
  return era
    .replace(/([a-z])([A-Z])/g, "$1-$2")
    .replace(/\s+/g, "-")
    .toLowerCase();
}

// ─── Era heading band (horizontal layout) ───────────────────────────────────

/** The band element and the pieces of each era in it. */
let bandEl = null;
let bandTrackEl = null;
/** @type {Array<{era:string, heading:HTMLElement, bar:HTMLElement, leader:HTMLElement}>} */
let bandItems = [];
/** Heading widths in px by era key. They do not change with zoom. */
let bandTextWidths = {};
/** Zoom scale that the band was last laid out for. */
let bandScale = null;

/**
 * Build the era heading band above the dots, measure the headings, and lay it
 * out for the current zoom and pan. The band lives in the container, outside
 * `.timeline-world`, so the headings keep a fixed size and a fixed place at the
 * top while the world zooms and pans underneath. `syncEraBand` keeps it in step.
 *
 * @param {HTMLElement} containerEl — the .timeline-container element
 */
function renderEraBand(containerEl) {
  containerEl.querySelector(".timeline-heading-band")?.remove();

  bandEl = createElement("div", { className: "timeline-heading-band" });
  bandTrackEl = createElement("div", { className: "timeline-heading-band__track" });
  bandItems = [];

  for (const era of Object.keys(ERA_BOUNDARIES)) {
    const kebab = eraKebab(era);
    const heading = createElement("h3", {
      className: `timeline-era-heading era--${kebab}`,
      textContent: ERA_LABELS[era] || era,
    });
    const bar = createElement("span", { className: `timeline-era-bar era--${kebab}` });
    const leader = createElement("span", { className: `timeline-era-leader era--${kebab}` });
    bandTrackEl.append(bar, leader, heading);
    bandItems.push({ era, heading, bar, leader });
  }

  bandEl.appendChild(bandTrackEl);
  containerEl.appendChild(bandEl);

  // Measure once the headings are in the document; the size is fixed, so the
  // widths stay valid across zoom changes.
  bandTextWidths = {};
  for (const { era, heading } of bandItems) {
    bandTextWidths[era] = heading.offsetWidth;
  }

  bandScale = null;
  syncEraBand({ panX: getPan().x, scale: getScale() });
}

/**
 * Bring the band in step with the world transform. A zoom change lays the band
 * out again; a pan only shifts the track. Runs after every transform
 * (timeline-zoom.js `onTransformChange`) and once after each render.
 *
 * @param {{panX: number, scale: number}} state
 */
function syncEraBand({ panX, scale }) {
  if (!bandEl || !bandEl.isConnected) return;

  if (scale !== bandScale) {
    bandScale = scale;
    const layout = computeEraBandLayout(
      ERA_BOUNDARIES,
      periodLayout,
      scale,
      bandTextWidths,
    );
    for (const entry of layout) {
      const item = bandItems.find((i) => i.era === entry.era);
      if (!item) continue;
      item.heading.style.left = `${entry.textX}px`;
      item.heading.style.setProperty("--lane", String(entry.lane));
      // The bar and the leader are inset from the era edge so neighbouring
      // bars and the era divider line do not touch.
      item.bar.style.left = `${entry.x + 1}px`;
      item.bar.style.width = `${Math.max(0, entry.width - 3)}px`;
      item.leader.style.left = `${entry.x + 1}px`;
      item.leader.style.setProperty("--lane", String(entry.lane));
      item.leader.hidden = !entry.leader;
    }
  }

  bandTrackEl.style.transform = `translateX(${panX}px)`;
}

onTransformChange(syncEraBand);

// ─── Layout Functions ───────────────────────────────────────────────────────

/**
 * Read the initial era from body dataset attributes.
 * These are set by era-specific HTML pages and read at module evaluation time
 * (scripts are deferred, so DOM is parsed).
 */
export const initialEra =
  (typeof document !== "undefined" && document.body?.dataset?.initialEra) ||
  null;

/** Same breakpoint as the 767px media queries in the timeline stylesheets,
 * and as `MOBILE_QUERY` in timeline-zoom.js and
 * timeline-nav.js. If they differ, the script builds one layout while the
 * stylesheet styles the other. */
const MOBILE_QUERY = "(max-width: 767px)";

/** Equals .timeline-container min-height in pages/timeline.css; the check at the
 * end of renderTimeline warns when the horizontal layout grows taller than this.
 * The vertical layout is as tall as its periods by design and is not checked. */
const CONTAINER_MIN_HEIGHT = 600;

/** Positions of the periods at the last render; before one, every period is empty. */
let periodLayout = computePeriodLayout(TIMELINE_PERIODS.map(() => 0));

/**
 * The period layout that the timeline is drawn on.
 *
 * @returns {{starts:number[], widths:number[], total:number}}
 */
export function getPeriodLayout() {
  return periodLayout;
}

/**
 * Compute the effective px-per-period at the current zoom level:
 * BASE_PX_PER_PERIOD × the current zoom scale. cluster-density.js compares its
 * thresholds against this value.
 *
 * @returns {number}
 */
export function effectivePxPerPeriod() {
  return BASE_PX_PER_PERIOD * getScale();
}

/**
 * Whether the viewport is currently in mobile vertical-mode range.
 *
 * @returns {boolean}
 */
export function isVerticalMode() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia(MOBILE_QUERY).matches
  );
}

// ─── Cached references (SR-3) ─────────────────────────────────────────────────

/** @type {HTMLElement|null} */
let container = null;

/** @type {HTMLElement|null} */
let innerEl = null;

/** @type {HTMLElement|null} */
let loadingEl = null;

/** @type {HTMLElement|null} */
let emptyEl = null;

/** Last render inputs, kept so a breakpoint crossing can trigger a re-render. */
let lastGroupedEvents = null;
let lastActiveEra = "all";
let currentMode = null;

/**
 * Initialise cached references to key DOM nodes and wire the
 * debounced resize listener. The container is made focusable, so focus has a
 * place to go when a redraw removes the focused dot. Call it once, before `renderTimeline`.
 *
 * @returns {void}
 */
export function init() {
  container = document.getElementById("timeline-container");
  loadingEl = document.getElementById("loading-state");
  emptyEl = document.getElementById("empty-state");
  if (container) container.tabIndex = -1;

  // Only a crossing of the mobile breakpoint needs a new render: the two
  // layouts are built differently. A plain resize can bring more periods into
  // view.
  const handleResize = debounce(() => {
    const mode = isVerticalMode();
    if (mode !== currentMode && lastGroupedEvents) {
      renderTimeline(lastGroupedEvents, lastActiveEra);
    } else {
      refreshDrawnPeriods();
    }
  }, 150);

  window.addEventListener("resize", handleResize);
  window.addEventListener("orientationchange", handleResize);
}

/**
 * Show the loading spinner, hide the timeline and empty state.
 *
 * @returns {void}
 */
export function showLoading() {
  if (loadingEl) loadingEl.hidden = false;
  if (container) container.hidden = true;
  if (emptyEl) emptyEl.hidden = true;
}

/**
 * Show the empty state, hide the loading spinner and timeline.
 *
 * @returns {void}
 */
export function showEmpty() {
  if (emptyEl) emptyEl.hidden = false;
  if (loadingEl) loadingEl.hidden = true;
  if (container) container.hidden = true;
}

// ─── Vertical label helpers (positioning, side) ──────────────────────────────

/**
 * Determine label side for vertical mode based on X offset.
 *
 * @param {number} xOffset - cross-axis pixels of the dot (`offsetYToPixels` or a cluster offset)
 * @returns {string} "left" or "right"; timeline-labels.css styles both classes
 */
function labelSide(xOffset) {
  return xOffset <= 0 ? "left" : "right";
}

/**
 * Vertical-mode (mobile) distances, in pixels. The horizontal layout places
 * labels with `layoutLabelsBesideNodes` instead (cluster-logic/cluster-label-layout.js).
 */
const LABEL_CLEARANCE_PX = 48;
const TIER_STEP_PX = 40;

/**
 * Pixels right of the spine for the anchor of a vertical-mode label: the dot's
 * own position, from `crossAxisToVerticalLeftPx`, pushed out by the label
 * clearance on the label's side. It starts from the dot's drawn position, or a
 * node dragged far from the spine would leave its label far from the dot.
 *
 * @param {number} xOffset - cross-axis pixels of the dot
 * @returns {number} pixels, for `left: calc(50% + ${value}px)`
 */
function labelLeftVertical(xOffset) {
  const dotLeftPx = crossAxisToVerticalLeftPx(xOffset);
  return xOffset <= 0 ? dotLeftPx - LABEL_CLEARANCE_PX : dotLeftPx + LABEL_CLEARANCE_PX;
}

/**
 * Compute the inline style string for a vertical-mode label.
 *
 * @param {number} finalY - dot's pixel y position
 * @param {number} labelLeftPx - result of `labelLeftVertical`
 * @returns {string} inline style value
 */
function labelStyleVertical(finalY, labelLeftPx) {
  return `top:${finalY}px;left:calc(50% + ${labelLeftPx}px)`;
}

// ─── Element builders (both layouts) ─────────────────────────────────────────

/**
 * Build the dot element shared by both layout modes. timeline-interactions.js
 * reads its `data-*` attributes for the tooltip and the detail panel.
 *
 * @param {Object} event
 * @param {string} style - inline positioning style
 * @param {boolean} isFiltered
 * @returns {HTMLElement}
 */
function createDot(event, style, isFiltered) {
  const eraClass = eraKebab(event.timeline_era || "");

  const category = event.gospel_category || "";
  let catClass = "";
  if (category === "places") catClass = "dot-cat--place";
  else if (category === "people") catClass = "dot-cat--person";
  else if (category === "objects") catClass = "dot-cat--object";

  const className = [
    "timeline-dot",
    eraClass ? "era--" + eraClass : "",
    catClass,
    isFiltered ? "filtered-out" : "",
  ].filter(Boolean).join(" ");

  const dot = createElement("button", {
    className: className,
    style: style,
    tabIndex: isFiltered ? "-1" : "0",
    role: "button",
    "aria-label": event.title || "Timeline event",
  });

  dot.dataset.eventId = String(event.id);
  dot.dataset.period = event.timeline_period || "";
  dot.dataset.era = event.timeline_era || "";
  dot.dataset.title = event.title || "";
  dot.dataset.location = event.map_location || "";
  dot.dataset.verse = event.primary_verse || "";
  dot.dataset.slug = event.slug || "";
  dot.dataset.category = event.gospel_category || "";

  return dot;
}

/**
 * Build the label element shared by both layout modes.
 *
 * @param {Object} event
 * @param {string} posClass - "left" or "right" on the vertical layout (the side
 *   classes of timeline-labels.css); "" on the horizontal layout, where
 *   `layoutHorizontalLabels` sets `timeline-label--left` instead
 * @param {string} style - inline positioning style
 * @param {boolean} isFiltered
 * @param {boolean} titleOnly - leave out the meta line: a dense period has room
 *   for one line
 * @returns {HTMLElement}
 */
function createLabel(event, posClass, style, isFiltered, titleOnly) {
  const titleSpan = createElement("span", {
    className: "timeline-label-title",
    textContent: event.title || "",
  });

  const metaText = titleOnly
    ? ""
    : (event.map_location ? event.map_location + " " : "") +
      (event.primary_verse ? event.primary_verse : "");
  const metaSpan = createElement("span", {
    className: "timeline-label-meta",
    textContent: metaText.trim(),
  });

  const className = [
    "timeline-label",
    posClass,
    isFiltered ? "filtered-out" : "",
  ].filter(Boolean).join(" ");

  const label = createElement("span", {
    className: className,
    style: style,
  });
  label.dataset.eventId = String(event.id);
  label.dataset.era = event.timeline_era || "";

  label.appendChild(titleSpan);
  if (metaSpan.textContent) label.appendChild(metaSpan);
  return label;
}

/**
 * Layout era divider markers in horizontal mode. The era headings are drawn
 * separately by `renderEraBand`.
 *
 * @param {HTMLElement} inner - the .timeline-inner element
 */
function layoutEraMarkersHorizontal(inner) {
  for (const bounds of Object.values(ERA_BOUNDARIES)) {
    const divider = createElement("div", {
      className: "timeline-era-marker",
      style: `left:${periodLayout.starts[bounds.start]}px`,
    });
    inner.appendChild(divider);
  }
}

/**
 * Layout era divider markers in vertical mode. The era headings are drawn
 * separately by `renderEraHeadings`.
 *
 * @param {HTMLElement} inner - the .timeline-inner element
 */
function layoutEraMarkersVertical(inner) {
  for (const bounds of Object.values(ERA_BOUNDARIES)) {
    const divider = createElement("div", {
      className: "timeline-era-marker timeline-era-marker--vertical",
      style: `top:${periodLayout.starts[bounds.start]}px`,
    });
    inner.appendChild(divider);
  }
}

/**
 * Place the events of every period and lay the periods out to hold them.
 *
 * @param {Map<string, Array>} groupedEvents
 * @param {{rowsPerColumn:number, columnPitchPx:number}} options - columns of a dense period
 * @returns {Array<{index:number, positions:Array}>} the periods with events, in period order
 */
function layoutPeriods(groupedEvents, options) {
  const periods = [];
  for (const [period, positions] of computeDotPositions(groupedEvents, BASE_PX_PER_PERIOD, options)) {
    const index = getPeriodIndex(period);
    if (index < 0) {
      console.warn("timeline-render: skipping a period that is not in TIMELINE_PERIODS", { period });
      continue;
    }
    periods.push({ index, positions });
  }
  periods.sort((a, b) => a.index - b.index);

  const counts = TIMELINE_PERIODS.map(() => 0);
  for (const { index, positions } of periods) counts[index] = positions.length;
  periodLayout = computePeriodLayout(counts, options);
  return periods;
}

/**
 * The label mode of every event in `periods`, by event id.
 *
 * @param {Array<{index:number, positions:Array}>} periods
 * @param {string} densityTier
 * @param {number} scale
 * @returns {Map<number, string>}
 */
function labelModesById(periods, densityTier, scale) {
  // computeLabelModes takes one flat list, not a list per period.
  const flatDescs = [];
  for (const { index, positions } of periods) {
    for (const pos of positions) {
      flatDescs.push({ event: pos.event, timeline_period: TIMELINE_PERIODS[index] });
    }
  }
  return new Map(
    computeLabelModes(flatDescs, densityTier, scale).map((lm) => [lm.event.id, lm.mode]),
  );
}

/**
 * Whether the era filter fades an event.
 *
 * @param {Object} event
 * @param {string|null} activeEra
 * @returns {boolean}
 */
function isOutsideEra(event, activeEra) {
  return Boolean(activeEra && activeEra !== "all" && event.timeline_era !== activeEra);
}

/**
 * Build the horizontal desktop/tablet layout without its events:
 * `drawPeriods` adds those once the view is known.
 *
 * All positions are world pixels at scale 1. Zoom is applied by the
 * `.timeline-world` transform wrapper.
 *
 * @param {Map<string, Array>} groupedEvents
 * @returns {{innerEl: HTMLElement, hasEvents: boolean, periods: Array, vertical: boolean}}
 */
function buildHorizontalLayout(groupedEvents) {
  const periods = layoutPeriods(groupedEvents, DENSE_COLUMN_OPTIONS);
  const totalWidth = periodLayout.total;

  const inner = createElement("div", {
    className: "timeline-inner",
    style: `width:${totalWidth}px;position:relative;height:100%;min-height:${TIMELINE_CANVAS_HEIGHT_PX}px`,
  });

  inner.appendChild(
    createElement("div", {
      className: "timeline-spine",
      style: `width:${totalWidth}px`,
    }),
  );

  layoutEraMarkersHorizontal(inner);

  return { innerEl: inner, hasEvents: periods.length > 0, periods, vertical: false };
}

/**
 * Add the dot and label of each event in `periods` to the horizontal layout,
 * in period order, which is the Tab order.
 *
 * @param {HTMLElement} inner - the .timeline-inner element
 * @param {Array<{index:number, positions:Array}>} periods
 * @param {Map<number, string>} modes - label mode by event id
 * @param {string|null} activeEra
 * @returns {Array<Object>} one label descriptor per event
 */
function drawPeriods(inner, periods, modes, activeEra) {
  const descriptors = [];

  for (const { index, positions } of periods) {
    const centre = periodCentre(periodLayout, index);
    const width = periodLayout.widths[index];

    for (const pos of positions) {
      const event = pos.event;
      let yOffset = pos.yOffset;

      // A stored offset (set by dragging in the admin editor) replaces the
      // cluster position. The admin editor converts offsets with the same
      // functions (cluster-logic/timeline-offsets.js).
      let finalX = centre + (pos.xFan || 0);
      if (event.timeline_offset_x !== null && event.timeline_offset_x !== undefined) {
        finalX = centre + offsetXToPixels(clampToPeriod(event.timeline_offset_x, width));
      }
      if (event.timeline_offset_y !== null && event.timeline_offset_y !== undefined) {
        yOffset = offsetYToPixels(event.timeline_offset_y);
      }

      const isFiltered = isOutsideEra(event, activeEra);
      const topPercent = crossAxisToTopPercent(yOffset);
      const dotStyle = `left:${finalX}px;top:${topPercent}%`;

      const dotEl = createDot(event, dotStyle, isFiltered);
      inner.appendChild(dotEl);

      // The label starts at the dot; layoutHorizontalLabels moves it beside the
      // dot once the labels are attached and measured.
      const mode = modes.get(event.id) || LABEL_FULL;
      let label = null;
      if (mode !== LABEL_HIDDEN) {
        label = createLabel(event, "", dotStyle, isFiltered, isDensePeriod(positions.length));
        if (mode === LABEL_TRUNCATED) label.classList.add("label--truncated");
        inner.appendChild(label);
      }

      descriptors.push({
        el: label,
        dot: dotEl,
        x: finalX,
        y: (topPercent / 100) * TIMELINE_CANVAS_HEIGHT_PX,
        eventId: event.id,
        era: event.timeline_era || "",
      });
    }
  }

  return descriptors;
}

/**
 * Build the vertical (mobile, < 768px) layout: spine runs top-to-bottom,
 * events stagger left/right of it, era labels become section headings. It draws
 * every period, because the page scrolls natively. A dense period takes one
 * event per row, with a one-line label: there is no zoom to reveal one later.
 *
 * @param {Map<string, Array>} groupedEvents
 * @param {string|null} activeEra
 * @returns {{innerEl: HTMLElement, hasEvents: boolean, labelDescriptors: Array, dots: Array, vertical: boolean}}
 */
function buildVerticalLayout(groupedEvents, activeEra) {
  const periods = layoutPeriods(groupedEvents, DENSE_ROW_OPTIONS);
  const totalHeight = periodLayout.total;

  const inner = createElement("div", {
    className: "timeline-inner timeline-inner--vertical",
    style: `height:${totalHeight}px;position:relative;width:100%;min-height:${totalHeight}px`,
  });

  inner.appendChild(
    createElement("div", {
      className: "timeline-spine timeline-spine--vertical",
      style: `height:${totalHeight}px`,
    }),
  );

  layoutEraMarkersVertical(inner);

  const modes = labelModesById(
    periods,
    getClusterDensity(null, effectivePxPerPeriod()),
    DENSE_LABEL_SCALE,
  );
  const labelDescriptors = [];
  const dots = [];

  for (const { index, positions } of periods) {
    const centre = periodCentre(periodLayout, index);
    const length = periodLayout.widths[index];
    const dense = isDensePeriod(positions.length);

    positions.forEach((pos, clusterIndex) => {
      const event = pos.event;
      let xOffset = pos.yOffset; // In vertical mode, yOffset becomes xOffset

      // The time axis is vertical here. A stored x offset still means "along
      // the time axis" and a stored y offset still means "across it", as on
      // the horizontal layout.
      let finalY = centre + (pos.xFan || 0);
      if (event.timeline_offset_x !== null && event.timeline_offset_x !== undefined) {
        finalY = centre + offsetXToPixels(clampToPeriod(event.timeline_offset_x, length));
      }
      if (event.timeline_offset_y !== null && event.timeline_offset_y !== undefined) {
        xOffset = offsetYToPixels(event.timeline_offset_y);
      }

      const isFiltered = isOutsideEra(event, activeEra);
      const dotStyle = `top:${finalY}px;left:calc(50% + ${crossAxisToVerticalLeftPx(xOffset)}px)`;
      inner.appendChild(createDot(event, dotStyle, isFiltered));
      dots.push({ era: event.timeline_era || "", y: finalY });

      const mode = modes.get(event.id) || LABEL_FULL;
      if (mode === LABEL_HIDDEN) return;

      const labelLeftPx = labelLeftVertical(xOffset);
      const label = createLabel(
        event,
        labelSide(xOffset),
        labelStyleVertical(finalY, labelLeftPx),
        isFiltered,
        dense,
      );
      if (mode === LABEL_TRUNCATED) label.classList.add("label--truncated");
      inner.appendChild(label);
      labelDescriptors.push({
        el: label,
        // A dense period's rows do not share a spot, so no label fans out.
        tierIndex: dense ? 0 : clusterIndex,
        axis: "y",
        baseLeftPx: labelLeftPx,
        era: event.timeline_era || "",
      });
    });
  }

  return { innerEl: inner, hasEvents: periods.length > 0, labelDescriptors, dots, vertical: true };
}

/**
 * Adapter for the vertical (mobile) layout: measure the label elements, delegate
 * collision resolution to the shared cluster-label-collision.js module, and
 * apply the result. The horizontal layout does not use it
 * (`layoutHorizontalLabels`).
 *
 * @param {Array<{el: HTMLElement, tierIndex: number, baseLeftPx: number}>} descriptors
 *   `baseLeftPx` is the label's own offset from the spine. It is passed in
 *   because a negative `calc(50% - Npx)` read back from `style.left` does not
 *   parse as a plain sum.
 */
function resolveLabelCollisions(descriptors) {
  if (!descriptors || descriptors.length === 0) return;

  // The shared resolver fans vertical-layout labels out left and right along
  // `left`, which is `calc(50% + Npx)`, so only the px part changes. It compares
  // measured rects, which are in screen px, so the step is scaled to screen px
  // too.
  const parent = descriptors[0].el.offsetParent;
  const parentH = parent ? parent.offsetHeight : 0;
  const scale = parentH > 0 ? parent.getBoundingClientRect().height / parentH : 1;
  const primaryStep = TIER_STEP_PX * (scale || 1);

  const collisionDescs = descriptors.map((d) => {
    const rect = d.el.getBoundingClientRect();
    return {
      el: d.el,
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      width: rect.width,
      height: rect.height,
      tierIndex: d.tierIndex,
      axis: "y",
      primaryStep: primaryStep,
      baseLeftPx: d.baseLeftPx,
    };
  });

  // `baseLeftPx` reaches the resolved item only because `resolveLabelCollisions`
  // (cluster-logic/cluster-label-collision.js) copies every descriptor field; if
  // it stops copying unknown fields, tier-shifted labels lose their base offset.
  const resolved = resolveCollisionsShared(collisionDescs);

  for (const item of resolved) {
    if (item.tierIndex <= 0) continue;
    const shift = tierShift(item.tierIndex, TIER_STEP_PX);
    item.el.style.left = `calc(50% + ${item.baseLeftPx + shift}px)`;
  }
}

/** Radius at which a leader line starts on its dot: the dot's drawn radius,
 * which is the clearance less its ring and hover margin. The admin editor
 * (timeline-events.js) uses the same expression, so a leader starts at the same
 * point in both. */
const LEADER_START_RADIUS_PX = DOT_CLEARANCE_PX - 2;

/**
 * Place the labels of the horizontal layout beside their dots and draw a leader
 * line for each label that had to move. The placement comes from
 * `layoutLabelsBesideNodes`, the same function that the admin editor calls, so a
 * title sits where the editor showed it. The labels must be attached to the
 * document so they can be measured. A dot that sits in a stack at the current
 * zoom (`stacked`) gets no label; its dot still blocks the other labels. So does
 * the dot of a hidden label, which has no element (`el` is null).
 *
 * @param {HTMLElement} inner — the attached .timeline-inner element
 * @param {Array<{el: HTMLElement, dot: HTMLElement, cx: number, cy: number, stacked: boolean, eventId: number, era: string}>} descriptors
 *   `cx` and `cy` are the dot's current position, which is not its exact
 *   position while it is in a stack or moving towards one
 */
function layoutHorizontalLabels(inner, descriptors) {
  inner.querySelector(".timeline-leaders")?.remove();
  if (descriptors.length === 0) return;

  // Write every class before the first read: a size read between two writes
  // would force a layout for each label (SR-3).
  for (const d of descriptors) {
    d.el?.classList.toggle("label--stacked", Boolean(d.stacked));
  }
  const nodes = descriptors.map((d) => {
    const hidden = d.stacked || !d.el;
    return {
      x: d.cx,
      y: d.cy,
      width: hidden ? 0 : d.el.offsetWidth,
      height: hidden ? 0 : d.el.offsetHeight,
    };
  });
  const placed = layoutLabelsBesideNodes(nodes, {
    width: inner.offsetWidth,
    height: TIMELINE_CANVAS_HEIGHT_PX,
  });
  if (placed.length !== descriptors.length) {
    console.warn("timeline-render: layoutLabelsBesideNodes placed", placed.length, "of", descriptors.length, "labels");
    return;
  }

  const svgNs = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNs, "svg");
  svg.setAttribute("class", "timeline-leaders");
  svg.setAttribute("viewBox", `0 0 ${inner.offsetWidth} ${TIMELINE_CANVAS_HEIGHT_PX}`);
  svg.setAttribute("width", String(inner.offsetWidth));
  svg.setAttribute("height", String(TIMELINE_CANVAS_HEIGHT_PX));
  svg.setAttribute("aria-hidden", "true");

  descriptors.forEach((d, i) => {
    const spot = placed[i];
    if (!spot) return;
    // A hidden or stacked label was measured as zero high and stays put.
    if (spot.height === 0) return;

    d.el.style.left = `${spot.left}px`;
    d.el.style.top = `${spot.top}px`;
    d.el.classList.toggle("timeline-label--left", spot.side === "left");

    if (!spot.leader) return;
    const { x1, y1, x2, y2 } = computeLeaderLine({ x: d.cx, y: d.cy }, LEADER_START_RADIUS_PX, spot);
    const line = document.createElementNS(svgNs, "line");
    line.setAttribute("class", isDotFiltered(d) ? "timeline-leader filtered-out" : "timeline-leader");
    line.setAttribute("x1", String(x1));
    line.setAttribute("y1", String(y1));
    line.setAttribute("x2", String(x2));
    line.setAttribute("y2", String(y2));
    line.dataset.era = d.era;
    svg.appendChild(line);
  });

  inner.appendChild(svg);
}

// ─── Zoom stacks (horizontal layout) ────────────────────────────────────────

/**
 * What the horizontal layout has drawn; null in the vertical layout.
 *
 * @type {{inner: HTMLElement, periods: Array, densityTier: string, descriptors: Array,
 *   first: number, last: number, dense: boolean, scale: number}|null}
 */
let drawn = null;

/**
 * Whether the era filter fades this descriptor's dot. The `filtered-out` class
 * is the only record of it: `applyEraFilter` and `clearFilteredOut` change the
 * class, and a copy of the state on the descriptor would go stale after them.
 *
 * @param {{dot: HTMLElement}} d
 * @returns {boolean}
 */
function isDotFiltered(d) {
  return d.dot.classList.contains("filtered-out");
}

/**
 * Put every dot where it belongs at this zoom, show a stack button over each
 * stack, and place the labels again. Zoomed out, close nodes sit in a column at
 * their mean position; zoomed in, each sits at the exact spot the admin gave it
 * (cluster-logic/timeline-zoom-stacks.js has the rules).
 *
 * @param {HTMLElement} inner — the attached .timeline-inner element
 * @param {Array<Object>} descriptors — the label descriptors of the layout
 * @param {number} scale — current zoom scale
 */
function applyZoomStacks(inner, descriptors, scale) {
  const result = computeZoomStacks(
    descriptors.map((d) => ({ x: d.x, y: d.y })),
    scale,
    TIMELINE_CANVAS_HEIGHT_PX / 2,
  );
  if (result.positions.length !== descriptors.length) {
    console.warn("timeline-render: computeZoomStacks returned a different number of positions", {
      positions: result.positions.length,
      descriptors: descriptors.length,
    });
    return;
  }

  descriptors.forEach((d, i) => {
    const p = result.positions[i];
    d.cx = p.x;
    d.cy = p.y;
    d.stacked = result.collapsed && p.stackIndex >= 0;
    d.dot.style.left = `${p.x}px`;
    d.dot.style.top = `${(p.y / TIMELINE_CANVAS_HEIGHT_PX) * 100}%`;
    d.dot.classList.toggle("timeline-dot--stacked", d.stacked);
    d.dot.classList.toggle("timeline-dot--overflow", d.stacked && p.overflow);
    d.dot.tabIndex = d.stacked || isDotFiltered(d) ? -1 : 0;
  });

  inner.querySelectorAll(".timeline-stack").forEach((el) => el.remove());
  if (result.collapsed) {
    for (const stack of result.stacks) {
      inner.appendChild(createStackButton(stack, descriptors));
    }
  }

  layoutHorizontalLabels(inner, descriptors);
}

/**
 * Build the button that stands for a stack. It is a real button, so Enter and
 * Space work; timeline-interactions.js zooms to the stack when it is activated.
 *
 * @param {{members:number[], x:number, y:number, count:number, minX:number, maxX:number}} stack
 * @param {Array<{era:string, dot:HTMLElement}>} descriptors
 * @returns {HTMLElement}
 */
function createStackButton(stack, descriptors) {
  const members = stack.members.map((i) => descriptors[i]);
  const button = createElement("button", {
    className: "timeline-stack",
    style: `left:${stack.x}px;top:${(stack.y / TIMELINE_CANVAS_HEIGHT_PX) * 100}%;--stack-count:${Math.min(stack.count, STACK_MAX_DOTS)}`,
    type: "button",
    "aria-label": `${stack.count} events. Zoom in to see them.`,
  });
  button.appendChild(
    createElement("span", {
      className: "timeline-stack__count",
      textContent: String(stack.count),
    }),
  );
  button.dataset.minX = String(stack.minX);
  button.dataset.maxX = String(stack.maxX);
  button.dataset.eras = [...new Set(members.map((m) => m.era))].join(",");
  const allFiltered = members.every(isDotFiltered);
  button.classList.toggle("filtered-out", allFiltered);
  button.tabIndex = allFiltered ? -1 : 0;
  return button;
}

/**
 * The focused dot of the drawn layout, or null.
 *
 * @returns {HTMLElement|null}
 */
function focusedDot() {
  const active = document.activeElement;
  return active?.classList.contains("timeline-dot") && drawn.inner.contains(active)
    ? active
    : null;
}

/**
 * The first and last period to draw: those near the view. While a keyboard user
 * is on a dot, the nearest period with a reachable dot on each side of it is
 * drawn too, so Tab always has a next dot, however far away it is.
 *
 * @param {number} panX
 * @param {number} scale
 * @returns {{first:number, last:number}}
 */
function rangeToDraw(panX, scale) {
  let { first, last } = visiblePeriodRange(periodLayout, panX, scale, container.clientWidth);

  const dot = focusedDot();
  if (dot?.matches(":focus-visible")) {
    const own = getPeriodIndex(dot.dataset.period);
    const reachable = drawn.periods
      .filter((p) => p.positions.some((pos) => !isOutsideEra(pos.event, lastActiveEra)))
      .map((p) => p.index);
    const before = reachable.findLast((index) => index < own) ?? own;
    const after = reachable.find((index) => index > own) ?? own;
    first = Math.min(first, before);
    last = Math.max(last, after);
  }
  return { first, last };
}

/**
 * Replace the drawn events with those of a range of periods, then stack and
 * label them for the zoom. Focus stays on the same event, or moves to the
 * container when its dot is no longer drawn.
 *
 * @param {{first:number, last:number}} range
 * @param {number} scale
 */
function drawRange({ first, last }, scale) {
  const { inner } = drawn;
  const focusedId = focusedDot()?.dataset.eventId;
  inner.querySelectorAll(".timeline-dot, .timeline-label").forEach((el) => el.remove());

  const periods = drawn.periods.filter((p) => p.index >= first && p.index <= last);
  const modes = labelModesById(periods, drawn.densityTier, scale);
  drawn.descriptors = drawPeriods(inner, periods, modes, lastActiveEra);
  drawn.first = first;
  drawn.last = last;
  drawn.dense = scale >= DENSE_LABEL_SCALE;
  drawn.scale = scale;
  applyZoomStacks(inner, drawn.descriptors, scale);

  if (focusedId === undefined) return;
  const dot = [...inner.querySelectorAll(".timeline-dot")].find(
    (el) => el.dataset.eventId === focusedId,
  );
  (dot ?? container).focus({ preventScroll: true });
}

/**
 * Keep the horizontal layout in step with the transform. Runs after every
 * transform (timeline-zoom.js `onTransformChange`). A new range of periods, or a
 * zoom across `DENSE_LABEL_SCALE`, draws the events again; any other zoom change
 * only restacks them.
 *
 * @param {{panX: number, scale: number}} state
 */
function syncDrawnTimeline({ panX, scale }) {
  if (!drawn || !drawn.inner.isConnected) return;

  const range = rangeToDraw(panX, scale);
  const dense = scale >= DENSE_LABEL_SCALE;
  if (range.first !== drawn.first || range.last !== drawn.last || dense !== drawn.dense) {
    drawRange(range, scale);
    return;
  }
  if (scale !== drawn.scale) {
    drawn.scale = scale;
    applyZoomStacks(drawn.inner, drawn.descriptors, scale);
  }
}

onTransformChange(syncDrawnTimeline);

/**
 * Draw the periods that the view and the focus need now. For a change that moves
 * no transform: a focused dot (timeline-interactions.js) or a resize.
 *
 * @returns {void}
 */
export function refreshDrawnPeriods() {
  syncDrawnTimeline({ panX: getPan().x, scale: getScale() });
}

/**
 * Measure each visible label in world coordinates (the space of the
 * `.timeline-inner` element), so era headings can avoid label text.
 * Labels must already be attached to the document, and their collision
 * shifts must already be applied, or the boxes are wrong or empty.
 *
 * @param {HTMLElement} inner — the attached .timeline-inner element
 * @param {Array<{el: HTMLElement, era?: string}>} descriptors
 * @returns {Array<{era:string,kind:string,x:number,y:number,width:number,height:number}>}
 */
function measureLabelBounds(inner, descriptors) {
  const innerRect = inner.getBoundingClientRect();
  // Screen size divided by layout size gives the current zoom scale.
  const scale = inner.offsetWidth > 0 ? innerRect.width / inner.offsetWidth : 0;
  if (!Number.isFinite(scale) || scale <= 0) return [];

  const bounds = [];
  for (const d of descriptors) {
    const rect = d.el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    bounds.push({
      era: d.era || "",
      kind: "label",
      x: (rect.left - innerRect.left) / scale,
      y: (rect.top - innerRect.top) / scale,
      width: rect.width / scale,
      height: rect.height / scale,
    });
  }
  return bounds;
}

/** Label sizes at the last render, used to detect a late layout change. */
let renderedLabelSignature = "";

/** True once the one-time re-check after the page settles is scheduled. */
let settleArmed = false;

/**
 * Sizes of all labels and era headings as text, for a cheap "did the layout
 * change" test.
 * @returns {string}
 */
function labelSignature() {
  if (!container) return "";
  return Array.from(
    container.querySelectorAll(".timeline-label, .timeline-era-heading"),
  )
    .map((el) => el.offsetWidth + "x" + el.offsetHeight)
    .join(",");
}

/**
 * Labels and headings are measured at the first render. If the stylesheet or
 * web fonts are not ready then, the boxes are wrong and headings can land on
 * labels. Once the page and fonts have loaded, render again if any label
 * changed size. This runs at most once per page load.
 */
function armSettleRerender() {
  if (settleArmed || typeof document === "undefined") return;
  settleArmed = true;

  const recheck = () => {
    if (!container || !lastGroupedEvents) return;
    if (labelSignature() === renderedLabelSignature) return;
    renderTimeline(lastGroupedEvents, lastActiveEra);
  };
  const afterFonts = () => {
    const ready = document.fonts && document.fonts.ready;
    (ready || Promise.resolve()).then(recheck);
  };

  if (document.readyState === "complete") {
    afterFonts();
  } else {
    window.addEventListener("load", afterFonts, { once: true });
  }
}

/**
 * Build the complete timeline DOM and inject it into the container.
 * Chooses horizontal or vertical layout based on the current viewport.
 *
 * Wraps output in a `.timeline-world` element for CSS transform zoom/pan.
 * Uses batchWrite to avoid layout thrash (SR-3).
 *
 * @param {Map<string, Array>} groupedEvents - Map from period → events array.
 * @param {string|null} activeEra - Currently active era filter, or 'all'.
 * @returns {void}
 */
export function renderTimeline(groupedEvents, activeEra) {
  if (!container) {
    console.warn("timeline-render: renderTimeline was called before init() found #timeline-container");
    return;
  }

  lastGroupedEvents = groupedEvents;
  lastActiveEra = activeEra;

  const vertical = isVerticalMode();
  currentMode = vertical ? "vertical" : "horizontal";

  batchWrite(() => {
    drawn = null;
    const built = vertical
      ? buildVerticalLayout(groupedEvents, activeEra)
      : buildHorizontalLayout(groupedEvents);

    innerEl = built.innerEl;

    // ── Clear and inject ──────────────────────────────────────────────────
    container.innerHTML = "";

    const world = createElement("div", {
      className: "timeline-world",
    });
    world.appendChild(innerEl);
    container.appendChild(world);

    container.classList.toggle("timeline-container--vertical", vertical);
    container.hidden = !built.hasEvents;

    // ── Draw and place the events once the container is shown ──────────────
    if (built.vertical) {
      resolveLabelCollisions(built.labelDescriptors);
    } else {
      setWorldWidth(periodLayout.total);
      drawn = {
        inner: innerEl,
        periods: built.periods,
        densityTier: getClusterDensity(null, effectivePxPerPeriod()),
      };
      drawRange(rangeToDraw(getPan().x, getScale()), getScale());
    }

    // ── Era headings last. Mobile headings avoid the final label positions;
    //    the desktop band has its own reserved space above the dots. ────────
    if (built.vertical) {
      renderEraHeadings(
        innerEl,
        built.dots,
        measureLabelBounds(innerEl, built.labelDescriptors),
      );
    } else if (built.hasEvents) {
      renderEraBand(container);
    }

    renderedLabelSignature = labelSignature();
    armSettleRerender();

    // ── State visibility ──────────────────────────────────────────────────
    if (loadingEl) loadingEl.hidden = true;
    if (emptyEl) emptyEl.hidden = built.hasEvents;

    if (!vertical && !container.querySelector(".timeline-controls")) {
      mountZoomControls(container);
    }
  });

  // Runs after the batchWrite callback has flushed, so the height read sees the final layout.
  requestAnimationFrame(() => {
    if (vertical) return;
    const world = container && container.querySelector(".timeline-world");
    if (!world || container.hidden) return;
    const contentHeight = world.getBoundingClientRect().height;
    if (contentHeight > CONTAINER_MIN_HEIGHT) {
      console.warn(
        `Timeline content height (${Math.round(contentHeight)}px) exceeds container min-height (${CONTAINER_MIN_HEIGHT}px); content may clip. Consider increasing .timeline-container min-height in timeline.css.`,
      );
    }
  });
}

/**
 * Remove `.filtered-out` from all dots, labels, leaders and stack buttons
 * (reset filters), and make the dots and stack buttons reachable by keyboard
 * again. A dot that is inside a stack stays out of the tab order. Later redraws
 * of the horizontal layout fade nothing.
 *
 * @returns {void}
 */
export function clearFilteredOut() {
  lastActiveEra = "all";
  if (!container) return;
  batchWrite(() => {
    const allFiltered = container.querySelectorAll(".filtered-out");
    for (const el of allFiltered) {
      el.classList.remove("filtered-out");
      if (el.classList.contains("timeline-stack")) {
        el.tabIndex = 0;
      } else if (el.classList.contains("timeline-dot")) {
        el.tabIndex = el.classList.contains("timeline-dot--stacked") ? -1 : 0;
      }
    }
  });
}

/**
 * Apply era filter to the current timeline DOM: fade out dots, labels and
 * leaders whose data-era does not match. Later redraws of the horizontal layout
 * keep the filter. `clearFilteredOut` undoes it.
 *
 * @param {string} activeEra
 * @returns {void}
 */
export function applyEraFilter(activeEra) {
  lastActiveEra = activeEra;
  if (!container) return;

  batchWrite(() => {
    for (const dot of container.querySelectorAll(".timeline-dot")) {
      const faded = dot.dataset.era !== activeEra;
      dot.classList.toggle("filtered-out", faded);
      dot.tabIndex = faded || dot.classList.contains("timeline-dot--stacked") ? -1 : 0;
    }
    for (const el of container.querySelectorAll(".timeline-label, .timeline-leader")) {
      el.classList.toggle("filtered-out", el.dataset.era !== activeEra);
    }
    for (const stack of container.querySelectorAll(".timeline-stack")) {
      const inEra = stack.dataset.eras.split(",").includes(activeEra);
      stack.classList.toggle("filtered-out", !inEra);
      stack.tabIndex = inEra ? 0 : -1;
    }
  });
}
