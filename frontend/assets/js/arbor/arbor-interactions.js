/**
 * Arbor interactions module.
 *
 * Handles node hover → tooltip and node click → navigation. Drag, pinch,
 * wheel and keys belong to the shared gesture controller
 * (diagram-gestures/pan-zoom.js), mounted here on the canvas; the zoom
 * buttons call it, and a press on a node can become a drag while a press
 * under the threshold stays a click. Uses event delegation (JS-6).
 *
 * @module arbor/arbor-interactions
 */

import { delegate } from "../utils/dom.js";
import { formatVerse } from "../utils/format.js";
import {
  init as renderInit,
  showLoading,
  showEmpty,
  renderArbor,
  getContentBox,
  getRootCentre,
} from "./arbor-render.js";
import { NODE_WIDTH, LEFT_MARGIN } from "./arbor-geometry.js";
import { mountPanZoom } from "../diagram-gestures/pan-zoom.js";
import { fetchArborGraph } from "./arbor-data.js";
import { readEmbeddedData } from "../api.js";
import { showToast } from "../utils/toasts.js";
import { revalidateInBackground } from "../utils/data-revalidation.js";

// ─── DOM references ────────────────────────────────────────────────────────────

/** @type {HTMLElement|null} */
let canvasEl = null;

/** @type {HTMLElement|null} */
let diagramEl = null;

/** @type {HTMLElement|null} */
let tooltipEl = null;

/** @type {HTMLElement|null} */
let zoomInBtn = null;
let zoomOutBtn = null;
let zoomResetBtn = null;

/** @type {Array|null} Nodes of the last render, for revalidation */
let savedNodes = null;

/** @type {Array|null} Edges of the last render, for revalidation */
let savedEdges = null;

// ─── Zoom ──────────────────────────────────────────────────────────────────────

const ZOOM_MIN = 0.05;
const ZOOM_MAX = 1.0;
const ZOOM_FACTOR = 1.25;

/** The mounted gesture controller, or null before the first render. */
let controller = null;

/**
 * The home view: the root node at the left edge and near the top, at scale 1,
 * because the arbor flows to the right of it (arbor-lanes.js). Read from the
 * canvas size each time, so Back to start after a rotation places the root in
 * the new box. Before the first render there is no root, and the home view is
 * the origin.
 */
function getHomeView() {
  const root = getRootCentre();
  if (!root || !canvasEl) return { x: 0, y: 0, scale: 1 };
  return {
    x: LEFT_MARGIN + NODE_WIDTH / 2 - root.x,
    y: canvasEl.clientHeight / 4 - root.y,
    scale: 1,
  };
}

// ─── Tooltip ───────────────────────────────────────────────────────────────────

let tooltipTimer = null;

/**
 * Build one tooltip line. The text goes in as textContent, so node data
 * (titles, verses, descriptions) is never parsed as HTML (JS-6).
 *
 * @param {string} tag
 * @param {string} text
 * @param {Partial<CSSStyleDeclaration>} styles
 * @returns {HTMLElement}
 */
function tooltipLine(tag, text, styles) {
  const el = document.createElement(tag);
  el.textContent = text;
  Object.assign(el.style, styles);
  return el;
}

/**
 * Show the tooltip for a node.
 *
 * @param {MouseEvent} e
 * @param {HTMLElement} nodeEl
 */
