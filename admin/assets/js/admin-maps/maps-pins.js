/**
 * Admin maps pin module.
 *
 * Draws the pins of one map, drags them to a new position, and edits a
 * pin's position and maps with PUT and DELETE /maps/places/:evidenceId
 * (api/routes/maps.js). A pin belongs to an evidence record, so its id is the
 * evidence id and its label is the record title. A new pin starts in
 * maps-holding-pen.js. A save or a removal here also calls
 * AdminMapsRegions.refreshPinCounts() (maps-regions.js), or the selector and
 * gallery counts go stale. Depends on AdminMapsRender for coordinate conversion and on
 * `AdminEraUtils.eraToKebab` (admin-era-utils.js) for the `era--<kebab>` class.
 *
 * @module admin-maps/maps-pins
 */

window.AdminMapsPins = {};
const Pins = window.AdminMapsPins;

/* ── State ────────────────────────────────────────────────────────────────── */

/** @type {Array<Object>} */
let pins = [];

/** @type {number|null} */
let currentMapId = null;

/** @type {Object|null} */
let selectedPinId = null;

/** @type {HTMLElement|null} */
let pinsLayer = null;

/** @type {Object|null}  Pin currently being dragged. */
let dragState = null;

/** Pointer travel, in pixels, below which a press is a click and not a drag. */
const DRAG_THRESHOLD_PX = 4;

/* ── Initialisation ───────────────────────────────────────────────────────── */

/**
 * Cache DOM references and wire the edit panel buttons.
 */
Pins.init = function () {
  pinsLayer = document.getElementById("map-pins-layer");

  const saveBtn = document.getElementById("pin-save-btn");
  if (saveBtn) saveBtn.addEventListener("click", Pins.onSavePin);

  const deleteBtn = document.getElementById("pin-delete-btn");
  if (deleteBtn) deleteBtn.addEventListener("click", Pins.onDeletePin);

  const cancelBtn = document.getElementById("pin-cancel-btn");
  if (cancelBtn) cancelBtn.addEventListener("click", Pins.closeEditPanel);

  const closePanelBtn = document.getElementById("pin-panel-close");
  if (closePanelBtn)
    closePanelBtn.addEventListener("click", Pins.closeEditPanel);
};

/* ── Pin loading ──────────────────────────────────────────────────────────── */

/**
 * Fetch pins for a map and render them.
 *
 * @param {number} mapId
 * @returns {Promise<void>}
 */
Pins.loadPins = async function (mapId) {
  currentMapId = mapId;
  selectedPinId = null;
  Pins.closeEditPanel();

  try {
    const map = window.AdminMapsRegions.getMaps().find((m) => m.id === mapId);
    pins = (await Admin.api.get("/maps/admin/" + map.map_key)).pins;
  } catch (e) {
    console.error("Failed to load pins:", e);
    pins = [];
    const loadingEl = document.getElementById("map-loading");
    if (loadingEl) {
      loadingEl.textContent = "Failed to load pins: " + (e.message || "Unknown error");
      loadingEl.classList.add("admin-map-loading--error");
      loadingEl.hidden = false;
    }
    throw e;
  }

  Pins.renderPins();
};

/**
 * Render all pins into the pins layer.
 */
Pins.renderPins = function () {
  if (!pinsLayer) return;
  pinsLayer.innerHTML = "";

  // A staged pin has x and y only on the map it was dropped on.
  const staged = window.AdminMapsStaged
    ? window.AdminMapsStaged.getCreates().filter((s) => s.map_id === currentMapId)
    : [];

  // Fan out any pins (saved + staged) that cluster at near-identical
  // coordinates. Admin has no zoom concept, so the clustering module is
  // called with its default zoomLevel (1.0 — "normal" spacing tier).
  // Offsets are in the same percentage-space as pin.x/pin.y, so they fold
  // straight into left/top with no DOM measurement needed.
  const combined = pins.concat(staged);
  const offsets = Pins._computeOffsets(combined);

  for (let i = 0; i < pins.length; i++) {
    const pin = pins[i];
    const el = Pins.createPinElement(pin, offsets[i]);
    pinsLayer.appendChild(el);
  }

  for (let j = 0; j < staged.length; j++) {
    const s = staged[j];
    const sel = Pins._createStagedPinElement(s, offsets[pins.length + j]);
    pinsLayer.appendChild(sel);
  }
};

