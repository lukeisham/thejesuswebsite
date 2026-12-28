/**
 * Admin timeline events module.
 *
 * Loads timeline events from the API (GET /timeline/admin), renders them as
 * markers along the axis, and runs an edit panel for title, era and period. Positions
 * come from each event's timeline_period (AdminTimelineAxis) in world
 * coordinates. Each render lays the periods out from the published records, as
 * the public page does; drafts are drawn faded and add no width. It redraws the axis when a period changes width. Zoom is a CSS
 * transform on the wrapper, so every dot shares one coordinate system. The era
 * heading band sits in the canvas, outside that wrapper.
 *
 * Each dot sits at its stored or staged offset. Both pages place dots with
 * cluster-logic/manual-placement.js (setup/ARCHITECTURE/timeline.md), so a
 * node lands on the same spot in both places. A dot has no label: hovering it
 * shows a tooltip (timeline-tooltip.js). An `events` record is a square that
 * `Events.sizeSquares` sizes with cluster-logic/event-squares.js, as the public
 * page does; timeline-node-drag.js calls it while a dot moves.
 *
 * Dragging is in timeline-node-drag.js (left drag past 4px, or right drag in
 * SPREAD density) and stages offsets in timeline-staged-changes.js. A click
 * below the drag threshold opens the edit panel. timeline-node-drag.js sets
 * `_timelineDragActive` on a dot at the end of a drag; the dot's click handler
 * here reads it, so the click that ends a drag does not select the event.
 *
 * Every render makes new dots, so the era fade that timeline-era-filter.js
 * applies is lost unless it is applied again: `renderEvents` calls
 * `AdminTimelineEraFilter.reapplyFilter`. The filter finds dots by the
 * `era--<kebab>` class that `createEventElement` sets. Change it here and the
 * fade stops matching.
 *
 * Reads the globals published by the timeline bridge
 * (cluster-logic-bridge/timeline-bridge.js: density, placement, event squares, period
 * layout, offsets, era heading placement, period captions, dates, dot
 * category) and
 * AdminTimelineGeometry. All of
 * them load before this file (admin/diagrams/timeline.html).
 * A record with no period is not drawn. timeline-unplaced.js lists those and
 * hands this module the one to edit; a save moves it onto the timeline.
 * `UpdateRecord.saveEvent` (update-record.js) saves edits. The `era--<kebab>`
 * suffix comes from `AdminEraUtils.eraToKebab` (admin-era-utils.js), loaded
 * before this file; the era stylesheets name the same class.
 *
 * @module admin-timeline/timeline-events
 */

window.AdminTimelineEvents = {};
const Events = window.AdminTimelineEvents;

/* ── State ─────────────────────────────────────────────────────────────────── */

/** @type {Array<Object>} */
let events = [];

/** @type {number|null} */
let selectedEventId = null;

/* ── Initialisation ────────────────────────────────────────────────────────── */

/**
 * Wire the edit panel buttons and keep the era heading band and the period
 * caption strip in step with zoom.
 * Needs `AdminTimelineZoom.init` to have run first (timeline.html bootstrap).
 *
 * @returns {void}
 */
Events.init = function () {
  window.AdminTimelineZoom.onTransformChange(Events.syncEraBand);
  window.AdminTimelineZoom.onTransformChange(Events.syncPeriodBand);

  const saveBtn = document.getElementById("timeline-event-save-btn");
  if (saveBtn) saveBtn.addEventListener("click", Events.onSaveEvent);

  const cancelBtn = document.getElementById("timeline-event-cancel-btn");
  if (cancelBtn) cancelBtn.addEventListener("click", Events.closeEditPanel);

  const closeBtn = document.getElementById("timeline-event-panel-close");
  if (closeBtn) closeBtn.addEventListener("click", Events.closeEditPanel);

  // A period belongs to one era, so a new era needs a new period.
  const eraSelect = document.getElementById("timeline-event-era-select");
  if (eraSelect) {
    eraSelect.addEventListener("change", function () {
      fillPeriodSelect(eraSelect.value);
    });
  }
};

