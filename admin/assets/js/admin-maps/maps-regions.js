/**
 * Admin maps region module.
 *
 * Holds the map list and drives the map selector. maps-gallery.js draws its
 * cards from `getMaps()`, and maps-pins.js and maps-staged-changes.js call
 * `refreshPinCounts()` after they change a pin.
 *
 * @module admin-maps/maps-regions
 */

window.AdminMapsRegions = {};
const Regions = window.AdminMapsRegions;

/* ── Map ordering ─────────────────────────────────────────────────────────── */

/** Canonical map scale order, from broadest to most detailed. */
const MAP_KEYS = ["roman-empire", "levant", "judea", "galilee", "jerusalem"];

/** @type {Array<Object>} */
let allMaps = [];

/** @type {string|null} */
let currentMapKey = null;

/* ── Initialisation ───────────────────────────────────────────────────────── */

/**
 * Cache DOM and wire the map selector dropdown.
 */
Regions.init = function () {
  const selector = document.getElementById("map-selector");
  if (selector) {
    selector.addEventListener("change", Regions.onMapChange);
  }
};

/* ── Map loading ──────────────────────────────────────────────────────────── */

// A public GET may be cached for 60 seconds (api/middleware/security-headers.js),
// which would give back the pin counts from before a save. A new query misses
// every cache.
const fetchMaps = () => Admin.api.get("/maps?at=" + Date.now());

/**
 * Fetch all maps and populate the selector dropdown.
 *
 * @returns {Promise<void>}
 */
Regions.loadMaps = async function () {
  try {
    allMaps = await fetchMaps();
  } catch (e) {
    console.error("Failed to load maps:", e);
    allMaps = [];
    const gridEl = document.getElementById("maps-gallery-grid");
    if (gridEl) {
      gridEl.innerHTML = "";
      const errorMsg = document.createElement("p");
      errorMsg.style.color = "var(--admin-error-color)";
      errorMsg.textContent = "Failed to load maps: " + (e.message || "Unknown error");
      gridEl.appendChild(errorMsg);
    }
    return;
  }

  allMaps.sort(
    (a, b) => MAP_KEYS.indexOf(a.map_key) - MAP_KEYS.indexOf(b.map_key),
  );

  Regions.populateSelector();
};

/**
 * Read the pin counts again after a pin is saved or removed. Only the counts
 * change, because maps-metadata.js holds and edits these same map objects.
 *
 * @returns {Promise<void>}
 */
Regions.refreshPinCounts = async function () {
  let fresh;
  try {
    fresh = await fetchMaps();
  } catch (e) {
    console.warn("Regions.refreshPinCounts: the pin counts are out of date", e);
    return;
  }
  for (const map of allMaps) {
    map.pin_count = fresh.find((m) => m.id === map.id)?.pin_count;
  }
  Regions.populateSelector();
};

/**
 * Fill the map selector dropdown with options, keeping the current map chosen.
 */
Regions.populateSelector = function () {
  const selector = document.getElementById("map-selector");
  if (!selector) return;

  selector.innerHTML = "";

  for (let i = 0; i < allMaps.length; i++) {
    const map = allMaps[i];
    const option = document.createElement("option");
    option.value = map.map_key;
    option.textContent = map.map_name + " (" + (map.pin_count || 0) + " pins)";
    selector.appendChild(option);
  }
  if (currentMapKey) selector.value = currentMapKey;
};

/**
 * Switch to a map by key. Loads the map image and pins.
 *
 * @param {string} mapKey
 * @returns {Promise<void>}
 */
Regions.switchToMap = async function (mapKey) {
  if (mapKey === currentMapKey) return;

  // Warn if there are unsaved changes
  if (
    window.AdminMapsStaged &&
    window.AdminMapsStaged.hasChanges &&
    window.AdminMapsStaged.hasChanges()
  ) {
    if (
      !confirm(
        "You have unsaved pin changes. Switching maps will discard them. Continue?",
      )
    ) {
      // Revert selector to current map
      const sel = document.getElementById("map-selector");
      if (sel) sel.value = currentMapKey;
      return;
    }
  }

  let map = null;
  for (let i = 0; i < allMaps.length; i++) {
    if (allMaps[i].map_key === mapKey) {
      map = allMaps[i];
      break;
    }
  }

  if (!map) {
    try {
      map = await Admin.api.get("/maps/" + encodeURIComponent(mapKey));
    } catch (e) {
      console.error("Failed to load map:", e);
      const loadingEl = document.getElementById("map-loading");
      if (loadingEl) {
        loadingEl.textContent = "Failed to load map: " + (e.message || "Unknown error");
        loadingEl.classList.add("admin-map-loading--error");
        loadingEl.hidden = false;
      }
      return;
    }
  }

  currentMapKey = mapKey;

  const titleEl = document.getElementById("map-editor-title");
  if (titleEl) titleEl.textContent = map.map_name || "Map Editor";

  const selector = document.getElementById("map-selector");
  if (selector) selector.value = mapKey;

  const loadingEl = document.getElementById("map-loading");
  const canvas = document.getElementById("map-canvas");
  if (loadingEl) {
    loadingEl.textContent = "Loading map…";
    loadingEl.classList.remove("admin-map-loading--error");
    loadingEl.hidden = false;
  }
  if (canvas) canvas.hidden = true;

  if (window.AdminMapsPins && window.AdminMapsPins.closeEditPanel) {
    window.AdminMapsPins.closeEditPanel();
  }

  try {
    await window.AdminMapsRender.loadMap(map);
    await window.AdminMapsPins.loadPins(map.id);

    if (window.AdminMapsMetadata && window.AdminMapsMetadata.loadMap) {
      window.AdminMapsMetadata.loadMap(map);
    }

    if (window.AdminMapsHoldingPen && window.AdminMapsHoldingPen.loadForMap) {
      window.AdminMapsHoldingPen.loadForMap(map.id);
    }

    if (loadingEl) {
      loadingEl.hidden = true;
      loadingEl.classList.remove("admin-map-loading--error");
      loadingEl.textContent = "Loading map…";
    }
    if (canvas) canvas.hidden = false;
  } catch (e) {
    console.error("Failed to switch map:", e);
    if (loadingEl) {
      // Only update if no specific error was already set (e.g. by a sub-module)
      if (!loadingEl.classList.contains("admin-map-loading--error")) {
        loadingEl.textContent = "Failed to load map: " + (e.message || "Unknown error");
        loadingEl.classList.add("admin-map-loading--error");
      }
      loadingEl.hidden = false;
    }
  }
};

/* ── Navigation ───────────────────────────────────────────────────────────── */

/**
 * Handler for the map selector dropdown change event.
 */
Regions.onMapChange = function () {
  const selector = document.getElementById("map-selector");
  if (!selector) return;
  Regions.switchToMap(selector.value);
};

/* ── Public accessors ─────────────────────────────────────────────────────── */

/**
 * Get the currently active map key.
 *
 * @returns {string|null}
 */
Regions.getCurrentMapKey = function () {
  return currentMapKey;
};

/**
 * Get all loaded maps.
 *
 * @returns {Array<Object>}
 */
Regions.getMaps = function () {
  return allMaps;
};
