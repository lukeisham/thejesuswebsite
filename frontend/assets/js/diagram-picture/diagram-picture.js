/**
 * Pan and zoom for a diagram drawn as one picture, such as the Jerusalem
 * diagram on frontend/evidence/jerusalem-diagram.html.
 *
 * The picture moves only through `mountPanZoom` (diagram-gestures.md row 1);
 * the page supplies the `.diagram-viewport` box, the `.diagram-world` holding
 * the <img>, and the footer zoom toolbar `#diagram-controls`. The picture is
 * in normal flow at full width, so at scale 1 it fills the box and sets its
 * height; that is the home view Back to start returns to.
 *
 * @module diagram-picture/diagram-picture
 */
import { mountPanZoom } from "../diagram-gestures/pan-zoom.js";

const ZOOM_MIN = 1.0;
const ZOOM_MAX = 6.0;
const ZOOM_FACTOR = 1.25;

function mountDiagramPicture() {
  const viewport = document.getElementById("diagram-picture-viewport");
  const world = document.getElementById("diagram-picture-world");
  const controls = document.getElementById("diagram-controls");
  if (!viewport || !world) return;

  const controller = mountPanZoom({
    viewport,
    world,
    controls,
    getContentBox: () => ({ minX: 0, minY: 0, maxX: world.offsetWidth, maxY: world.offsetHeight }),
    getHomeView: () => ({ x: 0, y: 0, scale: 1 }),
    limits: { minScale: ZOOM_MIN, maxScale: ZOOM_MAX },
  });

  document.getElementById("zoom-in")?.addEventListener("click", () => controller.zoomBy(ZOOM_FACTOR));
  document.getElementById("zoom-out")?.addEventListener("click", () => controller.zoomBy(1 / ZOOM_FACTOR));
  document.getElementById("zoom-reset")?.addEventListener("click", () => controller.goHome());
  if (controls) controls.hidden = false;

  // The box is as tall as the picture, so a resize changes the content box.
  window.addEventListener("resize", () => controller.refresh());
}

mountDiagramPicture();