/* ── Event loading ─────────────────────────────────────────────────────────── */

/** The "Loading" or load-error line in the canvas. */
let loadStatusEl = null;

/**
 * Show a line of status text in the canvas, outside the zoomed world so that
 * `renderEvents` never removes it.
 *
 * @param {string} text
 * @param {boolean} isError - an error is announced at once; a loading line is not
 * @returns {void}
 */
function showLoadStatus(text, isError) {
  const canvasEl = document.getElementById("timeline-canvas");
  if (!canvasEl) {
    console.warn("timeline-events.js: #timeline-canvas is missing. Status not shown: " + text);
    return;
  }
  if (!loadStatusEl || !loadStatusEl.isConnected) {
    loadStatusEl = document.createElement("p");
    loadStatusEl.className = "admin-timeline-load-status";
    canvasEl.appendChild(loadStatusEl);
  }
  loadStatusEl.setAttribute("role", isError ? "alert" : "status");
  loadStatusEl.textContent = text;
}

/** @returns {void} */
function clearLoadStatus() {
  if (loadStatusEl) loadStatusEl.remove();
  loadStatusEl = null;
}

/**
 * Fetch all timeline events from the API and render them. Called by the
 * timeline.html bootstrap once the session is confirmed, and by
 * timeline-staged-changes.js after a save to show the stored positions.
 *
 * @returns {Promise<void>}
 */
Events.loadEvents = async function () {
  showLoadStatus("Loading\u2026", false);
  try {
    events = await Admin.api.get("/timeline/admin");
    clearLoadStatus();
  } catch (err) {
    console.error("Failed to load timeline events:", err);
    events = [];
    showLoadStatus("Failed to load the timeline. Please refresh the page.", true);
  }
  Events.renderEvents();
};

/**
 * Get an event by its evidence id.
 *
 * @param {number} id
 * @returns {Object|undefined}
 */
Events.getEventById = function (id) {
  for (let i = 0; i < events.length; i++) {
    if (events[i].id === id) return events[i];
  }
  return window.AdminTimelineUnplaced ? window.AdminTimelineUnplaced.getById(id) : undefined;
};

function isDraft(ev) {
  return ev.published_draft === 0;
}


/* ── Rendering ─────────────────────────────────────────────────────────────── */

/**
 * Lay out the periods for the published records, and redraw the axis and the era
 * band when a period changed width.
 *
 * @param {Map<string, Array>} eventsByPeriod
 * @returns {void}
 */
function syncPeriodLayout(eventsByPeriod) {
  const counts = window.AdminTimelineGeometry.TIMELINE_PERIODS.map(function (period) {
    return (eventsByPeriod.get(period) || []).filter(function (ev) { return !isDraft(ev); }).length;
  });
  const periodLayout = window.AdminTimelinePeriodLayout.computePeriodLayout(counts);
  if (periodLayout.widths.join() === window.AdminTimelineAxis.getPeriodLayout().widths.join()) return;
  window.AdminTimelineAxis.renderAxis(periodLayout);
  bandScale = null;
  periodBandScale = null;
  const pan = window.AdminTimelineZoom.getPan();
  const state = { panX: pan.x, scale: window.AdminTimelineZoom.getScale() };
  Events.syncEraBand(state);
  Events.syncPeriodBand(state);
}

/**
 * Render all event markers onto the timeline axis, and make sure the era
 * heading band exists. Staged offsets replace stored ones. Ends by applying
 * the active era fade again, because every render makes new dots.
 *
 * @returns {void}
 */
