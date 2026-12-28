/**
 * Timeline render module.
 *
 * Builds the DOM timeline inside `.timeline-container` at every width: one
 * layout, dragged and pinched on a phone as on a desktop. It computes
 * positions from the period layout (cluster-logic/period-layout.js), puts
 * each event dot where the admin placed it, draws era markers, and handles
 * loading / empty states. A dot has no label: hovering it shows a tooltip
 * (timeline-interactions.js). An `events` record is drawn as a square sized by
 * cluster-logic/event-squares.js. The period captions drive
 * timeline-period-highlight.js.
 *
 * The layout holds dots only for the periods in or near the view, so
 * thousands of events stay usable. It draws again when a pan or zoom changes
 * those periods.
 *
 * Zoom and pan are a CSS transform on a `.timeline-world` wrapper, written
 * by diagram-gestures/pan-zoom.js through timeline-zoom.js, so all
 * positions are world pixels at scale 1.
 *
 * The admin editor (admin/assets/js/admin-timeline/timeline-events.js) draws
 * the same layout. Both place nodes with cluster-logic/manual-placement.js.
 * setup/ARCHITECTURE/timeline.md lists the invariants and
 * api/tests/guide-timeline.test.js checks them.
 *
 * Called by timeline-interactions.js, which fetches the events, calls
 * `applyEraFilter` / `clearFilteredOut`, and wires the tooltip and detail
 * panel to the dots built here (via their `data-*` attributes). It calls
 * `refreshDrawnPeriods` when a keyboard user focuses a dot. timeline-nav.js
 * reads `getPeriodLayout`.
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
import {
  computePeriodLayout,
  periodCentre,
  visiblePeriodRange,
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
} from "./timeline-zoom.js";
import { placeNode } from "../cluster-logic/manual-placement.js";
import { computeEraBandLayout } from "./timeline-era-heading-placement.js";
import { computePeriodCaptionLayout, PERIOD_LABELS } from "./timeline-period-captions.js";
import { ERA_DATES, PERIOD_DATES } from "./timeline-dates.js";
import { dotCategoryClass } from "./timeline-dot-category.js";
import { sizeEventSquares } from "../cluster-logic/event-squares.js";
import { mountPeriodHighlight, syncPeriodHighlight } from "./timeline-period-highlight.js";

// ─── Era Headings ───────────────────────────────────────────────────────────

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

// ─── Era heading band ──────────────────────────────────────────────────────

/** The band element and the pieces of each era in it. */
let bandEl = null;
let bandTrackEl = null;
/** @type {Array<{era:string, heading:HTMLElement, date:HTMLElement, bar:HTMLElement, leader:HTMLElement}>} */
let bandItems = [];
/** Heading name and date widths in px by era key. They do not change with zoom. */
let bandTextWidths = {};
let bandDateWidths = {};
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
    const date = createElement("span", {
      className: "timeline-era-heading__date",
      textContent: ERA_DATES[era] || "",
    });
    heading.appendChild(date);
    const bar = createElement("span", { className: `timeline-era-bar era--${kebab}` });
    const leader = createElement("span", { className: `timeline-era-leader era--${kebab}` });
    bandTrackEl.append(bar, leader, heading);
    bandItems.push({ era, heading, date, bar, leader });
  }

  bandEl.appendChild(bandTrackEl);
  containerEl.appendChild(bandEl);

  // Measure once the headings are in the document; the size is fixed, so the
  // widths stay valid across zoom changes.
  bandTextWidths = {};
  bandDateWidths = {};
  for (const { era, heading, date } of bandItems) {
    date.hidden = true;
    bandTextWidths[era] = heading.offsetWidth;
    date.hidden = false;
    bandDateWidths[era] = heading.offsetWidth - bandTextWidths[era];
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
      bandDateWidths,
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
      item.date.hidden = !entry.showDate;
    }
  }

  bandTrackEl.style.transform = `translateX(${panX}px)`;
}

onTransformChange(syncEraBand);

// ─── Period caption strip ───────────────────────────────────────────────────

