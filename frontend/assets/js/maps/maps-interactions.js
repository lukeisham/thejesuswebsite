/**
 * Maps interactions module.
 *
 * Handles pin hover → the record card (timeline/timeline-card.js) and pin click →
 * open the evidence record or site page.
 * Drag, pinch, wheel and keys belong to the shared gesture controller
 * (diagram-gestures/pan-zoom.js), mounted here on `#map-viewport` with
 * the picture and the pins together in one `.map-world`, so the picture
 * moves with the pins. A press on a pin can become a drag; a press under
 * the threshold stays a click, and a keyboard-focused pin is panned into
 * view by the controller. Uses event delegation on the pins layer (JS-6).
 * maps-fullscreen.js owns the full-screen button; this module gives it the
 * closer zoom limit and the whole-map view. maps-layer-toggle.js owns the
 * buttons that hide evidence pins and sites; this module closes the tooltip
 * with them.
 *
 * @module maps/maps-interactions
 */

import { delegate } from "../utils/dom.js";
import { showToast } from "../utils/toasts.js";
import { isMousePointer } from "../timeline/timeline-input-guards.js";
import { eventPoint, placeTooltip } from "./maps-tooltip-position.js";
import { mountPanZoom } from "../diagram-gestures/pan-zoom.js";
import { setupFullscreen } from "./maps-fullscreen.js";
import { setupLayerToggle } from "./maps-layer-toggle.js";
import { recordCardHTML } from "../timeline/timeline-card.js";

// ─── DOM references ────────────────────────────────────────────────────────────

/** @type {HTMLElement|null} */
let mapContainer = null;

/** @type {HTMLElement|null} */
let viewportEl = null;

/** @type {HTMLElement|null} */
let worldEl = null;

/** @type {HTMLElement|null} */
let pinsLayer = null;

/** @type {HTMLElement|null} */
let tooltipEl = null;

/** @type {HTMLElement|null} */
let zoomInBtn = null;
let zoomOutBtn = null;
let zoomResetBtn = null;

// ─── Zoom ──────────────────────────────────────────────────────────────────────

const ZOOM_MIN = 0.5;
const ZOOM_MAX = 3.0;
// A whole map fitted to a window draws its small place names smaller.
const FULLSCREEN_ZOOM_MAX = 6.0;
const ZOOM_FACTOR = 1.25;

/** The mounted gesture controller, or null before setup. */
let controller = null;

/** The scale the page opens at; Back to start returns to it. */
let openingZoom = 1.0;

/** While true the home view is the whole map, whatever the opening zoom. */
let isFullscreen = false;

/**
 * Read the current zoom level. Used by maps-render.js to scale cluster
 * fan-out spacing to match what's currently on screen.
 *
 * @returns {number}
 */
export function getZoomLevel() {
  return controller ? controller.getView().scale : openingZoom;
}

/**
 * The picture's extent in world pixels: the world element is in normal
 * flow, so the picture sets its height and the viewport its width.
 */
function getContentBox() {
  return {
    minX: 0,
    minY: 0,
    maxX: worldEl ? worldEl.offsetWidth || 0 : 0,
    maxY: worldEl ? worldEl.offsetHeight || 0 : 0,
  };
}

/**
 * The home view: the middle of the picture in the middle of the viewport,
 * at the opening zoom. A page with no `data-map-zoom` opens at scale 1,
 * the whole picture. In full screen the picture is narrower or shorter than
 * the viewport (maps-fullscreen.css), so its own size is measured.
 */
function getHomeView() {
  const scale = isFullscreen ? 1 : openingZoom;
  if (!viewportEl) return { x: 0, y: 0, scale };
  const width = worldEl?.offsetWidth || viewportEl.clientWidth;
  const height = worldEl?.offsetHeight || viewportEl.clientHeight;
  return {
    x: (viewportEl.clientWidth - width * scale) / 2,
    y: (viewportEl.clientHeight - height * scale) / 2,
    scale,
  };
}

/**
 * Open at a zoom other than 1.0. The zoom-variant pages open pre-zoomed
 * (`data-map-zoom`) on the middle of the picture, and Back to start
 * returns to that opening view.
 *
 * Call after setupInteractions(): the controller must be mounted.
 *
 * @param {number} zoom - Zoom factor; clamped to the same range as the buttons.
 * @returns {void}
 */
export function setInitialZoom(zoom) {
  if (!Number.isFinite(zoom)) {
    console.warn("maps-interactions: ignoring a non-finite initial zoom", zoom);
    return;
  }
  openingZoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom));
  if (controller) controller.goHome();
}

// ─── Tooltip ───────────────────────────────────────────────────────────────────

