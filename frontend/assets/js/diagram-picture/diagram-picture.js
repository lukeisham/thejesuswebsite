/**
 * The diagram picture pages. It gives each one pan, zoom and full screen, and
 * gives a data diagram (an inline SVG with `data-diagram-slug`, on
 * frontend/evidence/dating-diagram.html, birth-diagram.html and
 * death-diagram.html) its layers, labels, saved parts, highlight
 * sequence, record links, marker selection, year columns, impact light and copy buttons, and gives a visual diagram (with `data-diagram-views`, on
 * frontend/evidence/jerusalem-diagram.html) its views, labels and copy button.
 *
 * The picture moves only through `mountPanZoom` (diagram-gestures.md row 1);
 * the page supplies the `.diagram-viewport` box, the `.diagram-world` holding
 * the <img> or <svg>, and the footer zoom toolbar `#diagram-controls`. The picture is
 * in normal flow at full width, so at scale 1 it fills the box and sets its
 * height; that is the home view Back to start returns to. In full screen
 * (diagram-picture-fullscreen.js) the picture is narrower or shorter than the
 * box, so the home view centres it.
 *
 * @module diagram-picture/diagram-picture
 */
import { mountPanZoom } from "../diagram-gestures/pan-zoom.js";
import { setupDiagramFullscreen } from "./diagram-picture-fullscreen.js";
import { setupLayerSwitch } from "./diagram-layers.js";
import { setupDiagramLabels } from "./diagram-tooltip.js";
import { showSavedDiagram } from "./diagram-parts.js";
import { setupDiagramCopy } from "./diagram-copy-image.js";
import { setupDiagramViews } from "./diagram-views.js";
import { setupImpact } from "./diagram-impact.js";
import { setupSelect } from "./diagram-select.js";
import { diagramText } from "./diagram-copy-text.js";

const ZOOM_MIN = 1.0;
const ZOOM_MAX = 6.0;
const ZOOM_FACTOR = 1.25;

function mountVisualDiagram(svg) {
  const tools = document.getElementById("diagram-tools");
  const key = document.querySelector(".diagram-picture-key");
  if (!tools || !key) {
    console.warn("diagram-picture: a visual diagram needs #diagram-tools and .diagram-picture-key");
    return;
  }
  setupLayerSwitch(tools, svg);
  setupDiagramViews(tools, svg, key);
  setupDiagramCopy(tools, svg, tools.querySelector('[role="status"]'));
  tools.hidden = false;
}

// The layer and copy bar is optional: a page that shows only its drawing has none.
function mountDataDiagram(svg) {
  const tools = document.getElementById("diagram-tools");
  const key = document.querySelector(".diagram-picture-key");
  if (!key) {
    console.warn("diagram-picture: a data diagram needs .diagram-picture-key");
    return;
  }
  // With no bar, the load state has nowhere to show, so it goes to a detached node.
  const status = tools?.querySelector('[role="status"]') ?? document.createElement("span");
  if (tools) setupLayerSwitch(tools, svg);
  setupDiagramLabels(svg, key);
  setupSelect(svg);
  setupImpact(svg);
  if (tools) {
    setupDiagramCopy(tools, svg, status);
    tools.hidden = false;
  }
  showSavedDiagram(svg, key, status);
}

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
    getHomeView: () => ({
      x: (viewport.clientWidth - world.offsetWidth) / 2,
      y: (viewport.clientHeight - world.offsetHeight) / 2,
      scale: 1,
    }),
    limits: { minScale: ZOOM_MIN, maxScale: ZOOM_MAX },
  });

  document.getElementById("zoom-in")?.addEventListener("click", () => controller.zoomBy(ZOOM_FACTOR));
  document.getElementById("zoom-out")?.addEventListener("click", () => controller.zoomBy(1 / ZOOM_FACTOR));
  document.getElementById("zoom-reset")?.addEventListener("click", () => controller.goHome());
  if (controls) controls.hidden = false;

  // Before the full-screen set-up: see diagram-tooltip.js.
  const svg = world.querySelector("svg[data-diagram-slug]");
  if (svg) mountDataDiagram(svg);
  const views = world.querySelector("svg[data-diagram-views]");
  if (views) mountVisualDiagram(views);

  const fullscreenButton = document.getElementById("diagram-fullscreen-toggle");
  const image = world.querySelector("img, svg");
  if (fullscreenButton && image) {
    setupDiagramFullscreen({
      button: fullscreenButton,
      image,
      onChange: () => {
        controller.refresh();
        controller.goHome();
      },
    });
  }

  // Paper shows the whole drawing. The transform is cleared directly because
  // goHome writes on the next animation frame, which print does not wait for.
  window.addEventListener("beforeprint", () => {
    world.style.transform = "";
  });
  window.addEventListener("afterprint", () => controller.refresh());

  // footer.js asks with this event what "Copy page contents" gives.
  document.addEventListener("copy:prepare", (event) => event.detail.supply(diagramText(document, location.href)));

  // The box is as tall as the picture, so a resize changes the content box.
  window.addEventListener("resize", () => controller.refresh());
}

mountDiagramPicture();