Events.renderEvents = function () {
  const axisEl = document.getElementById("timeline-axis");
  if (!axisEl) {
    console.warn("timeline-events.js: #timeline-axis is missing. Events are not drawn.");
    return;
  }

  if (window.AdminTimelineTooltip) window.AdminTimelineTooltip.hide();
  axisEl.querySelectorAll(".admin-timeline-event").forEach(function (el) { el.remove(); });

  const eventsByPeriod = new Map();
  for (const event of events) {
    const period = window.AdminTimelineAxis.placementPeriod(event);
    if (!eventsByPeriod.has(period)) eventsByPeriod.set(period, []);
    eventsByPeriod.get(period).push(event);
  }
  syncPeriodLayout(eventsByPeriod);

  for (const [period, periodEvents] of eventsByPeriod) {
    const centre = window.AdminTimelineAxis.periodToX(period);
    const width = window.AdminTimelineAxis.periodWidth(period);

    // Published first, and counted alone, so an unplaced published dot waits
    // where the public page draws it.
    const published = periodEvents.filter(function (ev) { return !isDraft(ev); });
    const ordered = published.concat(periodEvents.filter(isDraft));
    ordered.forEach(function (ev, index) {
      const staged = window.AdminTimelineStaged && window.AdminTimelineStaged.getOffset
        ? window.AdminTimelineStaged.getOffset(ev.id)
        : null;
      const offsets = staged || ev;
      const spot = window.AdminTimelinePlacement.placeNode({
        index: index,
        count: isDraft(ev) ? ordered.length : published.length,
        offsetX: offsets.timeline_offset_x,
        offsetY: offsets.timeline_offset_y,
        centre: centre,
        width: width,
      });
      axisEl.appendChild(Events.createEventElement(ev, spot.x, spot.topPercent + "%"));
    });
  }

  Events.sizeSquares();

  // timeline-node-drag.js listens on #timeline-axis by delegation, so the new dots
  // need no listeners of their own. The call is idempotent and makes sure that
  // the two delegated listeners exist.
  if (window.AdminTimelineNodeDrag && window.AdminTimelineNodeDrag.attachDragListeners) {
    window.AdminTimelineNodeDrag.attachDragListeners();
  }
  if (window.AdminTimelineTooltip) window.AdminTimelineTooltip.attach();

  Events.renderEraBand();
  Events.renderPeriodBand();

  if (window.AdminTimelineEraFilter) window.AdminTimelineEraFilter.reapplyFilter();
};

/**
 * Size each event square from where the dots of its period are drawn now. A
 * draft sizes no square, because the public page does not draw it.
 *
 * @returns {void}
 */
Events.sizeSquares = function () {
  const axisEl = document.getElementById("timeline-axis");
  if (!axisEl) {
    console.warn("timeline-events.js: #timeline-axis is missing. Event squares are not sized.");
    return;
  }

  const dotsByPeriod = new Map();
  axisEl.querySelectorAll(".admin-timeline-event").forEach(function (dot) {
    if (!dotsByPeriod.has(dot.dataset.period)) dotsByPeriod.set(dot.dataset.period, []);
    dotsByPeriod.get(dot.dataset.period).push(dot);
  });

  for (const dots of dotsByPeriod.values()) {
    const squares = window.AdminTimelineEventSquares.sizeEventSquares(
      dots.map(function (dot) {
        return {
          x: parseFloat(dot.style.left),
          topPercent: parseFloat(dot.style.top),
          category: dot.dataset.category,
          verses: [dot.dataset.primaryVerse, dot.dataset.secondaryVerse],
          isMember: !dot.classList.contains("admin-timeline-event--draft"),
        };
      }),
    );
    dots.forEach(function (dot, i) {
      if (!squares[i]) return;
      dot.style.width = squares[i].side + "px";
      dot.style.height = squares[i].side + "px";
      dot.style.setProperty("--event-height", String(squares[i].height));
    });
  }
};

/**
 * Create a DOM element for a single timeline event marker.
 *
 * @param {Object} ev
 * @param {number} x - x position on the axis, in world pixels
 * @param {string} y - y position as a CSS percentage string, e.g. "62%"
 * @returns {HTMLElement}
 */