/** The strip element, its track and the caption of each named period. */
let periodBandEl = null;
let periodTrackEl = null;
/** @type {Map<string, {caption:HTMLElement, date:HTMLElement}>} */
let periodCaptions = new Map();
/** Caption name and date widths in px by period key. They do not change with zoom. */
let periodCaptionWidths = {};
let periodDateWidths = {};
/** Zoom scale that the strip was last laid out for. */
let periodBandScale = null;

/**
 * Build the strip of period names just under the era band, measure them and
 * lay them out. Like the era band it sits in the container, outside
 * `.timeline-world`, so the names keep a fixed size while the world zooms;
 * `syncPeriodBand` keeps it in step. The names and the layout come from
 * timeline-period-captions.js, which the admin editor shares (timeline.md row 22).
 *
 * @param {HTMLElement} containerEl — the .timeline-container element
 */
function renderPeriodBand(containerEl) {
  containerEl.querySelector(".timeline-period-band")?.remove();

  periodBandEl = createElement("div", { className: "timeline-period-band" });
  periodTrackEl = createElement("div", { className: "timeline-period-band__track" });
  periodCaptions = new Map();

  for (const [period, label] of Object.entries(PERIOD_LABELS)) {
    const caption = createElement("button", {
      type: "button",
      className: "timeline-period-caption",
      textContent: label,
    });
    caption.dataset.period = period;
    const date = createElement("span", {
      className: "timeline-period-caption__date",
      textContent: PERIOD_DATES[period] || "",
    });
    caption.appendChild(date);
    periodTrackEl.appendChild(caption);
    periodCaptions.set(period, { caption, date });
  }

  periodBandEl.appendChild(periodTrackEl);
  containerEl.appendChild(periodBandEl);

  periodCaptionWidths = {};
  periodDateWidths = {};
  for (const [period, { caption, date }] of periodCaptions) {
    periodCaptionWidths[period] = caption.offsetWidth;
    periodDateWidths[period] = date.offsetWidth;
  }

  mountPeriodHighlight(containerEl, periodBandEl, periodLayout);
  periodBandScale = null;
  syncPeriodBand({ panX: getPan().x, scale: getScale() });
}

/**
 * Bring the caption strip in step with the world transform: a zoom change
 * places the captions again, a pan only shifts the track. Runs after every
 * transform (timeline-zoom.js `onTransformChange`).
 *
 * @param {{panX: number, scale: number}} state
 */
function syncPeriodBand({ panX, scale }) {
  if (!periodBandEl || !periodBandEl.isConnected) return;

  if (scale !== periodBandScale) {
    periodBandScale = scale;
    const layout = computePeriodCaptionLayout(
      TIMELINE_PERIODS,
      periodLayout,
      scale,
      periodCaptionWidths,
      periodDateWidths,
    );
    for (const { period, left, visible, dateVisible } of layout) {
      const item = periodCaptions.get(period);
      if (!item) continue;
      item.caption.style.left = `${left}px`;
      item.caption.hidden = !visible;
      item.date.hidden = !dateVisible;
    }
  }

  periodTrackEl.style.transform = `translateX(${panX}px)`;
  syncPeriodHighlight({ panX, scale });
}

onTransformChange(syncPeriodBand);

// ─── Layout Functions ───────────────────────────────────────────────────────

/**
 * Read the initial era from body dataset attributes.
 * These are set by era-specific HTML pages and read at module evaluation time
 * (scripts are deferred, so DOM is parsed).
 */
export const initialEra =
  (typeof document !== "undefined" && document.body?.dataset?.initialEra) ||
  null;

