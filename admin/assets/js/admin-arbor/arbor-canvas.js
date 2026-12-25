/**
 * Admin arbor canvas module.
 *
 * Draws the arbor SVG with its own zoom and pan, and the pure helpers that
 * convert between screen and diagram coordinates. admin/diagrams/arbor.html
 * calls init and wires zoomIn and zoomOut to its buttons; the other
 * admin-arbor modules draw into getTransformGroup().
 *
 * The maths helpers are DOM-free so that admin/tests/admin-arbor.test.js can
 * run them without a browser.
 *
 * admin-canvas-zoom.js is a second zoom and pan, used by the Timeline Editor.
 * Check a zoom or pan bug fixed in one file against the other.
 *
 * @module admin-arbor/arbor-canvas
 */

window.AdminArborCanvas = {};

(function () {
  const Canvas = window.AdminArborCanvas;

  /* ── State ─────────────────────────────────────────────────────────────────── */

  /** @type {SVGSVGElement|null} */
  let svg = null;

  /** @type {SVGGElement|null} */
  let transformGroup = null;

  /** @type {{ x: number, y: number, scale: number }} */
  let transform = { x: 0, y: 0, scale: 1 };

  /** Minimum and maximum zoom levels. */
  const MIN_SCALE = 0.05;
  const MAX_SCALE = 1.0;

  /** @type {boolean} */
  let panning = false;

  /** @type {{ startX: number, startY: number, origX: number, origY: number }|null} */
  let panState = null;

  /* ── Initialisation ────────────────────────────────────────────────────────── */

  /**
   * Create the SVG canvas inside a container element and wire zoom/pan events.
   * Call once on page load.
   *
   * @param {HTMLElement} container  - the DOM element that will hold the SVG
   */
  Canvas.init = function (container) {
    if (!container) return;

    var ns = "http://www.w3.org/2000/svg";
    svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "admin-arbor-svg");
    svg.setAttribute("width", "100%");
    svg.setAttribute("height", "100%");
    svg.style.overflow = "hidden";

    transformGroup = document.createElementNS(ns, "g");
    transformGroup.setAttribute("class", "admin-arbor-transform-group");
    svg.appendChild(transformGroup);

    svg.addEventListener("wheel", Canvas.onWheel, { passive: false });

    svg.addEventListener("mousedown", Canvas.onSvgMouseDown);
    document.addEventListener("mousemove", Canvas.onSvgMouseMove);
    document.addEventListener("mouseup", Canvas.onSvgMouseUp);

    container.appendChild(svg);
    Canvas.applyTransform();
  };

  /**
   * Return the <g> element that contains all rendered nodes and edges.
   * Other modules append their DOM to this group so zoom/pan applies to everything.
   *
   * @returns {SVGGElement|null}
   */
  Canvas.getTransformGroup = function () {
    return transformGroup;
  };

  /**
   * Return the current transform state.
   *
   * @returns {{ x: number, y: number, scale: number }}
   */
  Canvas.getTransform = function () {
    return { x: transform.x, y: transform.y, scale: transform.scale };
  };

  /* ── Rendering helpers ─────────────────────────────────────────────────────── */

  /**
   * Create an SVG circle element for an arbor node.
   *
   * @param {number} cx    - diagram-space x
   * @param {number} cy    - diagram-space y
   * @param {number} r     - radius
   * @param {string} className
   * @returns {SVGCircleElement}
   */
  Canvas.createNodeCircle = function (cx, cy, r, className) {
    var ns = "http://www.w3.org/2000/svg";
    var circle = document.createElementNS(ns, "circle");
    circle.setAttribute("cx", String(cx));
    circle.setAttribute("cy", String(cy));
    circle.setAttribute("r", String(r));
    circle.setAttribute("class", className || "admin-arbor-node");
    return circle;
  };

  /**
   * Create an SVG text element for a node label.
   *
   * @param {number} x
   * @param {number} y
   * @param {string} text
   * @param {string} className
   * @returns {SVGTextElement}
   */
  Canvas.createNodeLabel = function (x, y, text, className) {
    var ns = "http://www.w3.org/2000/svg";
    var textEl = document.createElementNS(ns, "text");
    textEl.setAttribute("x", String(x));
    textEl.setAttribute("y", String(y));
    textEl.setAttribute("text-anchor", "middle");
    textEl.setAttribute("class", className || "admin-arbor-node-label");
    textEl.textContent = text;
    return textEl;
  };

  /**
   * Create an SVG line element for an arbor edge.
   *
   * @param {number} x1  - source node diagram-space x
   * @param {number} y1  - source node diagram-space y
   * @param {number} x2  - target node diagram-space x
   * @param {number} y2  - target node diagram-space y
   * @param {string} className
   * @returns {SVGLineElement}
   */
  Canvas.createEdgeLine = function (x1, y1, x2, y2, className) {
    var ns = "http://www.w3.org/2000/svg";
    var line = document.createElementNS(ns, "line");
    line.setAttribute("x1", String(x1));
    line.setAttribute("y1", String(y1));
    line.setAttribute("x2", String(x2));
    line.setAttribute("y2", String(y2));
    line.setAttribute("class", className || "admin-arbor-edge");
    return line;
  };

  /* ── Pure coordinate helpers ───────────────────────────────────────────────── */

  /**
   * Convert a screen (client) coordinate relative to the SVG element into
   * diagram-space coordinates, accounting for the current pan/zoom transform.
   *
   * @param {number} screenX  - mouse clientX relative to SVG
   * @param {number} screenY  - mouse clientY relative to SVG
   * @param {{ x: number, y: number, scale: number }} tx  - current transform
   * @returns {{ x: number, y: number }}
   */
  Canvas.screenToDiagram = function (screenX, screenY, tx) {
    if (!tx || tx.scale === 0) return { x: screenX, y: screenY };
    return {
      x: (screenX - tx.x) / tx.scale,
      y: (screenY - tx.y) / tx.scale,
    };
  };

  /**
   * Convert a diagram-space coordinate to a screen coordinate within the SVG,
   * accounting for the current pan/zoom transform.
   *
   * @param {number} diagX
   * @param {number} diagY
   * @param {{ x: number, y: number, scale: number }} tx
   * @returns {{ x: number, y: number }}
   */
  Canvas.diagramToScreen = function (diagX, diagY, tx) {
    if (!tx) return { x: diagX, y: diagY };
    return {
      x: diagX * tx.scale + tx.x,
      y: diagY * tx.scale + tx.y,
    };
  };

  /**
   * Convert client coordinates to diagram-space, handling SVG offset internally.
   * Queries the SVG element's bounding rect and applies the transform.
   *
   * @param {number} clientX
   * @param {number} clientY
   * @param {{ x: number, y: number, scale: number }} tx
   * @returns {{ x: number, y: number }}
   */
  Canvas.clientToDiagram = function (clientX, clientY, tx) {
    if (!svg) return { x: clientX, y: clientY };
    const svgRect = svg.getBoundingClientRect();
    const screenX = clientX - svgRect.left;
    const screenY = clientY - svgRect.top;
    return Canvas.screenToDiagram(screenX, screenY, tx);
  };

  /* ── Zoom / Pan ────────────────────────────────────────────────────────────── */

  /**
   * Set the scale and keep the diagram point under (screenX, screenY) still.
   * A change of scale alone moves the view away from what the editor sees.
   *
   * @param {number} screenX
   * @param {number} screenY
   * @param {number} scale
   */
  const zoomAbout = function (screenX, screenY, scale) {
    const newScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));
    const diag = Canvas.screenToDiagram(screenX, screenY, transform);
    transform.x = screenX - diag.x * newScale;
    transform.y = screenY - diag.y * newScale;
    transform.scale = newScale;
    Canvas.applyTransform();
  };

  const zoomAboutCentre = function (factor) {
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    zoomAbout(rect.width / 2, rect.height / 2, transform.scale * factor);
  };

  /**
   * Zoom in one step about the centre of the canvas.
   */
  Canvas.zoomIn = function () {
    zoomAboutCentre(1.25);
  };

  /**
   * Zoom out one step about the centre of the canvas.
   */
  Canvas.zoomOut = function () {
    zoomAboutCentre(1 / 1.25);
  };

  /**
   * Handle mouse wheel for zoom, about the cursor.
   *
   * @param {WheelEvent} e
   */
  Canvas.onWheel = function (e) {
    e.preventDefault();
    const rect = svg.getBoundingClientRect();
    zoomAbout(
      e.clientX - rect.left,
      e.clientY - rect.top,
      transform.scale * (e.deltaY < 0 ? 1.1 : 0.9),
    );
  };

  /* ── Pan ───────────────────────────────────────────────────────────────────── */

  /**
   * Mouse-down on SVG background begins panning.
   *
   * @param {MouseEvent} e
   */
  Canvas.onSvgMouseDown = function (e) {
    // A node or edge takes its own drag (arbor-nodes.js, arbor-pen.js).
    if (e.target !== svg && e.target !== transformGroup) return;

    panning = true;
    panState = {
      startX: e.clientX,
      startY: e.clientY,
      origX: transform.x,
      origY: transform.y,
    };
  };

  /**
   * Mouse-move while panning.
   *
   * @param {MouseEvent} e
   */
  Canvas.onSvgMouseMove = function (e) {
    if (!panning || !panState) return;
    transform.x = panState.origX + (e.clientX - panState.startX);
    transform.y = panState.origY + (e.clientY - panState.startY);
    Canvas.applyTransform();
  };

  /**
   * Mouse-up ends panning.
   */
  Canvas.onSvgMouseUp = function () {
    panning = false;
    panState = null;
  };

  /* ── Internal ──────────────────────────────────────────────────────────────── */

  /**
   * Apply the current transform to the inner <g> element.
   */
  Canvas.applyTransform = function () {
    if (!transformGroup) return;
    var t =
      "translate(" +
      transform.x +
      ", " +
      transform.y +
      ") scale(" +
      transform.scale +
      ")";
    transformGroup.setAttribute("transform", t);
  };
})();