/**
 * Compute per-pin fan-out offsets (percentage-space) for a combined list of
 * saved + staged pins, via the AdminMapsClusterPins bridge. Degrades to no
 * offsets (plain, possibly-overlapping positions) if the bridge isn't loaded.
 *
 * @param {Array<{x: number, y: number}>} points
 * @returns {Array<{xOffset: number, yOffset: number}|undefined>}
 */
Pins._computeOffsets = function (points) {
  if (!window.AdminMapsClusterPins) {
    console.warn(
      "Pins._computeOffsets: AdminMapsClusterPins bridge not loaded; pins render without fan-out (" +
        points.length + " points)",
    );
    return [];
  }

  try {
    return window.AdminMapsClusterPins.computePinOffsets(points);
  } catch (e) {
    console.warn(
      "Pins._computeOffsets: computePinOffsets threw; pins render without fan-out (" +
        points.length + " points)",
      e,
    );
    return [];
  }
};

/**
 * Create a DOM element for a single pin.
 *
 * @param {Object} pin
 * @param {{xOffset: number, yOffset: number}} [offset] - fan-out offset in
 *   percentage-space units, from Pins._computeOffsets(). Rendering-only —
 *   never written back to pin.x/pin.y or the API payload.
 * @returns {HTMLElement}
 */
Pins.createPinElement = function (pin, offset) {
  const el = document.createElement("button");
  el.className = "admin-map-pin";
  if (pin.timeline_era) {
    el.classList.add("era--" + AdminEraUtils.eraToKebab(pin.timeline_era));
  }
  if (pin.id === selectedPinId) {
    el.classList.add("admin-map-pin--selected");
  }

  // Draft indicator: evidence-linked pin whose evidence is unpublished
  if (
    pin.evidence_id != null &&
    pin.evidence_published !== undefined &&
    !pin.evidence_published
  ) {
    el.classList.add("admin-map-pin--draft");
    el.setAttribute("title", (pin.label || "") + " (Draft — not public)");
  } else {
    el.setAttribute("title", pin.label || "");
  }

  el.style.left = (offset ? pin.x + offset.xOffset : pin.x) + "%";
  el.style.top = (offset ? pin.y + offset.yOffset : pin.y) + "%";
  el.setAttribute("aria-label", pin.label || "Map pin");
  el.dataset.pinId = String(pin.id);
  el.dataset.evidenceSlug = pin.evidence_slug || "";
  el.dataset.evidenceTitle = pin.evidence_title || "";
  el.dataset.label = pin.label || "";

  if (pin.label) {
    const labelEl = document.createElement("span");
    labelEl.className = "admin-map-pin-label";
    labelEl.textContent = pin.label;
    el.appendChild(labelEl);
  }

  el.addEventListener("click", (e) => {
    Pins.onPinClick(e, pin);
  });

  el.addEventListener("mousedown", (e) => {
    Pins.onPinMouseDown(e, pin);
  });

  // Removing a saved pin takes it off every map, so it asks first.
  el.addEventListener("contextmenu", async function (e) {
    e.preventDefault();
    e.stopPropagation();

    if (!window.AdminMapsPinMenu || !window.AdminMapsPinMenu.open) return;

    var result = await window.AdminMapsPinMenu.open(e.clientX, e.clientY, [
      { label: "Remove pin", danger: true },
    ]);
    if (!result) return;

    if (!confirm("Remove this pin from every map?")) return;

    await Pins.removePin(pin.id);
  });

  return el;
};

