/**
 * Maps render module.
 *
 * Renders the overview grid and the single dynamic map region page.
 * Uses createElement from dom.js (JS-6). A map carries `pins` (evidence) and
 * `sites` (archaeological), both from api/models/map.model.js.
 *
 * @module maps/maps-render
 */

import { createElement, batchWrite } from "../utils/dom.js";
import { fetchMapByKey } from "./maps-data.js";
import { readEmbeddedData } from "../api.js";
import {
  setupInteractions,
  getZoomLevel,
  setInitialZoom,
} from "./maps-interactions.js";
import { showToast } from "../utils/toasts.js";
import { revalidateInBackground } from "../utils/data-revalidation.js";
import { computePinOffsets } from "../cluster-logic/cluster-map-pins.js";

// ─── Overview render ──────────────────────────────────────────────────────────

/**
 * Map label → display name mapping for overview cards.
 * @type {Object<string, string>}
 */
const MAP_LABELS = {
  "roman-empire": "Roman Empire",
  levant: "The Levant",
  judea: "Judea",
  galilee: "Galilee",
  jerusalem: "Jerusalem",
};

/**
 * Render the overview grid of map cards.
 *
 * @param {Array} maps - Array of map objects from the API.
 */
export function renderOverview(maps) {
  const grid = document.getElementById("maps-grid");
  if (!grid) return;

  batchWrite(() => {
    grid.innerHTML = "";

    if (!maps || maps.length === 0) {
      showEmptyState(grid);
      return;
    }

    for (const map of maps) {
      const count = map.pin_count || 0;
      const pinLabel = count === 1 ? "1 pin" : `${count} pins`;
      const label = MAP_LABELS[map.map_key] || map.map_name;

      const card = createElement(
        "a",
        {
          className: "card card-image-top maps-overview-card",
          href: `/evidence/maps/${encodeURIComponent(map.map_key)}.html`,
        },
        [
          createElement("img", {
            className: "card-image",
            src: map.image_path || "",
            alt: `Map of ${label}`,
            loading: "lazy",
          }),
          createElement("div", { className: "card-body" }, [
            createElement("h3", { className: "card-title" }, [label]),
            createElement("p", { className: "card-description" }, [
              map.description || "",
            ]),
            createElement(
              "span",
              {
                className: "maps-pin-count badge badge--neutral",
              },
              [pinLabel],
            ),
          ]),
        ],
      );

      grid.appendChild(card);
    }
  });
}

// ─── Region page render ───────────────────────────────────────────────────────

/** @type {HTMLElement|null} */
let mapContainer = null;
/** @type {HTMLElement|null} */
let mapImageEl = null;
/** @type {HTMLElement|null} */
let pinsLayer = null;
/** @type {HTMLElement|null} */
let loadingEl = null;
/** @type {HTMLElement|null} */
let emptyEl = null;

/**
 * Initialise cached DOM references for the region page.
 */
export function initRegion() {
  mapContainer = document.getElementById("map-container");
  mapImageEl = document.getElementById("map-image");
  pinsLayer = document.getElementById("map-pins");
  loadingEl = document.getElementById("loading-state");
  emptyEl = document.getElementById("empty-state");

  // Pairs with renderRegion(), which hides the pins while the picture loads.
  // A failed picture shows them too, so the places are still listed.
  const showPins = () => {
    if (pinsLayer) pinsLayer.style.visibility = "";
  };
  mapImageEl?.addEventListener("load", showPins);
  mapImageEl?.addEventListener("error", showPins);
}

/**
 * Show the loading skeleton on the region page.
 */
export function showRegionLoading() {
  if (loadingEl) loadingEl.hidden = false;
  if (mapContainer) mapContainer.hidden = true;
  if (emptyEl) emptyEl.hidden = true;
}

/**
 * Show the empty state.
 */
export function showRegionEmpty() {
  if (loadingEl) loadingEl.hidden = true;
  if (mapContainer) mapContainer.hidden = true;
  if (emptyEl) emptyEl.hidden = false;
}

// The region, zoom and [map_key] pages ship an empty #breadcrumbs: the map's
// name is known only from the data, so the whole trail is built here.
function renderBreadcrumbs(mapName) {
  const nav = document.getElementById("breadcrumbs");
  if (!nav) {
    console.warn("maps-render: #breadcrumbs is missing from this map page");
    return;
  }

  const link = (label, href) =>
    createElement("span", { className: "breadcrumb-item" }, [
      createElement("a", { href }, [label]),
    ]);
  const separator = () =>
    createElement("span", { className: "breadcrumb-separator" }, ["/"]);

  nav.replaceChildren(
    link("Home", "/"),
    separator(),
    link("Evidence", "/evidence/"),
    separator(),
    link("Maps", "/evidence/maps/"),
    separator(),
    createElement("span", { className: "breadcrumb-item current" }, [mapName]),
  );
}

