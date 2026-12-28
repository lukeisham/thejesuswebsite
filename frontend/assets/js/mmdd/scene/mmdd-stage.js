/**
 * The one diagram view that the public page and the MMDD Editor both show. It
 * builds the layers inside a box and joins the world, the journey, the camera,
 * the renderers and the controls. The callers give the loader, mountPanZoom and
 * what an arrival means to them.
 *
 * The box takes `.diagram-viewport`. mountPanZoom moves an empty
 * `.diagram-world` there, and its view drives the camera, so this view drags,
 * pinches and keys like the other diagrams.
 *
 * @module mmdd/scene/mmdd-stage
 */

import { TILE, project } from "./mmdd-projection.js";
import { createArtworkRenderer } from "./mmdd-render-artwork.js";
import { createRecordRenderer } from "./mmdd-render-records.js";
import { createFlowRenderer, segmentPath } from "./mmdd-flow.js";
import { createJourney } from "./mmdd-journey.js";
import { createWorld } from "./mmdd-world.js";
import { createCamera } from "./mmdd-camera.js";
import { createControls } from "./mmdd-controls.js";

const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * @param {Object} options
 * @param {HTMLElement} options.viewport - The diagram box.
 * @param {{list: HTMLElement, back: HTMLButtonElement, next: HTMLButtonElement, zoom?: HTMLElement}} options.controls
 * @param {object} options.loader - See mmdd-world.js.
 * @param {Function} options.mountPanZoom - From diagram-gestures/pan-zoom.js.
 * @param {(record: object, by: "start"|"step"|"back") => void} [options.onArrive]
 * @param {(error: Error) => void} options.onError - A diagram did not load.
 * @param {(button: HTMLElement, record: () => object) => void} [options.decorate] - See mmdd-render-records.js.
 * @param {() => void} [options.requestBack] - Takes over the Back button and `[`,
 *   so that the public page can go back through the browser's history.
 * @returns {object} See the methods below.
 */