Events.createEventElement = function (ev, x, y) {
  const el = document.createElement("button");
  // timeline-era-filter.js and the dot CSS select on this class.
  const eraClass = AdminEraUtils.eraToKebab(ev.timeline_era || "");

  el.className = [
    "admin-timeline-event",
    eraClass ? "era--" + eraClass : "",
    window.AdminTimelineDotCategory.dotCategoryClass(ev.gospel_category),
    isDraft(ev) ? "admin-timeline-event--draft" : "",
  ]
    .filter(Boolean)
    .join(" ");
  el.style.position = "absolute";
  el.style.left = x + "px";
  el.style.top = y;
  el.setAttribute("aria-label", (ev.title || "Timeline event") + (isDraft(ev) ? " (draft)" : ""));
  el.dataset.eventId = String(ev.id);
  el.dataset.period = window.AdminTimelineAxis.placementPeriod(ev);
  el.dataset.category = ev.gospel_category || "";
  el.dataset.primaryVerse = ev.primary_verse || "";
  el.dataset.secondaryVerse = ev.secondary_verse || "";
  el.type = "button";

  if (ev.id === selectedEventId) {
    el.classList.add("admin-timeline-event--selected");
  }

  el.addEventListener("click", function (e) {
    e.stopPropagation();
    // timeline-node-drag.js sets this flag at the end of a drag. That click
    // ends the drag; it is not a request to select the event.
    if (el._timelineDragActive) {
      delete el._timelineDragActive;
      return;
    }
    Events.selectEvent(ev.id);
  });

  // The public page lights a period the same way (timeline-interactions.js
  // setClusterGlow). A mouse only, so a touch never leaves a period lit.
  el.addEventListener("pointerenter", function (e) {
    if (e.pointerType === "mouse") setClusterGlow(el.dataset.period, true);
  });
  el.addEventListener("pointerleave", function (e) {
    if (e.pointerType === "mouse") setClusterGlow(el.dataset.period, false);
  });

  return el;
};

/**
 * Light or unlight every dot of a period. timeline-dots.css draws the class.
 *
 * @param {string} period
 * @param {boolean} on
 * @returns {void}
 */
function setClusterGlow(period, on) {
  const axisEl = document.getElementById("timeline-axis");
  if (!axisEl) {
    console.warn("timeline-events.js: #timeline-axis is missing. The period is not lit.", { period: period });
    return;
  }
  axisEl.querySelectorAll(".admin-timeline-event").forEach(function (dot) {
    if (dot.dataset.period === period) dot.classList.toggle("admin-timeline-event--cluster-glow", on);
  });
}

/* ── Era heading band ──────────────────────────────────────────────────────── */

/** The band element, and the pieces of each era in it. */
let bandEl = null;
let bandTrackEl = null;
/** @type {Array<{era: string, heading: HTMLElement, date: HTMLElement, bar: HTMLElement, leader: HTMLElement}>} */
let bandItems = [];
/** Heading name and date widths in px by era key. They do not change with zoom. */
let bandTextWidths = {};
let bandDateWidths = {};
/** Zoom scale that the band was last laid out for. */
let bandScale = null;

/**
 * Build the era heading band at the top of the canvas, outside the zoomed
 * world, and lay it out for the current zoom and pan. The placement comes from
 * `computeEraBandLayout`, the function that the public timeline uses
 * (cluster-logic-bridge/timeline-bridge.js). Called by
 * `renderEvents`; the band is built once and kept.
 *
 * @param {boolean} [rebuild] - build it again, for example after fonts load
 * @returns {void}
 */
