/**
 * Admin timeline transform maths.
 *
 * Pan and bounds maths for era jumps, kept in step by hand with
 * frontend/assets/js/timeline/timeline-transform.js: the admin scripts are
 * classic scripts and cannot import the ES module, and neither file reads the
 * other. A change to one needs the same change in the other, or an era centres
 * differently in the editor than on the public page. This copy reads
 * `window.AdminTimelineGeometry` and reads the period layout from
 * `window.AdminTimelineAxis` (timeline-axis.js), where the public functions
 * take it as an argument.
 *
 * Called by timeline-nav.js. timeline-zoom.js clamps the move it makes.
 *
 * Coordinate model (matching diagram-gestures/pan-zoom.js):
 *   - transform-origin: 0 0 on .admin-timeline-world
 *   - A world point (wx, wy) maps to viewport coordinates as:
 *       vx = panX + wx * scale
 *       vy = panY + wy * scale
 *   - To centre world point (wx, wy) at viewport centre (vw/2, vh/2):
 *       panX = vw/2 - wx * scale
 *       panY = vh/2 - wy * scale
 *
 * @module admin-timeline/timeline-transform
 */

window.AdminTimelineTransform = {};

(function () {
  var Transform = window.AdminTimelineTransform;
  var Geom = window.AdminTimelineGeometry;

  /**
   * Return the world-pixel bounding box for an era.
   *
   * Bounds run from the left edge of the era's first period to the right edge of
   * its last. "All" / "all" returns the bounds of the whole timeline.
   *
   * @param {string} eraKey
   * @returns {{ minX: number, maxX: number, minY: number, maxY: number }|null}
   */
  Transform.getEraWorldBounds = function (eraKey) {
    if (!Geom || !Geom.ERA_BOUNDARIES || !window.AdminTimelineAxis) {
      console.warn("AdminTimelineTransform: AdminTimelineGeometry or AdminTimelineAxis not ready");
      return null;
    }

    var layout = window.AdminTimelineAxis.getPeriodLayout();

    if (eraKey === "all" || eraKey === "All") {
      return { minX: 0, maxX: layout.total, minY: 0, maxY: 0 };
    }

    var bounds = Geom.ERA_BOUNDARIES[eraKey];
    if (!bounds) {
      console.warn(
        "AdminTimelineTransform: getEraWorldBounds — unrecognised era key",
        { eraKey: eraKey },
      );
      return null;
    }

    return {
      minX: layout.starts[bounds.start],
      maxX: layout.starts[bounds.end] + layout.widths[bounds.end],
      minY: 0,
      maxY: 0,
    };
  };

  /**
   * Compute the pan offset needed to centre an era in the viewport at the
   * given zoom scale.
   *
   * @param {string}  eraKey
   * @param {number}  viewportWidth
   * @param {number}  [scale=1.0]
   * @returns {{ panX: number, panY: number }|null}
   */
  Transform.computePanForEra = function (eraKey, viewportWidth, scale) {
    if (scale == null) scale = 1.0;

    var bounds = Transform.getEraWorldBounds(eraKey);
    if (!bounds) return null;

    var eraCentreX = (bounds.minX + bounds.maxX) / 2;
    return {
      panX: viewportWidth / 2 - eraCentreX * scale,
      // 0 because the world has no vertical era bounds: the dots sit around a
      // fixed spine. The public timeline-transform.js returns the same 0.
      panY: 0,
    };
  };
})();