function showTooltip(e, nodeEl) {
  if (!tooltipEl) return;

  const title = nodeEl.dataset.title || "";
  const description = nodeEl.dataset.description || "";
  const verse = nodeEl.dataset.verse ? formatVerse(nodeEl.dataset.verse) : "";

  const lines = [];
  if (title)
    lines.push(tooltipLine("strong", title, { display: "block", marginBottom: "4px" }));
  if (verse)
    lines.push(
      tooltipLine("em", verse, {
        display: "block",
        marginBottom: "4px",
        color: "var(--text-muted)",
      }),
    );
  if (description)
    lines.push(
      tooltipLine("span", description, {
        fontSize: "var(--text-2xs)",
        color: "var(--text-secondary)",
      }),
    );

  tooltipEl.replaceChildren(...lines);
  tooltipEl.hidden = false;

  const canvasRect = canvasEl.getBoundingClientRect();
  let left = e.clientX - canvasRect.left + 12;
  let top = e.clientY - canvasRect.top + 12;

  const tooltipRect = tooltipEl.getBoundingClientRect();
  if (left + tooltipRect.width > canvasRect.width) {
    left = e.clientX - canvasRect.left - tooltipRect.width - 12;
  }
  if (top + tooltipRect.height > canvasRect.height) {
    top = e.clientY - canvasRect.top - tooltipRect.height - 12;
  }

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

// ─── Initialisation ────────────────────────────────────────────────────────────

/**
 * Bootstrap the arbor page: fetch data, render, wire interactions.
 */
async function init() {
  renderInit();
  canvasEl = document.getElementById("arbor-canvas");
  diagramEl = document.getElementById("arbor-diagram");
  tooltipEl = document.getElementById("arbor-tooltip");
  zoomInBtn = document.getElementById("zoom-in");
  zoomOutBtn = document.getElementById("zoom-out");
  zoomResetBtn = document.getElementById("zoom-reset");

  // ── Fetch data ──────────────────────────────────────────────────────────

  // Try embedded data first (deploy-time snapshot for first-paint content — SR-3)
  const embedded = readEmbeddedData("arbor-data");
  if (embedded && embedded.nodes && embedded.nodes.length > 0) {
    savedNodes = embedded.nodes;
    savedEdges = embedded.edges || [];
  } else {
    // Fall back to live API fetch
    showLoading();

    const { data, error } = await fetchArborGraph();

    if (error) {
      showToast("Failed to load the thematic diagram. Please try again.", "error");
      showEmpty();
      return;
    }

    const nodes = data && data.nodes ? data.nodes : [];
    const edges = data && data.edges ? data.edges : [];

    if (!nodes.length) {
      showEmpty();
      return;
    }

    savedNodes = nodes;
    savedEdges = edges;
  }

  renderArbor(savedNodes, savedEdges);

  // Mount the shared gesture controller on the canvas. The diagram element
  // persists across re-renders, so one mount serves the page; a re-render
  // with new data calls refresh(), keeping the reader's view.
  if (canvasEl && diagramEl) {
    // The footer toolbar of diagrams/thematic.html starts hidden, so no button shows
    // while the diagram loads or on the empty state.
    const controlsEl = document.getElementById("diagram-controls");
    if (!controlsEl) {
      console.warn("arbor-interactions: no #diagram-controls in the footer");
    }
    controller = mountPanZoom({
      viewport: canvasEl,
      world: diagramEl,
      controls: controlsEl,
      getContentBox,
      getHomeView,
      limits: { minScale: ZOOM_MIN, maxScale: ZOOM_MAX },
      onGestureStart: hideTooltip,
    });
    if (controlsEl) controlsEl.hidden = false;
  }

  // An embedded snapshot is only as fresh as the last deploy, so check the live
  // graph after first paint. Not awaited: it must not delay the event wiring.
  revalidateInBackground({
    embeddedData: { nodes: savedNodes, edges: savedEdges },
    fetchLive: fetchArborGraph,
    onFresh: (fresh) => {
      savedNodes = fresh.nodes || [];
      savedEdges = fresh.edges || [];
      renderArbor(savedNodes, savedEdges);
      if (controller) controller.refresh();
    },
  });

  // ── Wire tooltip on nodes (JS-6: event delegation) ─────────────────────
  if (diagramEl) {
    delegate(diagramEl, ".arbor-node", "mouseenter", (e, nodeEl) => {
      tooltipTimer = setTimeout(() => showTooltip(e, nodeEl), 300);
    });

    delegate(diagramEl, ".arbor-node", "mouseleave", () => {
      hideTooltip();
    });

    delegate(diagramEl, ".arbor-node", "mousemove", (e, nodeEl) => {
      if (tooltipEl && !tooltipEl.hidden) {
        showTooltip(e, nodeEl);
      }
    });

    // ── Wire click → navigate to evidence detail ─────────────────────────
    // (JS-6: shared logic for click and keyboard activation)
    const navigateToEvidence = (nodeEl) => {
      const slug = nodeEl.dataset.slug;
      if (slug) {
        window.location.href = `/evidence/${slug}`;
      }
    };

    delegate(diagramEl, ".arbor-node", "click", (_e, nodeEl) => {
      navigateToEvidence(nodeEl);
    });

    // ── Wire keyboard activation (Enter/Space) ───────────────────────────
    delegate(diagramEl, ".arbor-node", "keydown", (e, nodeEl) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault(); // Space scrolls the page by default
        navigateToEvidence(nodeEl);
      }
    });
  }

  // ── Wire zoom controls ──────────────────────────────────────────────────
  // Buttons zoom about the middle of the view; Back to start returns to
  // the root. Keys are the controller's, while the focus is in the diagram.
  if (zoomInBtn) {
    zoomInBtn.addEventListener("click", () => {
      if (controller) controller.zoomBy(ZOOM_FACTOR);
    });
  }
  if (zoomOutBtn) {
    zoomOutBtn.addEventListener("click", () => {
      if (controller) controller.zoomBy(1 / ZOOM_FACTOR);
    });
  }
  if (zoomResetBtn) {
    zoomResetBtn.addEventListener("click", () => {
      if (controller) controller.goHome();
    });
  }

}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