Events.renderEraBand = function (rebuild) {
  const canvasEl = document.getElementById("timeline-canvas");
  if (!canvasEl) {
    console.warn("timeline-events.js: #timeline-canvas is missing. Era headings are not drawn.");
    return;
  }
  if (!window.AdminTimelineEraHeadingPlacement) {
    console.warn(
      "timeline-events.js: window.AdminTimelineEraHeadingPlacement is missing. Era headings are not drawn.",
    );
    return;
  }
  if (bandEl && bandEl.isConnected && !rebuild) return;

  const eraLabels = window.AdminTimelineGeometry.ERA_LABELS;
  const eras = Object.keys(window.AdminTimelineGeometry.ERA_BOUNDARIES);

  if (bandEl) bandEl.remove();
  bandEl = document.createElement("div");
  bandEl.className = "admin-timeline-heading-band";
  bandTrackEl = document.createElement("div");
  bandTrackEl.className = "admin-timeline-heading-band__track";
  bandItems = [];

  for (const era of eras) {
    const kebab = AdminEraUtils.eraToKebab(era);
    const heading = document.createElement("h3");
    heading.className = "admin-timeline-era-heading era--" + kebab;
    heading.textContent = eraLabels[era] || era;
    const date = document.createElement("span");
    date.className = "admin-timeline-era-heading__date";
    date.textContent = window.AdminTimelineDates.ERA_DATES[era] || "";
    heading.appendChild(date);
    const bar = document.createElement("span");
    bar.className = "admin-timeline-era-bar era--" + kebab;
    const leader = document.createElement("span");
    leader.className = "admin-timeline-era-leader era--" + kebab;
    bandTrackEl.append(bar, leader, heading);
    bandItems.push({ era: era, heading: heading, date: date, bar: bar, leader: leader });
  }

  bandEl.appendChild(bandTrackEl);
  canvasEl.appendChild(bandEl);

  bandTextWidths = {};
  bandDateWidths = {};
  for (const item of bandItems) {
    item.date.hidden = true;
    bandTextWidths[item.era] = item.heading.offsetWidth;
    item.date.hidden = false;
    bandDateWidths[item.era] = item.heading.offsetWidth - bandTextWidths[item.era];
  }

  bandScale = null;
  const pan = window.AdminTimelineZoom.getPan();
  Events.syncEraBand({ panX: pan.x, scale: window.AdminTimelineZoom.getScale() });

  // Fonts that load late change the heading widths; measure again once.
  if (!rebuild && document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () {
      Events.renderEraBand(true);
    });
  }
};

/**
 * Bring the band in step with the world transform. A zoom change lays the band
 * out again; a pan only shifts the track. Registered with
 * `AdminTimelineZoom.onTransformChange` in `Events.init`.
 *
 * @param {{panX: number, scale: number}} state
 * @returns {void}
 */
Events.syncEraBand = function (state) {
  if (!bandEl || !bandEl.isConnected) return;

  if (state.scale !== bandScale) {
    bandScale = state.scale;
    const layout = window.AdminTimelineEraHeadingPlacement.computeEraBandLayout(
      window.AdminTimelineGeometry.ERA_BOUNDARIES,
      window.AdminTimelineAxis.getPeriodLayout(),
      state.scale,
      bandTextWidths,
      bandDateWidths,
    );
    for (const entry of layout) {
      const item = bandItems.find(function (i) { return i.era === entry.era; });
      if (!item) continue;
      item.heading.style.left = entry.textX + "px";
      item.heading.style.setProperty("--lane", String(entry.lane));
      item.bar.style.left = entry.x + 1 + "px";
      item.bar.style.width = Math.max(0, entry.width - 3) + "px";
      item.leader.style.left = entry.x + 1 + "px";
      item.leader.style.setProperty("--lane", String(entry.lane));
      item.leader.hidden = !entry.leader;
      item.date.hidden = !entry.showDate;
    }
  }

  bandTrackEl.style.transform = "translateX(" + Math.round(state.panX * 2) / 2 + "px)";
};

/* ── Period caption strip ──────────────────────────────────────────────────── */

/** The strip element, its track and the caption of each named period. */
let periodBandEl = null;
let periodTrackEl = null;
/** @type {Map<string, {caption: HTMLElement, date: HTMLElement}>} */
let periodCaptions = new Map();
/** Caption name and date widths in px by period key. They do not change with zoom. */
let periodCaptionWidths = {};
let periodDateWidths = {};
/** Zoom scale that the strip was last laid out for. */
let periodBandScale = null;

/**
 * Build the strip of period names just under the era band, outside the zoomed
 * world, and lay it out for the current zoom and pan. The names and the layout
 * come from `window.AdminTimelinePeriodCaptions`, the module that the public
 * timeline uses (cluster-logic-bridge/timeline-bridge.js), so both pages show
 * the same names over the same columns (setup/ARCHITECTURE/timeline.md row
 * 22). Called by `renderEvents`; the strip is built once and kept.
 *
 * @param {boolean} [rebuild] - build it again, for example after fonts load
 * @returns {void}
 */