let tooltipTimer = null;

/**
 * Show the tooltip for a pin, beside the pointer.
 *
 * @param {PointerEvent} e
 * @param {HTMLElement} pinEl
 */
function showTooltip(e, pinEl) {
  if (!tooltipEl) return;

  const point = eventPoint(e);
  if (!point) return;

  // A pin's label is its record's title (map.model.js). maps-render.js sets
  // these data attributes.
  const { label, location, category, verse } = pinEl.dataset;
  if (!label) {
    hideTooltip();
    return;
  }

  tooltipEl.innerHTML = recordCardHTML({ title: label, location, category, verse });
  tooltipEl.hidden = false;

  // `.map-tooltip` is `position: fixed` (maps-canvas.css) and sits
  // outside `#map-viewport`, so left and top are window coordinates.
  // Measuring from the map container instead puts the tooltip away
  // from its pin whenever the container is offset or the page scrolls.
  const tooltipRect = tooltipEl.getBoundingClientRect();
  const { left, top } = placeTooltip(
    point,
    { width: tooltipRect.width, height: tooltipRect.height },
    { width: window.innerWidth, height: window.innerHeight },
  );

  tooltipEl.style.left = `${left}px`;
  tooltipEl.style.top = `${top}px`;
}

/**
 * Hide the tooltip.
 */
function hideTooltip() {
  if (tooltipTimer) {
    clearTimeout(tooltipTimer);
    tooltipTimer = null;
  }
  if (tooltipEl) {
    tooltipEl.hidden = true;
  }
}

// ─── Teardown ──────────────────────────────────────────────────────────────────

/** @type {Function[]} */
let teardowns = [];

/**
 * Wire all interactions. Called by maps-render.js once the region
 * page DOM exists; the returned teardown removes every listener.
 *
 * @param {HTMLElement} [container] - Defaults to `#map-container`.
 * @returns {Function}
 */
