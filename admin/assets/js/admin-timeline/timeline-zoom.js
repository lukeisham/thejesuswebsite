/**
 * Admin timeline zoom module.
 *
 * Mounts the pan and zoom controller that the public diagrams use
 * (diagram-gestures/pan-zoom.js, through `window.AdminTimelinePanZoom`) on
 * `#timeline-canvas`, so the editor drags, pinches, wheels and keys as the
 * public timeline does (setup/ARCHITECTURE/diagram-gestures.md row 1). The
 * canvas carries `.diagram-viewport` and the world `.diagram-world`. The content
 * box and the zoom anchor match frontend timeline-zoom.js. Positions are world
 * coordinates on the period layout of timeline-axis.js; zoom is only the
 * transform. timeline-node-drag.js stops the press on a dot, so a dot drag does
 * not also pan.
 *
 * Two things follow the transform:
 * - Line thickness. The spine and the era dividers sit inside the world, so
 *   `scale()` would thicken them. The `onChange` callback publishes the live
 *   scale as `--timeline-zoom-scale` on the world element, and
 *   admin/assets/css/admin-diagrams/timeline-canvas.css divides the spine's
 *   declared height and the era dividers' declared width by it. Renaming the
 *   property in one file breaks the other.
 * - The era heading band and the period strip. They sit in the canvas, outside
 *   the world. `Zoom.onTransformChange` lets timeline-events.js keep them in step.
 *
 * Read by timeline-events.js, timeline-nav.js, timeline-node-drag.js and
 * timeline-era-filter.js. `Zoom.init` is called by the inline script in
 * admin/diagrams/timeline.html, after timeline-axis.js has built the world.
 * Needs `AdminTimelinePanZoom`, `AdminTimelineGeometry` and `AdminTimelineAxis`
 * (the world width).
 *
 * @module admin-timeline/timeline-zoom
 */

window.AdminTimelineZoom = {};

(function () {
  var Zoom = window.AdminTimelineZoom;

  var LIMITS = { minScale: 0.3, maxScale: 3.0 };
  var STEP = 1.25;

  /** @type {Object|null} The mountPanZoom controller. */
  var controller = null;

  /** @type {{x: number, y: number, scale: number}} */
  var view = { x: 0, y: 0, scale: 1 };

  /** @type {Array<function({panX: number, panY: number, scale: number}): void>} */
  var transformListeners = [];

  /**
   * Register a callback that runs after every zoom or pan.
   *
   * @param {function({panX: number, panY: number, scale: number}): void} listener
   * @returns {void}
   */
  Zoom.onTransformChange = function (listener) {
    transformListeners.push(listener);
  };

  /**
   * Mount the controller on the canvas and wire the three toolbar buttons.
   *
   * @param {HTMLElement} viewportEl - the canvas viewport container
   * @returns {void}
   */
  Zoom.init = function (viewportEl) {
    if (!viewportEl) {
      console.warn("AdminTimelineZoom.init: viewport element not provided");
      return;
    }

    var worldEl = viewportEl.querySelector(".admin-timeline-world");
    if (!worldEl) {
      console.warn("AdminTimelineZoom.init: .admin-timeline-world not found in viewport");
      return;
    }

    /** The bottom of the period strip, which a zoom keeps still; null before it is drawn. */
    function zoomAnchorY() {
      var band = viewportEl.querySelector(".admin-timeline-period-band");
      return band ? band.offsetTop + band.offsetHeight - worldEl.offsetTop : null;
    }

    function contentBox(scale) {
      var top = worldEl.offsetTop || 0;
      var left = worldEl.offsetLeft || 0;
      var anchor = zoomAnchorY();
      var height = viewportEl.clientHeight || 0;
      return {
        minX: -left,
        minY: -top,
        maxX: window.AdminTimelineAxis.totalWidth() - left,
        maxY: Math.max(height - top, (height / 2 - (anchor === null ? 0 : anchor)) / scale),
      };
    }

    controller = window.AdminTimelinePanZoom.mountPanZoom({
      viewport: viewportEl,
      world: worldEl,
      controls: document.getElementById("admin-timeline-controls"),
      getContentBox: contentBox,
      getZoomAnchorY: zoomAnchorY,
      limits: LIMITS,
      onChange: function (next) {
        view = next;
        worldEl.style.setProperty("--timeline-zoom-scale", String(next.scale));
        for (var i = 0; i < transformListeners.length; i++) {
          transformListeners[i]({ panX: next.x, panY: next.y, scale: next.scale });
        }
      },
    });

    var buttons = {
      "timeline-zoom-in": function () { controller.zoomBy(STEP); },
      "timeline-zoom-out": function () { controller.zoomBy(1 / STEP); },
      "timeline-zoom-home": function () { controller.goHome(); },
    };
    Object.keys(buttons).forEach(function (id) {
      var button = document.getElementById(id);
      if (button) button.addEventListener("click", buttons[id]);
    });
  };

  /**
   * The current zoom scale; 1 before `init`, so a caller that runs earlier lays
   * out at scale 1.
   *
   * @returns {number}
   */
  Zoom.getScale = function () {
    return view.scale;
  };

  /**
   * The current pan offset; {x:0, y:0} before `init`.
   *
   * @returns {{ x: number, y: number }}
   */
  Zoom.getPan = function () {
    return { x: view.x, y: view.y };
  };

  /**
   * Return the effective px-per-period at the current zoom scale:
   * `BASE_PX_PER_PERIOD` times the scale. The density tiers in
   * cluster-logic/cluster-density.js compare against it.
   *
   * @returns {number}
   */
  Zoom.effectivePxPerPeriod = function () {
    return window.AdminTimelineGeometry.BASE_PX_PER_PERIOD * Zoom.getScale();
  };

  /**
   * Move the view, for chip-jump navigation (timeline-nav.js) to centre an era.
   * The controller clamps it like every other move.
   *
   * @param {number} panX
   * @param {number} panY
   * @param {number} scale
   * @returns {void}
   */
  Zoom.setTransform = function (panX, panY, scale) {
    if (!controller) {
      console.warn("AdminTimelineZoom.setTransform: zoom not initialised");
      return;
    }
    controller.setView({ x: panX, y: panY, scale: scale });
  };
})();