/**
 * Create a DOM element for a staged (not yet saved) pin.
 * Styled with a dashed border to distinguish from saved pins.
 *
 * @param {Object} staged
 * @param {{xOffset: number, yOffset: number}} [offset] - fan-out offset in
 *   percentage-space units, from Pins._computeOffsets().
 * @returns {HTMLElement}
 */
Pins._createStagedPinElement = function (staged, offset) {
  const el = document.createElement("button");
  el.className = "admin-map-pin admin-map-pin--staged";
  if (staged.timeline_era) {
    el.classList.add(
      "era--" + AdminEraUtils.eraToKebab(staged.timeline_era),
    );
  }
  el.style.left = (offset ? staged.x + offset.xOffset : staged.x) + "%";
  el.style.top = (offset ? staged.y + offset.yOffset : staged.y) + "%";
  el.setAttribute("aria-label", staged.label || "Staged pin");
  el.title = staged.label || "";
  el.dataset.tempId = staged._tempId;

  if (staged.label) {
    const labelEl = document.createElement("span");
    labelEl.className = "admin-map-pin-label";
    labelEl.textContent = staged.label;
    el.appendChild(labelEl);
  }

  el.addEventListener("mousedown", function (e) {
    Pins.onPinMouseDown(e, staged);
  });

  // A staged pin is not saved yet, so removing it asks nothing.
  el.addEventListener("contextmenu", async function (e) {
    e.preventDefault();
    e.stopPropagation();

    if (!window.AdminMapsPinMenu || !window.AdminMapsPinMenu.open) return;

    var result = await window.AdminMapsPinMenu.open(e.clientX, e.clientY, [
      { label: "Remove from Map", danger: true },
    ]);
    if (!result) return;

    if (window.AdminMapsStaged && window.AdminMapsStaged.unstageCreate) {
      window.AdminMapsStaged.unstageCreate(staged._tempId);
    }

    if (window.AdminMapsHoldingPen && window.AdminMapsHoldingPen.loadForMap) {
      var mapId = window.AdminMapsStaged && window.AdminMapsStaged._getCurrentMapId
        ? window.AdminMapsStaged._getCurrentMapId() : null;
      if (mapId) window.AdminMapsHoldingPen.loadForMap(mapId);
    }

    Pins.renderPins();
  });

  return el;
};

/* ── Pin selection & edit panel ───────────────────────────────────────────── */

/**
 * Handle click on an existing pin — open the edit panel.
 *
 * @param {MouseEvent} e
 * @param {Object} pin
 */
Pins.onPinClick = function (e, pin) {
  e.stopPropagation();
  Pins.selectPin(pin.id);
};

/**
 * Select a pin and open the edit panel.
 *
 * @param {number} pinId
 */
Pins.selectPin = function (pinId) {
  selectedPinId = pinId;
  Pins.renderPins();
  Pins.openEditPanel(pinId);
};

/**
 * Open the slide-in pin edit panel and populate fields.
 *
 * @param {number} pinId
 */
Pins.openEditPanel = function (pinId) {
  const panel = document.getElementById("pin-edit-panel");
  const pin = pins.find((p) => p.id === pinId);
  if (!panel || !pin) return;

  document.getElementById("pin-place-title").textContent = pin.label;
  document.getElementById("pin-lat-input").value = String(pin.lat);
  document.getElementById("pin-lng-input").value = String(pin.lng);
  document.getElementById("pin-edit-error").textContent = "";

  const chosen = new Set(pin.map_keys.split(","));
  for (const box of document.querySelectorAll("[name='pin-map']")) {
    box.checked = chosen.has(box.value);
  }

  panel.classList.add("admin-pin-panel--open");
};

/**
 * Close the pin edit panel and deselect.
 */
Pins.closeEditPanel = function () {
  const panel = document.getElementById("pin-edit-panel");
  if (panel) panel.classList.remove("admin-pin-panel--open");
  selectedPinId = null;
  Pins.renderPins();
};