/**
 * Render a single map region: background image + pins and sites.
 *
 * @param {Object} map - The map object from the API with embedded pins.
 */
export function renderRegion(map) {
  if (!mapContainer || !mapImageEl || !pinsLayer) return;

  if (!map) {
    showRegionEmpty();
    return;
  }

  batchWrite(() => {
    mapImageEl.src = map.image_path || "";
    mapImageEl.alt = map.description
      ? `Map of ${map.map_name} — ${map.description}`
      : map.map_key === "jerusalem"
        ? "First-century plan of Jerusalem showing the Temple Mount, walls, valleys, and districts"
        : `Map of ${map.map_name}`;

    // Until the picture loads it has no height, so visible pins would sit in a
    // flat strip and then jump: a layout shift that breaks the CLS budget
    // (api/scripts/performance-budget.json).
    pinsLayer.style.visibility = mapImageEl.complete ? "" : "hidden";

    document.getElementById("map-page-title").textContent =
      map.map_name || "Map";
    renderBreadcrumbs(map.map_name || "Map");

    // Render pins, fanning out any that cluster at near-identical coordinates.
    // Offsets are computed in the same percentage-space as pin.x/pin.y, so
    // they need no knowledge of the image's rendered pixel size (which may
    // not be known yet — mapImageEl.src above loads asynchronously). The
    // pins sit in the same .map-world as the picture, so the gesture
    // controller's transform moves and scales both together, and pins
    // grow with the map zoom.
    pinsLayer.innerHTML = "";
    const pins = map.pins || [];
    const sites = map.sites || [];
    // One fan for both kinds, or a site hides under the pins of its own town.
    const markers = [...pins, ...sites];
    let offsets = [];
    try {
      offsets = computePinOffsets(markers, getZoomLevel());
    } catch (err) {
      // Overlapping markers still show the map.
      console.warn("maps-render: could not fan out the pins", err);
    }
    markers.forEach((marker, i) => {
      const build = i < pins.length ? createPinElement : createSiteElement;
      pinsLayer.appendChild(build(marker, offsets[i]));
    });

    renderRegionNav(map.map_key);

    if (loadingEl) loadingEl.hidden = true;
    mapContainer.hidden = false;
    if (emptyEl) emptyEl.hidden = true;
  });
}

/**
 * Convert a CamelCase timeline_era value to kebab-case for CSS classes.
 * e.g. "GalileeMinistry" → "galilee-ministry"
 *
 * @param {string} era - CamelCase era identifier from the API.
 * @returns {string} kebab-case class fragment.
 */
function eraToKebab(era) {
  return era
    .replace(/([a-z])([A-Z])/g, "$1-$2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1-$2")
    .toLowerCase();
}

// An amphora. A static literal with no data, so innerHTML is safe (JS-6). The
// map-sites-toggle button of each map page draws the same shape.
const SITE_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3h6M10 3v3c-3 2-4 4-4 6 0 4 3 6 5 9h2c2-3 5-5 5-9 0-2-1-4-4-6V3M10 6C7 5 6 7 6.5 10M14 6c3-1 4 1 3.5 4"/></svg>`;

/**
 * The button that both kinds of marker share. maps-interactions.js reads the
 * data attributes for the card and the click.
 *
 * @param {string} className
 * @param {{x: number, y: number}} position - the true anchor, never changed
 * @param {{xOffset: number, yOffset: number}|undefined} offset - fan-out offset
 *   in percentage-space units, for drawing only
 * @param {Object<string, string>} dataset - `label` also names the button
 * @returns {HTMLElement}
 */
function createMarker(className, position, offset, dataset) {
  const left = offset ? position.x + offset.xOffset : position.x;
  const top = offset ? position.y + offset.yOffset : position.y;

  return createElement("button", {
    className,
    style: `left:${left}%;top:${top}%`,
    "aria-label": dataset.label || "Map pin",
    dataset,
  });
}

// Only print shows this name (maps-responsive.css).
function appendPrintLabel(el, text) {
  if (text) {
    el.appendChild(createElement("span", { className: "map-pin-label" }, [text]));
  }
}

/**
 * @param {Object} pin - an evidence pin
 * @param {{xOffset: number, yOffset: number}} [offset]
 * @returns {HTMLElement}
 */