/** Equals .timeline-container min-height in pages/timeline.css; the check at
 * the end of renderTimeline warns when the layout grows taller than this. */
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
  // Focusable: the gesture keys work with the box itself focused, and the
  // detail panel returns focus here when its dot is no longer drawn.
  if (container) container.tabIndex = 0;

  // A resize can bring more periods into view; the layout itself is the
  // same at every width, and the gesture controller keeps the centre of
  // the view where it was.
  const handleResize = debounce(() => {
    refreshDrawnPeriods();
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

// ─── Element builders ───────────────────────────────────────────────────────

/**
 * Build a dot element. timeline-interactions.js
 * reads its `data-*` attributes for the tooltip and the detail panel.
 *
 * @param {Object} event
 * @param {string} style - inline positioning style
 * @param {boolean} isFiltered
 * @returns {HTMLElement}
 */
function createDot(event, style, isFiltered) {
  const eraClass = eraKebab(event.timeline_era || "");


  const className = [
    "timeline-dot",
    eraClass ? "era--" + eraClass : "",
    dotCategoryClass(event.gospel_category),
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
 * Layout era divider markers. The era headings are drawn separately by
 * `renderEraBand`.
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
 * List the events of every period and lay the periods out to hold them.
 *
 * @param {Map<string, Array>} groupedEvents
 * @returns {Array<{index:number, events:Array}>} the periods with events, in period order
 */
function layoutPeriods(groupedEvents) {
  const periods = [];
  for (const [period, events] of groupedEvents) {
    const index = getPeriodIndex(period);
    if (index < 0) {
      console.warn("timeline-render: skipping a period that is not in TIMELINE_PERIODS", { period });
      continue;
    }
    periods.push({ index, events });
  }
  periods.sort((a, b) => a.index - b.index);

  const counts = TIMELINE_PERIODS.map(() => 0);
  for (const { index, events } of periods) counts[index] = events.length;
  periodLayout = computePeriodLayout(counts);
  return periods;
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
 * Build the layout without its events: `drawPeriods` adds those once the
 * view is known.
 *
 * All positions are world pixels at scale 1. Zoom is applied by the
 * `.timeline-world` transform wrapper.
 *
 * @param {Map<string, Array>} groupedEvents
 * @returns {{innerEl: HTMLElement, hasEvents: boolean, periods: Array}}
 */
function buildHorizontalLayout(groupedEvents) {
  const periods = layoutPeriods(groupedEvents);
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

  return { innerEl: inner, hasEvents: periods.length > 0, periods };
}

/**
 * Add the dot of each event in `periods` to the layout, in period order,
 * which is the Tab order.
 *
 * @param {HTMLElement} inner - the .timeline-inner element
 * @param {Array<{index:number, events:Array}>} periods
 * @param {string|null} activeEra
 */
function drawPeriods(inner, periods, activeEra) {
  for (const { index, events } of periods) {
    const centre = periodCentre(periodLayout, index);
    const width = periodLayout.widths[index];

    const spots = events.map((event, i) =>
      placeNode({
        index: i,
        count: events.length,
        offsetX: event.timeline_offset_x,
        offsetY: event.timeline_offset_y,
        centre,
        width,
      }),
    );
    const squares = sizeEventSquares(
      spots.map((spot, i) => ({
        ...spot,
        category: events[i].gospel_category,
        verses: [events[i].primary_verse, events[i].secondary_verse],
      })),
    );

    events.forEach((event, i) => {
      const { x, topPercent } = spots[i];
      const square = squares[i];
      // timeline-dots.css puts a square that holds sub-events under them.
      const size = square
        ? `;width:${square.side}px;height:${square.side}px;--event-height:${square.height}`
        : "";
      const style = `left:${x}px;top:${topPercent}%${size}`;
      inner.appendChild(createDot(event, style, isOutsideEra(event, activeEra)));
    });
  }
}

/**
 * What the layout has drawn; null before the first render.
 *
 * @type {{inner: HTMLElement, periods: Array, first: number, last: number}|null}
 */
let drawn = null;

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
      .filter((p) => p.events.some((event) => !isOutsideEra(event, lastActiveEra)))
      .map((p) => p.index);
    const before = reachable.findLast((index) => index < own) ?? own;
    const after = reachable.find((index) => index > own) ?? own;
    first = Math.min(first, before);
    last = Math.max(last, after);
  }
  return { first, last };
}

/**
 * Replace the drawn dots with those of a range of periods. Focus stays on the
 * same event, or moves to the container when its dot is no longer drawn.
 *
 * @param {{first:number, last:number}} range
 */
function drawRange({ first, last }) {
  const { inner } = drawn;
  const focusedId = focusedDot()?.dataset.eventId;
  inner.querySelectorAll(".timeline-dot").forEach((el) => el.remove());

  const periods = drawn.periods.filter((p) => p.index >= first && p.index <= last);
  drawPeriods(inner, periods, lastActiveEra);
  drawn.first = first;
  drawn.last = last;

  if (focusedId === undefined) return;
  const dot = [...inner.querySelectorAll(".timeline-dot")].find(
    (el) => el.dataset.eventId === focusedId,
  );
  (dot ?? container).focus({ preventScroll: true });
}

/**
 * Keep the drawn periods in step with the transform. Runs after every
 * transform (timeline-zoom.js `onTransformChange`); only a new range of
 * periods draws again.
 *
 * @param {{panX: number, scale: number}} state
 */
function syncDrawnTimeline({ panX, scale }) {
  if (!drawn || !drawn.inner.isConnected) return;

  const range = rangeToDraw(panX, scale);
  if (range.first !== drawn.first || range.last !== drawn.last) drawRange(range);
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

/** Heading sizes at the last render, used to detect a late layout change. */
let renderedHeadingSignature = "";

/** True once the one-time re-check after the page settles is scheduled. */
let settleArmed = false;

/**
 * Sizes of the era headings as text, for a cheap "did the layout change" test.
 * @returns {string}
 */
function headingSignature() {
  if (!container) return "";
  return Array.from(container.querySelectorAll(".timeline-era-heading"))
    .map((el) => el.offsetWidth + "x" + el.offsetHeight)
    .join(",");
}

/**
 * Headings are measured at the first render. If the stylesheet or web fonts
 * are not ready then, the widths are wrong and headings can land on each
 * other. Once the page and fonts have loaded, render again if any heading
 * changed size. This runs at most once per page load.
 */
function armSettleRerender() {
  if (settleArmed || typeof document === "undefined") return;
  settleArmed = true;

  const recheck = () => {
    if (!container || !lastGroupedEvents) return;
    if (headingSignature() === renderedHeadingSignature) return;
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
 * Build the complete timeline DOM and inject it into the container. The
 * same layout serves every width; a re-render keeps the current view,
 * because timeline-zoom.js reapplies it to the new world element.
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

  batchWrite(() => {
    drawn = null;
    const built = buildHorizontalLayout(groupedEvents);

    innerEl = built.innerEl;

    // ── Clear and inject ──────────────────────────────────────────────────
    container.innerHTML = "";

    const world = createElement("div", {
      className: "timeline-world diagram-world",
    });
    world.appendChild(innerEl);
    container.appendChild(world);

    container.hidden = !built.hasEvents;

    // ── Draw and place the events once the container is shown ──────────────
    drawn = { inner: innerEl, periods: built.periods };
    drawRange(rangeToDraw(getPan().x, getScale()));

    // ── Era heading band last: it has its own reserved space above the
    //    dots, outside the world element. ──────────────────────────────────
    if (built.hasEvents) {
      renderEraBand(container);
      renderPeriodBand(container);
    }

    renderedHeadingSignature = headingSignature();
    armSettleRerender();

    // ── State visibility ──────────────────────────────────────────────────
    if (loadingEl) loadingEl.hidden = true;
    if (emptyEl) emptyEl.hidden = built.hasEvents;

    // Unguarded: the clear above discards the world the controller was on.
    mountZoomControls(container);
  });

  // Runs after the batchWrite callback has flushed, so the height read sees the final layout.
  requestAnimationFrame(() => {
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
 * Remove `.filtered-out` from all dots (reset filters), and make them
 * reachable by keyboard again. Later redraws fade nothing.
 *
 * @returns {void}
 */
export function clearFilteredOut() {
  lastActiveEra = "all";
  if (!container) return;
  batchWrite(() => {
    for (const dot of container.querySelectorAll(".timeline-dot.filtered-out")) {
      dot.classList.remove("filtered-out");
      dot.tabIndex = 0;
    }
  });
}

/**
 * Apply era filter to the current timeline DOM: fade out the dots whose
 * data-era does not match. Later redraws keep the filter. `clearFilteredOut`
 * undoes it.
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
      dot.tabIndex = faded ? -1 : 0;
    }
  });
}