/* ── Save / Delete pin ────────────────────────────────────────────────────── */

/**
 * Save the position and maps of the selected pin.
 */
Pins.onSavePin = async function () {
  if (!selectedPinId) return;

  const errorEl = document.getElementById("pin-edit-error");
  const latRaw = document.getElementById("pin-lat-input").value.trim();
  const lngRaw = document.getElementById("pin-lng-input").value.trim();
  const mapKeys = [...document.querySelectorAll("[name='pin-map']")]
    .filter((box) => box.checked)
    .map((box) => box.value);

  if (!Number.isFinite(Number(latRaw)) || !Number.isFinite(Number(lngRaw)) || !latRaw || !lngRaw) {
    errorEl.textContent = "Latitude and longitude must both be numbers.";
    return;
  }
  if (mapKeys.length === 0) {
    errorEl.textContent = "Choose at least one map, or delete the pin.";
    return;
  }
  errorEl.textContent = "";

  try {
    await Admin.api.put("/maps/places/" + selectedPinId, {
      lat: Number(latRaw),
      lng: Number(lngRaw),
      map_keys: mapKeys,
    });
    // The server works out x and y, and the pin may have left this map.
    await Pins.loadPins(currentMapId);
    await window.AdminMapsRegions.refreshPinCounts();
  } catch (e) {
    console.error("Failed to update pin:", e);
    errorEl.textContent = e.message;
  }
};

/**
 * Delete the selected pin.
 */
Pins.onDeletePin = async function () {
  if (!selectedPinId) return;
  if (!confirm("Remove this pin from every map?")) return;
  await Pins.removePin(selectedPinId);
  Pins.closeEditPanel();
  Pins.renderPins();
};

/**
 * Remove a saved pin by id (delete from API and local state).
 * Reusable from both the edit-panel Delete button and the
 * right-click context menu.
 *
 * @param {number} pinId
 * @returns {Promise<void>}
 */
Pins.removePin = async function (pinId) {
  const errorEl = document.getElementById("pin-edit-error");
  if (errorEl) errorEl.textContent = "";

  try {
    await Admin.api.del("/maps/places/" + pinId);
    pins = pins.filter(function (p) { return p.id !== pinId; });
    if (window.AdminMapsHoldingPen && window.AdminMapsHoldingPen.loadForMap) {
      var mapId = window.AdminMapsStaged && window.AdminMapsStaged._getCurrentMapId
        ? window.AdminMapsStaged._getCurrentMapId() : null;
      if (mapId) window.AdminMapsHoldingPen.loadForMap(mapId);
    }
    Pins.renderPins();
    await window.AdminMapsRegions.refreshPinCounts();
  } catch (e) {
    console.error("Failed to delete pin:", e);
    if (errorEl) errorEl.textContent = e.message;
  }
};

/* ── Drag-to-reposition ───────────────────────────────────────────────────── */

/**
 * Mouse-down on a pin — begin drag.
 *
 * @param {MouseEvent} e
 * @param {Object} pin
 */
Pins.onPinMouseDown = function (e, pin) {
  e.preventDefault();
  e.stopPropagation();

  dragState = {
    pin: pin,
    startX: e.clientX,
    startY: e.clientY,
  };

  // No fan-offset suppression needed here: onPinMouseMove sets el.style.left/
  // top directly to the raw cursor-derived percentage, which already
  // overwrites any fanned position from the last render. The fan offset
  // returns naturally on the next Pins.renderPins() call in onPinMouseUp.

  document.addEventListener("mousemove", Pins.onPinMouseMove);
  document.addEventListener("mouseup", Pins.onPinMouseUp);
};

/**
 * Mouse-move during drag — update pin position visually.
 *
 * @param {MouseEvent} e
 */