export function createStage({ viewport, controls, loader, mountPanZoom, onArrive, onError, decorate, requestBack }) {
  const doc = viewport.ownerDocument;
  const svgLayer = (name) => {
    const svg = doc.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", `mmdd-layer mmdd-layer--${name}`);
    svg.setAttribute("aria-hidden", "true");
    return svg;
  };
  const panWorld = doc.createElement("div");
  panWorld.className = "diagram-world";
  const artworkSvg = svgLayer("artwork");
  const flowSvg = svgLayer("flow");
  const leaderSvg = svgLayer("leaders");
  const cardLayer = doc.createElement("div");
  cardLayer.className = "mmdd-layer mmdd-layer--cards";
  viewport.replaceChildren(panWorld, artworkSvg, flowSvg, leaderSvg, cardLayer);

  const world = createWorld(loader);
  const journey = createJourney();
  const artwork = createArtworkRenderer(artworkSvg, doc);
  const flow = createFlowRenderer(flowSvg, doc);
  const cards = createRecordRenderer({
    layer: cardLayer,
    leaders: leaderSvg,
    onActivate: (record) => go(record.id, record.subfield),
    decorate,
    doc,
  });
  const motion = doc.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)");
  const isStill = () => Boolean(motion?.matches);
  /** --duration-mmdd-flight in milliseconds; undefined leaves the camera's own. */
  const flightTime = () =>
    parseFloat(doc.defaultView?.getComputedStyle(viewport).getPropertyValue("--duration-mmdd-flight")) || undefined;

  let focus = 0;
  /** The diagram that the current record is shown in. */
  let home = null;
  let moving = null;
  let frozen = false;
  let panZoom = null;
  let drawnDiagrams = new Map();

  const size = () => ({ width: viewport.clientWidth, height: viewport.clientHeight });
  const camera = () => ({ ...panZoom.getView(), focus });

  /** The point of the world that is in the middle of the box. */
  const middle = () => {
    const { x, y, scale } = panZoom.getView();
    return { x: (size().width / 2 - x) / scale, y: (size().height / 2 - y) / scale };
  };

  /** Where each record of the line is drawn, or null when it cannot be placed. */
  function screenPoint(id) {
    const record = world.locate(id, home);
    if (!record) return null;
    return cards.positionOf(record.key) ?? project(record.point, camera(), size());
  }

  function drawLine() {
    const walked = journey.walked();
    const points = walked.map(screenPoint);
    const segments = [];
    for (let i = 1; i < walked.length; i += 1) {
      const link = journey.linkBetween(walked[i - 1], walked[i]);
      let four = [points[i - 2] ?? points[i - 1], points[i - 1], points[i], points[i + 1] ?? points[i]];
      if (!four[1] || !four[2]) continue;
      // Drawn from parent to child, so the dashes run that way even on a step back up.
      if (link?.source_id === walked[i]) four = four.reverse();
      segments.push({ name: `walked-${i}`, d: segmentPath(...four), type: link?.relationship_type, ahead: false });
    }
    const from = points.at(-1);
    for (const choice of journey.choices()) {
      const to = screenPoint(choice.id);
      if (from && to) {
        segments.push({ name: `ahead-${choice.id}`, d: segmentPath(from, from, to, to), type: choice.type, ahead: true });
      }
    }
    flow.update(segments);
  }

  function draw() {
    if (!panZoom) return;
    const view = camera();
    artwork.update(view, size());
    cards.update(world.records(), view, size(), { current: journey.current(), visited: journey.visited() });
    drawLine();
    if (isStill() || frozen) {
      cards.settle();
      drawLine();
    } else if (moving === null) {
      moving = requestAnimationFrame(animate);
    }
  }

  function animate() {
    const more = !frozen && cards.tick();
    drawLine();
    moving = more ? requestAnimationFrame(animate) : null;
  }

  /** Draw new diagrams and drop the ones that the world dropped. */
  function syncDiagrams() {
    const loaded = world.loaded();
    for (const key of drawnDiagrams.keys()) {
      if (!loaded.has(key)) artwork.remove(key);
    }
    for (const [key, diagram] of loaded) {
      if (drawnDiagrams.get(key) !== diagram) artwork.draw(key, diagram.artwork, diagram.subfield);
    }
    drawnDiagrams = loaded;
    journey.addLinks(world.links());
  }

  const titleOf = (id) => world.locate(id, home)?.title ?? null;
  const renderControls = () => travel.render(journey, titleOf);

  /** Load around a point, then redraw. */
  async function settleAt(point) {
    try {
      if (await world.focus(point)) {
        syncDiagrams();
        renderControls();
        draw();
      }
    } catch (error) {
      onError(error);
    }
  }

  async function arrive(record, by) {
    home = record.subfield;
    await settleAt(record.point);
    renderControls();
    onArrive?.(world.locate(record.id, home) ?? record, by);
    await fly.flyTo(record.point);
    await settleAt(middle());
    draw();
  }

  /** Step to a record that the loaded diagrams know. */
  async function go(id, preferred = home, by = "step") {
    const record = world.locate(id, preferred);
    if (!record) {
      console.warn("mmdd stage: no place for record", id);
      return;
    }
    if (by === "start") journey.start(id);
    else journey.go(id);
    await arrive(record, by);
  }

  async function back() {
    const id = journey.back();
    if (id === null) return;
    const record = world.locate(id, home);
    if (record) await arrive(record, "back");
  }

  const travel = createControls({
    list: controls.list,
    back: controls.back,
    next: controls.next,
    keyTargets: [viewport, controls.list, controls.back, controls.next],
    onGo: (id) => go(id),
    onBack: () => (requestBack ?? back)(),
    doc,
  });

  panZoom = mountPanZoom({
    viewport,
    world: panWorld,
    controls: controls.zoom,
    getContentBox: () => world.bounds(),
    getHomeView: () => {
      const record = journey.current() === null ? null : world.locate(journey.current(), home);
      const bounds = world.bounds();
      const point = record?.point ?? { x: bounds.minX + TILE / 2, y: bounds.minY + TILE / 2 };
      const scale = Math.max(0.35, Math.min(1, Math.min(size().width, size().height) / TILE));
      return { x: size().width / 2 - point.x * scale, y: size().height / 2 - point.y * scale, scale };
    },
    limits: { minScale: 0.2, maxScale: 3 },
    onChange: draw,
  });

  const fly = createCamera({
    getView: () => panZoom.getView(),
    setView: (view) => panZoom.setView(view),
    getSize: size,
    getFocus: () => focus,
    setFocus: (value) => (focus = value),
    isStill,
    duration: flightTime(),
  });

  // A drag or wheel ends a flight, and may bring other diagrams near.
  let idle = null;
  const onMoved = () => {
    clearTimeout(idle);
    idle = setTimeout(() => settleAt(middle()), 200);
  };
  for (const type of ["pointerdown", "wheel"]) viewport.addEventListener(type, () => fly.stop(), { passive: true });
  for (const type of ["pointerup", "wheel", "keyup"]) viewport.addEventListener(type, onMoved, { passive: true });

  return {
    /**
     * Read the list of diagrams and open one.
     *
     * @param {{recordId?: ?number, subfield?: ?string}} [at]
     * @returns {Promise<boolean>} False when there is no record to show.
     */
    async open({ recordId = null, subfield = null } = {}) {
      await world.init();
      const key = subfield ?? world.subfields()[0]?.key;
      if (!key) return false;
      home = key;
      await world.ensure(key);
      syncDiagrams();
      const first = recordId === null ? world.records().find((r) => r.subfield === key) : world.locate(recordId, key);
      panZoom.goHome();
      if (!first) {
        const origin = world.subfields().find((s) => s.key === key);
        focus = origin?.z ?? 0;
        draw();
        renderControls();
        return false;
      }
      focus = first.point.z;
      await go(first.id, key, "start");
      return true;
    },
    go,
    back,
    /** @param {number} factor */
    zoomBy: (factor) => panZoom.zoomBy(factor),
    goHome: () => panZoom.goHome(),
    /** Stop timers and listeners, when the caller replaces the view. */
    destroy() {
      clearTimeout(idle);
      if (moving !== null) cancelAnimationFrame(moving);
      fly.stop();
      panZoom.destroy();
    },
    /** Read the current diagrams again, keeping the view and the journey. */
    async reload() {
      world.reset();
      drawnDiagrams = new Map();
      for (const key of [home].filter(Boolean)) await world.ensure(key);
      await world.focus(middle());
      for (const subfield of world.subfields()) artwork.remove(subfield.key);
      syncDiagrams();
      renderControls();
      draw();
    },
    /** @param {boolean} value - Hold everything still, for print. */
    freeze(value) {
      frozen = value;
      fly.stop();
      draw();
    },
    /** @returns {{x: number, y: number, scale: number, focus: number}} */
    camera,
    journey,
    world,
  };
}