export function setupInteractions(container) {
  mapContainer = container || document.getElementById("map-container");
  viewportEl = document.getElementById("map-viewport");
  pinsLayer = document.getElementById("map-pins");
  tooltipEl = document.getElementById("map-tooltip");
  zoomInBtn = document.getElementById("zoom-in");
  zoomOutBtn = document.getElementById("zoom-out");
  zoomResetBtn = document.getElementById("zoom-reset");

  teardowns = [];

  // ── Pin hover → tooltip ──────────────────────────────────────────────────
  // `pointerover`/`pointerout`, because `mouseenter`/`mouseleave` do not bubble
  // to a delegating root. A mouse only, so a tap opens the record and leaves no
  // tooltip behind.
  if (pinsLayer) {
    // Both events fire again when the pointer moves between a pin's children.
    const crossesPinBoundary = (e, pinEl) => !pinEl.contains(e.relatedTarget);

    teardowns.push(
      delegate(pinsLayer, ".map-pin", "pointerover", (e, pinEl) => {
        if (!isMousePointer(e) || !crossesPinBoundary(e, pinEl)) return;
        tooltipTimer = setTimeout(() => showTooltip(e, pinEl), 200);
      }),
    );

    teardowns.push(
      delegate(pinsLayer, ".map-pin", "pointerout", (e, pinEl) => {
        if (!isMousePointer(e) || !crossesPinBoundary(e, pinEl)) return;
        hideTooltip();
      }),
    );

    // ── Pin click → open the record ────────────────────────────────────────
    teardowns.push(
      delegate(pinsLayer, ".map-pin", "click", (_e, pinEl) => {
        const { href } = pinEl.dataset;
        if (href) window.open(href, "_blank");
      }),
    );
  }

  const layers = [
    ["map-evidence-toggle", "map-pins-off"],
    ["map-sites-toggle", "map-sites-off"],
  ];
  for (const [id, hiddenClass] of layers) {
    const button = document.getElementById(id);
    if (button) {
      teardowns.push(
        setupLayerToggle({ button, hiddenClass, onChange: hideTooltip }),
      );
    } else {
      console.warn(`maps-interactions: no #${id} in the footer`);
    }
  }

  // ── Gesture controller ───────────────────────────────────────────────────
  // The picture and the pins move together in one world element, in
  // normal flow so the picture still sets the viewport height.
  const imageEl = document.getElementById("map-image");
  if (viewportEl && imageEl && pinsLayer) {
    worldEl = viewportEl.querySelector(".map-world");
    if (!worldEl) {
      worldEl = document.createElement("div");
      worldEl.className = "map-world diagram-world";
      viewportEl.appendChild(worldEl);
      worldEl.appendChild(imageEl);
      worldEl.appendChild(pinsLayer);
    }
    // The footer toolbar of the map pages starts hidden, so no button shows
    // on `Map not found`.
    const controlsEl = document.getElementById("diagram-controls");
    if (!controlsEl) {
      console.warn("maps-interactions: no #diagram-controls in the footer");
    }
    // The controller reads this object at every zoom, so full screen raises
    // the limit by changing it.
    const limits = { minScale: ZOOM_MIN, maxScale: ZOOM_MAX };
    controller = mountPanZoom({
      viewport: viewportEl,
      world: worldEl,
      controls: controlsEl,
      getContentBox,
      getHomeView,
      limits,
      onGestureStart: hideTooltip,
      onChange: ({ scale }) => {
        // maps-fullscreen.css cancels the zoom on each pin with this.
        worldEl.style.setProperty("--map-pin-unzoom", String(1 / scale));
      },
    });
    if (controlsEl) controlsEl.hidden = false;
    teardowns.push(() => {
      controller.destroy();
      controller = null;
    });

    const fullscreenBtn = document.getElementById("map-fullscreen-toggle");
    if (fullscreenBtn) {
      // First in the list: leaving full screen needs the live controller.
      teardowns.unshift(
        setupFullscreen({
          button: fullscreenBtn,
          image: imageEl,
          onChange: (active) => {
            hideTooltip();
            isFullscreen = active;
            limits.maxScale = active ? FULLSCREEN_ZOOM_MAX : ZOOM_MAX;
            controller?.goHome();
          },
        }),
      );
    } else {
      console.warn("maps-interactions: no #map-fullscreen-toggle in the footer");
    }
  }

  // ── Print ────────────────────────────────────────────────────────────────
  // Paper gets the whole map. The controller writes the zoom as an inline
  // transform, which no print stylesheet can override without !important.
  let screenTransform = "";
  const onBeforePrint = () => {
    if (!worldEl) return;
    screenTransform = worldEl.style.transform;
    worldEl.style.transform = "";
  };
  // The classes last for one print only, so the other Print button and the
  // browser's own print command still give one A4 page.
  const onAfterPrint = () => {
    if (worldEl) worldEl.style.transform = screenTransform;
    document.body.classList.remove("print-giant", "print-giant-landscape");
  };
  window.addEventListener("beforeprint", onBeforePrint);
  window.addEventListener("afterprint", onAfterPrint);
  teardowns.push(() => {
    window.removeEventListener("beforeprint", onBeforePrint);
    window.removeEventListener("afterprint", onAfterPrint);
  });

  // footer.js binds `print` and ignores `print-giant`, which only map pages
  // have. maps-responsive.css reads the classes and --map-aspect.
  const giantBtn = document.querySelector('[data-action="print-giant"]');
  const onPrintGiant = () => {
    const { naturalWidth, naturalHeight } = imageEl ?? {};
    if (!naturalWidth || !naturalHeight) {
      console.warn("maps-interactions: #map-image not loaded, no giant print");
      showToast("The map is still loading. Please try again.", "error");
      return;
    }
    const aspect = naturalWidth / naturalHeight;
    document.body.style.setProperty("--map-aspect", String(aspect));
    document.body.classList.add("print-giant");
    document.body.classList.toggle("print-giant-landscape", aspect > 1);
    window.print();
  };
  if (giantBtn) {
    giantBtn.addEventListener("click", onPrintGiant);
    teardowns.push(() => giantBtn.removeEventListener("click", onPrintGiant));
  }

  // ── Zoom controls ────────────────────────────────────────────────────────
  // Buttons zoom about the middle of the view; Back to start returns to
  // the opening view. Keys are the controller's, while the focus is in
  // the diagram.
  const onZoomIn = () => {
    if (controller) controller.zoomBy(ZOOM_FACTOR);
  };
  const onZoomOut = () => {
    if (controller) controller.zoomBy(1 / ZOOM_FACTOR);
  };
  const onZoomReset = () => {
    if (controller) controller.goHome();
  };
  if (zoomInBtn) {
    zoomInBtn.addEventListener("click", onZoomIn);
    teardowns.push(() => zoomInBtn.removeEventListener("click", onZoomIn));
  }
  if (zoomOutBtn) {
    zoomOutBtn.addEventListener("click", onZoomOut);
    teardowns.push(() => zoomOutBtn.removeEventListener("click", onZoomOut));
  }
  if (zoomResetBtn) {
    zoomResetBtn.addEventListener("click", onZoomReset);
    teardowns.push(() => zoomResetBtn.removeEventListener("click", onZoomReset));
  }

  return () => {
    for (const teardown of teardowns) {
      teardown();
    }
    teardowns = [];
  };
}