Events.renderPeriodBand = function (rebuild) {
  const canvasEl = document.getElementById("timeline-canvas");
  if (!canvasEl) {
    console.warn("timeline-events.js: #timeline-canvas is missing. Period captions are not drawn.");
    return;
  }
  if (!window.AdminTimelinePeriodCaptions) {
    console.warn(
      "timeline-events.js: window.AdminTimelinePeriodCaptions is missing. Period captions are not drawn.",
    );
    return;
  }
  if (periodBandEl && periodBandEl.isConnected && !rebuild) return;

  if (periodBandEl) periodBandEl.remove();
  periodBandEl = document.createElement("div");
  periodBandEl.className = "admin-timeline-period-band";
  periodTrackEl = document.createElement("div");
  periodTrackEl.className = "admin-timeline-period-band__track";
  periodCaptions = new Map();

  const labels = window.AdminTimelinePeriodCaptions.PERIOD_LABELS;
  for (const period of Object.keys(labels)) {
    const caption = document.createElement("span");
    caption.className = "admin-timeline-period-caption";
    caption.textContent = labels[period];
    const date = document.createElement("span");
    date.className = "admin-timeline-period-caption__date";
    date.textContent = window.AdminTimelineDates.PERIOD_DATES[period] || "";
    caption.appendChild(date);
    periodTrackEl.appendChild(caption);
    periodCaptions.set(period, { caption: caption, date: date });
  }

  periodBandEl.appendChild(periodTrackEl);
  canvasEl.appendChild(periodBandEl);

  periodCaptionWidths = {};
  periodDateWidths = {};
  for (const [period, item] of periodCaptions) {
    periodCaptionWidths[period] = item.caption.offsetWidth;
    periodDateWidths[period] = item.date.offsetWidth;
  }

  periodBandScale = null;
  const pan = window.AdminTimelineZoom.getPan();
  Events.syncPeriodBand({ panX: pan.x, scale: window.AdminTimelineZoom.getScale() });

  // Fonts that load late change the caption widths; measure again once.
  if (!rebuild && document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () {
      Events.renderPeriodBand(true);
    });
  }
};

/**
 * Bring the caption strip in step with the world transform: a zoom change
 * places the captions again, a pan only shifts the track. Registered with
 * `AdminTimelineZoom.onTransformChange` in `Events.init`.
 *
 * @param {{panX: number, scale: number}} state
 * @returns {void}
 */
Events.syncPeriodBand = function (state) {
  if (!periodBandEl || !periodBandEl.isConnected) return;

  if (state.scale !== periodBandScale) {
    periodBandScale = state.scale;
    const layout = window.AdminTimelinePeriodCaptions.computePeriodCaptionLayout(
      window.AdminTimelineGeometry.TIMELINE_PERIODS,
      window.AdminTimelineAxis.getPeriodLayout(),
      state.scale,
      periodCaptionWidths,
      periodDateWidths,
    );
    for (const entry of layout) {
      const item = periodCaptions.get(entry.period);
      if (!item) continue;
      item.caption.style.left = entry.left + "px";
      item.caption.hidden = !entry.visible;
      item.date.hidden = !entry.dateVisible;
    }
  }

  periodTrackEl.style.transform = "translateX(" + Math.round(state.panX * 2) / 2 + "px)";
};

/* ── Selection & edit panel ────────────────────────────────────────────────── */

/**
 * Select an event and open the edit panel.
 *
 * @param {number} eventId
 * @returns {void}
 */
Events.selectEvent = function (eventId) {
  selectedEventId = eventId;
  Events.renderEvents();
  Events.openEditPanel(eventId);
};

/**
 * Open the slide-in event edit panel.
 *
 * @param {number} eventId
 * @returns {void}
 */