Pins.onPinMouseMove = function (e) {
  if (!dragState) return;

  var selector;
  if (dragState.pin._tempId) {
    selector = '[data-temp-id="' + dragState.pin._tempId + '"]';
  } else {
    selector = '[data-pin-id="' + dragState.pin.id + '"]';
  }
  const el = document.querySelector(selector);
  if (!el) return;

  const rect = window.AdminMapsRender.getImageRect();
  if (!rect) return;

  const containerRect = document
    .getElementById("map-canvas")
    .getBoundingClientRect();
  let screenX = e.clientX - containerRect.left;
  let screenY = e.clientY - containerRect.top;

  // Clamp to image bounds
  screenX = Math.max(rect.left, Math.min(rect.left + rect.width, screenX));
  screenY = Math.max(rect.top, Math.min(rect.top + rect.height, screenY));

  const pct = window.AdminMapsRender.screenToPercent(screenX, screenY, rect);
  el.style.left = pct.x + "%";
  el.style.top = pct.y + "%";
};

/**
 * Mouse-up during drag — persist the new position.
 *
 * @param {MouseEvent} e
 */
Pins.onPinMouseUp = async function (e) {
  document.removeEventListener("mousemove", Pins.onPinMouseMove);
  document.removeEventListener("mouseup", Pins.onPinMouseUp);

  if (!dragState) return;

  const { pin, startX, startY } = dragState;
  dragState = null;

  // A fanned pin is drawn away from its true point, so a click that saved the
  // pointer position would move the record.
  if (Math.hypot(e.clientX - startX, e.clientY - startY) < DRAG_THRESHOLD_PX) return;

  const rect = window.AdminMapsRender.getImageRect();
  if (!rect) return;

  const containerRect = document
    .getElementById("map-canvas")
    .getBoundingClientRect();
  const screenX = e.clientX - containerRect.left;
  const screenY = e.clientY - containerRect.top;

  const pct = window.AdminMapsRender.screenToPercent(screenX, screenY, rect);

  try {
    if (pin._tempId) {
      if (window.AdminMapsStaged && window.AdminMapsStaged.updateStagedPosition) {
        window.AdminMapsStaged.updateStagedPosition(pin._tempId, pct.x, pct.y);
      }
      Pins.renderPins();
      return;
    }

    if (window.AdminMapsStaged) {
      window.AdminMapsStaged.stageMove(pin.id, pct.x, pct.y);
      for (let i = 0; i < pins.length; i++) {
        if (pins[i].id === pin.id) {
          pins[i].x = Math.round(pct.x * 100) / 100;
          pins[i].y = Math.round(pct.y * 100) / 100;
          // lat/lng are re-derived by the server on save.
          break;
        }
      }
      Pins.renderPins();
      return;
    }

    const map = window.AdminMapsRegions.getMaps().find((m) => m.id === currentMapId);
    await Admin.api.put("/maps/places/" + pin.id, {
      map_key: map.map_key,
      x: Math.round(pct.x * 100) / 100,
      y: Math.round(pct.y * 100) / 100,
    });

    for (let i = 0; i < pins.length; i++) {
      if (pins[i].id === pin.id) {
        pins[i].x = Math.round(pct.x * 100) / 100;
        pins[i].y = Math.round(pct.y * 100) / 100;
        // lat/lng are re-derived by the server on save.
        break;
      }
    }
    Pins.renderPins();
  } catch (e) {
    console.error("Failed to reposition pin:", e);
    Pins.renderPins();
    const loadingEl = document.getElementById("map-loading");
    if (loadingEl) {
      loadingEl.textContent = "Failed to save pin position: " + (e.message || "Unknown error");
      loadingEl.classList.add("admin-map-loading--error");
      loadingEl.hidden = false;
      setTimeout(() => {
        loadingEl.hidden = true;
        loadingEl.classList.remove("admin-map-loading--error");
        loadingEl.textContent = "Loading map…";
      }, 5000);
    }
  }
};