function createPinElement(pin, offset) {
  let className = "map-pin";
  if (pin.timeline_era) {
    className += " era--" + eraToKebab(pin.timeline_era);
  }
  const category = pin.gospel_category || "";
  if (category === "places") {
    className += " dot-cat--place";
  } else if (category === "people") {
    className += " dot-cat--person";
  } else if (category === "objects") {
    className += " dot-cat--object";
  }

  const el = createMarker(className, pin, offset, {
    label: pin.label || "",
    location: pin.map_location || "",
    category,
    verse: pin.primary_verse || "",
    href: pin.evidence_slug
      ? `/evidence/${encodeURIComponent(pin.evidence_slug)}`
      : "",
  });
  appendPrintLabel(el, pin.label);
  return el;
}

/**
 * @param {{slug: string, title: string, location: ?string, x: number, y: number}} site
 * @param {{xOffset: number, yOffset: number}} [offset]
 * @returns {HTMLElement}
 */
function createSiteElement(site, offset) {
  const el = createMarker("map-pin map-pin--site", site, offset, {
    label: site.title,
    location: site.location || "",
    category: "Archaeological site",
    verse: "",
    href: `/evidence/sites/${encodeURIComponent(site.slug)}`,
  });
  el.innerHTML = SITE_ICON;
  appendPrintLabel(el, site.title);
  return el;
}

/**
 * Render the region navigation links for neighbouring maps.
 *
 * @param {string} currentKey - The map_key of the currently displayed map.
 */
function renderRegionNav(currentKey) {
  const nav = document.getElementById("region-nav");
  if (!nav) return;

  const keys = ["roman-empire", "levant", "judea", "galilee", "jerusalem"];
  const idx = keys.indexOf(currentKey);
  const prevKey = idx > 0 ? keys[idx - 1] : null;
  const nextKey = idx < keys.length - 1 ? keys[idx + 1] : null;

  nav.innerHTML = "";

  if (prevKey) {
    const label = MAP_LABELS[prevKey] || prevKey;
    nav.appendChild(
      createElement(
        "a",
        {
          className: "btn btn--secondary maps-nav-link maps-nav-link--prev",
          href: `/evidence/maps/${prevKey}.html`,
        },
        [`← ${label}`],
      ),
    );
  }

  nav.appendChild(
    createElement("span", { className: "maps-nav-current" }, [
      MAP_LABELS[currentKey] || currentKey,
    ]),
  );

  if (nextKey) {
    const label = MAP_LABELS[nextKey] || nextKey;
    nav.appendChild(
      createElement(
        "a",
        {
          className: "btn btn--secondary maps-nav-link maps-nav-link--next",
          href: `/evidence/maps/${nextKey}.html`,
        },
        [`${label} →`],
      ),
    );
  }
}

// ─── Shared helpers ────────────────────────────────────────────────────────────

/**
 * Show an empty state in the overview grid.
 *
 * @param {HTMLElement} container
 */
function showEmptyState(container) {
  container.innerHTML = "";
  container.appendChild(
    createElement("div", { className: "empty-state" }, [
      createElement("p", { className: "empty-state__message" }, [
        "No maps available yet.",
      ]),
    ]),
  );
}

// ─── Data-attribute auto-init ──────────────────────────────────────────────────

/**
 * Initialise the map region page from data attributes on `<body>`.
 *
 * Reads `data-map-key` to pre-select a region and `data-map-zoom`
 * (optional) to apply an initial zoom factor (e.g. "2").
 *
 * Used by SEO-friendly region and zoom-variant pages.
 */
export async function initFromDataAttributes() {
  initRegion();

  const mapKey = document.body.dataset.mapKey;
  if (!mapKey) {
    showToast("No map specified.", "error");
    showRegionEmpty();
    return;
  }

  // Try embedded data first (deploy-time snapshot for first-paint content — SR-3)
  let mapData;
  const embedded = readEmbeddedData("map-data");
  if (embedded && embedded.map_key) {
    mapData = embedded;
  } else {
    showRegionLoading();

    const { data, error } = await fetchMapByKey(mapKey);

    if (error) {
      showToast("Failed to load map. Please try again.", "error");
      showRegionEmpty();
      return;
    }

    mapData = data;
  }

  renderRegion(mapData);

  setupInteractions();

  // Revalidate against live data in the background: an
  // embedded snapshot is only as fresh as the last deploy, so always
  // check for changes after first paint and re-render if the map
  // actually changed. Not awaited. Re-renders via renderRegion only —
  // it clears and refills #map-pins in place inside the persistent
  // .map-world, so the pin listeners and the reader's view both survive.
  revalidateInBackground({
    embeddedData: mapData,
    fetchLive: () => fetchMapByKey(mapKey),
    onFresh: (fresh) => {
      renderRegion(fresh);
    },
  });

  const zoomAttr = document.body.dataset.mapZoom;
  if (zoomAttr) {
    const zoom = parseFloat(zoomAttr);
    if (!isNaN(zoom)) {
      setInitialZoom(zoom);
    }
  }
}