Events.openEditPanel = function (eventId) {
  const panel = document.getElementById("timeline-event-panel");
  if (!panel) return;

  const ev = Events.getEventById(eventId);
  if (!ev) return;

  document.getElementById("timeline-event-title-input").value = ev.title || "";
  document.getElementById("timeline-event-slug-display").textContent =
    ev.slug || "";

  // Era dropdown
  const eraSelect = document.getElementById("timeline-event-era-select");
  if (eraSelect) eraSelect.value = ev.timeline_era || "";
  fillPeriodSelect(eraSelect ? eraSelect.value : "", ev.timeline_period);

  panel.classList.add("admin-timeline-panel--open");
};

/**
 * List the periods of an era in the panel's period select. The list is the one
 * that the evidence editor uses (admin-timeline-taxonomy.js).
 *
 * @param {string} era
 * @param {string} [selected] - the period to show; without it the admin must choose
 * @returns {void}
 */
function fillPeriodSelect(era, selected) {
  const select = document.getElementById("timeline-event-period-select");
  if (!select) {
    console.warn("timeline-events.js: #timeline-event-period-select is missing. Periods are not listed.");
    return;
  }
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = "— Select a period —";
  const options = Admin.timelineTaxonomy.getPeriodsForEra(era).map(function (period) {
    const option = document.createElement("option");
    option.value = period.value;
    option.textContent = period.label;
    return option;
  });
  select.replaceChildren(placeholder, ...options);
  select.value = selected || "";
}

/**
 * Close the event edit panel and clear the selection.
 *
 * @returns {void}
 */
Events.closeEditPanel = function () {
  const panel = document.getElementById("timeline-event-panel");
  if (panel) panel.classList.remove("admin-timeline-panel--open");
  selectedEventId = null;
  Events.renderEvents();
};

/* ── Save / Remove event ───────────────────────────────────────────────────── */

/**
 * Save the title, era and period from the edit panel. The API refuses a period
 * of another era, so the two are sent together. The save button is disabled while
 * the request runs, so a second click cannot send a second save.
 *
 * @returns {Promise<void>}
 */
Events.onSaveEvent = async function () {
  if (!selectedEventId) return;

  const title = document
    .getElementById("timeline-event-title-input")
    .value.trim();
  const eraSelect = document.getElementById("timeline-event-era-select");
  const era = eraSelect ? eraSelect.value : null;
  const periodSelect = document.getElementById("timeline-event-period-select");
  const period = periodSelect ? periodSelect.value : "";

  const errorEl = document.getElementById("timeline-event-error");
  if (errorEl) errorEl.textContent = "";

  if (!title) {
    if (errorEl) errorEl.textContent = "Title is required.";
    return;
  }

  if (!period) {
    if (errorEl) errorEl.textContent = "Select a period.";
    return;
  }

  const saveBtn = document.getElementById("timeline-event-save-btn");
  if (saveBtn) saveBtn.disabled = true;

  try {
    const payload = { title: title, timeline_period: period };
    if (era) payload.timeline_era = era;

    const updated = await UpdateRecord.saveEvent(selectedEventId, payload);

    const record = Events.getEventById(selectedEventId);
    const isNew = events.indexOf(record) === -1;
    record.title = updated.title;
    record.timeline_era = updated.timeline_era;
    record.timeline_period = updated.timeline_period;
    if (isNew) {
      events.push(record);
      window.AdminTimelineUnplaced.remove(record.id);
    }

    Events.closeEditPanel();
  } catch (err) {
    console.error("Failed to save timeline event:", err);
    if (errorEl) errorEl.textContent = err.message;
  } finally {
    if (saveBtn) saveBtn.disabled = false;
  }
};


/* ── Era mapping ───────────────────────────────────────────────────────────── */

/**
 * Determine which era a period belongs to, from the era boundaries in
 * AdminTimelineGeometry. A period that is not in the canonical order sorts
 * last, so it belongs to the final era.
 *
 * @param {string} period
 * @returns {string}
 */
Events.eraForPeriod = function (period) {
  const periodIndex = window.AdminTimelineAxis.periodOrdinal(period);
  const boundaries = window.AdminTimelineGeometry.ERA_BOUNDARIES;
  const eraKeys = Object.keys(boundaries);

  for (const era of eraKeys) {
    if (periodIndex <= boundaries[era].end) return era;
  }
  return eraKeys[eraKeys.length - 1];
};
