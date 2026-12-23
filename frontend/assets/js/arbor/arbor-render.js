/**
 * Arbor render module.
 *
 * Places nodes at their saved positions, or by tree depth and order when
 * unplaced, at every width: one layout,
 * dragged and pinched on a phone as on a desktop. Renders `.arbor-node`
 * elements, branch headings and sub-headings, and SVG edges into the `.arbor-edges` layer, and exports the
 * node content box and root centre that arbor-interactions.js gives the
 * shared gesture controller (diagram-gestures/pan-zoom.js).
 *
 * @module arbor/arbor-render
 */

import { createElement, batchWrite } from "../utils/dom.js";
import { buildGraph, getChildren } from "./arbor-data.js";
import {
  NODE_WIDTH,
  NODE_HEIGHT,
  H_GAP,
  V_GAP,
  TOP_MARGIN,
  LEFT_MARGIN,
  EDGE_STYLES,
  nodeClassModifier,
  rowPush,
} from "./arbor-geometry.js";
import { computeEdgePath } from "../cluster-logic/edge-path.js";

// ─── Configuration ────────────────────────────────────────────────────────────
// Must equal --arbor-canvas-min-height in variables.css, or the clipping
// warning in renderArbor() checks the wrong height.
const CONTAINER_MIN_HEIGHT = 600;

// Keyed by the slug of the evidence record at the top of each branch. A changed
// slug loses its heading, with only a console warning.
const BRANCH_HEADINGS = new Map([
  ["protoevangelium", "Redemptive purpose"],
  ["the-anointed-one", "Messianic role"],
  ["the-righteous-branch", "Identity"],
  ["the-sceptre-of-judah", "People"],
  ["his-feet-on-the-mount-of-olives", "Place"],
]);

// Lower-level groups drawn in rows below every card of a branch, keyed as
// BRANCH_HEADINGS is. They are not evidence records, so they have no card, no
// edge and no saved position, and the admin editor does not show them: a card
// saved below its branch can sit on them.
const BRANCH_SUBHEADINGS = new Map([
  [
    "the-sceptre-of-judah",
    [
      "Family of Jesus",
      "The birth and John the Baptist",
      "The Twelve and their families",
      "Followers and friends",
      "The healed and their families",
      "People he met",
      "Rulers and their households",
      "Priests and teachers",
      "The trial and the cross",
    ],
  ],
]);

const SUBHEADINGS_PER_ROW = 5;

// ─── Cached references (SR-3) ─────────────────────────────────────────────────

/** @type {HTMLElement|null} */
let canvasEl = null;

/** @type {HTMLElement|null} */
let diagramEl = null;

/** @type {SVGSVGElement|null} */
let svgEl = null;

/** @type {HTMLElement|null} */
let loadingEl = null;

/** @type {HTMLElement|null} */
let emptyEl = null;

/** Drawn positions: the saved or computed ones, moved down by rowPush(). */
/** @type {Map<number, { x: number, y: number }>} */
let nodePositions = new Map();

/** Node extent in world pixels, for the gesture controller's clamp. */
let contentBox = { minX: 0, minY: 0, maxX: 0, maxY: 0 };

/** Centre of the root node in world pixels, for the home view. */
let rootCentre = null;

/**
 * Initialise cached references to key DOM nodes. arbor-interactions.js calls
 * this before any other export here; the ids come from the arbor page.
 */
export function init() {
  canvasEl = document.getElementById("arbor-canvas");
  diagramEl = document.getElementById("arbor-diagram");
  svgEl = document.getElementById("arbor-edges");
  loadingEl = document.getElementById("loading-state");
  emptyEl = document.getElementById("empty-state");
}

/**
 * Show the loading spinner.
 */
export function showLoading() {
  if (loadingEl) loadingEl.hidden = false;
  if (canvasEl) canvasEl.hidden = true;
  if (emptyEl) emptyEl.hidden = true;
}

/**
 * Show the empty state.
 */
export function showEmpty() {
  if (loadingEl) loadingEl.hidden = true;
  if (canvasEl) canvasEl.hidden = true;
  if (emptyEl) emptyEl.hidden = false;
}

/**
 * Group node IDs into rows by BFS depth from the root. Nodes that no directed
 * path reaches share a last row, so the fallback layout still draws them.
 *
 * @param {Object} root - The root node.
 * @param {Map} adjacency - Source ID → children array.
 * @param {Map<number, Object>} nodesById - Every node to place.
 * @returns {Array<Array<number>>} Each element is an array of node IDs at that level.
 */
function bfsLevels(root, adjacency, nodesById) {
  const levels = [];
  const visited = new Set();
  let current = [root.id];
  visited.add(root.id);

  while (current.length > 0) {
    levels.push([...current]);
    const next = [];
    for (const nodeId of current) {
      for (const child of getChildren(adjacency, nodeId)) {
        if (!visited.has(child.targetId)) {
          visited.add(child.targetId);
          next.push(child.targetId);
        }
      }
    }
    current = next;
  }

  const unreached = [...nodesById.keys()].filter((id) => !visited.has(id));
  if (unreached.length > 0) levels.push(unreached);

  return levels;
}

/**
 * Compute positions for all nodes using BFS-level-based layout.
 *
 * @param {Object} root
 * @param {Map} adjacency
 * @param {Map<number, Object>} nodesById
 * @returns {Map<number, { x: number, y: number }>}
 */
function computeLayout(root, adjacency, nodesById) {
  const positions = new Map();

  if (!root) return positions;

  const levels = bfsLevels(root, adjacency, nodesById);

  const maxWidth = Math.max(...levels.map((l) => l.length), 1);
  const levelWidth = maxWidth * (NODE_WIDTH + H_GAP) - H_GAP;

  for (let depth = 0; depth < levels.length; depth++) {
    const levelNodes = levels[depth];
    const rowWidth = levelNodes.length * (NODE_WIDTH + H_GAP) - H_GAP;
    const startX = (levelWidth - rowWidth) / 2;

    for (let i = 0; i < levelNodes.length; i++) {
      const nodeId = levelNodes[i];
      positions.set(nodeId, {
        x: LEFT_MARGIN + startX + i * (NODE_WIDTH + H_GAP),
        y: TOP_MARGIN + depth * (NODE_HEIGHT + V_GAP),
      });
    }
  }

  return positions;
}

/**
 * The lowest drawn edge of a card and every card under it.
 *
 * @param {number} topId
 * @param {Map} adjacency
 * @param {(nodeId: number) => number} bottomOf
 * @returns {number}
 */
function branchBottom(topId, adjacency, bottomOf) {
  const seen = new Set([topId]);
  // A Set also visits the entries added while it is iterated.
  for (const nodeId of seen) {
    for (const { targetId } of getChildren(adjacency, nodeId)) seen.add(targetId);
  }
  return Math.max(...[...seen].map(bottomOf));
}

/**
 * Render the full arbor diagram. Called by arbor-interactions.js.
 *
 * A saved position (non-null x/y from the API) is used as it is, so the layout
 * mirrors the admin editor. The same layout serves every width.
 *
 * @param {Array} nodes - Evidence nodes.
 * @param {Array} edges - Arbor edges.
 */
export function renderArbor(nodes, edges) {
  if (!canvasEl || !diagramEl) return;

  const { nodesById, adjacency, root } = buildGraph(nodes, edges);

  if (!root || nodesById.size === 0) {
    showEmpty();
    return;
  }

  // Positions before rowPush(), so a second placement never pushes twice.
  let layout;

  {
    // Fallback is per node: one unplaced node must not discard the saved
    // positions of the others. GET /arbor returns a linked node even with no
    // arbor_nodes row (arbor.model.js), so x and y can be null.
    const savedPositions = new Map();
    const unplacedNodeIds = [];
    for (const [nodeId, node] of nodesById) {
      if (
        node.x != null &&
        node.y != null &&
        Number.isFinite(node.x) &&
        Number.isFinite(node.y)
      ) {
        savedPositions.set(nodeId, { x: node.x, y: node.y });
      } else {
        unplacedNodeIds.push(nodeId);
      }
    }

    if (unplacedNodeIds.length === 0) {
      layout = savedPositions;
    } else if (savedPositions.size === 0) {
      layout = computeLayout(root, adjacency, nodesById);
    } else {
      layout = new Map(savedPositions);
      const fallbackPositions = computeLayout(root, adjacency, nodesById);
      for (const nodeId of unplacedNodeIds) {
        const fallback = fallbackPositions.get(nodeId);
        if (fallback) {
          layout.set(nodeId, fallback);
        }
      }
    }
  }

  const parentEdgeMap = new Map();
  for (const [, targets] of adjacency) {
    for (const t of targets) {
      if (t.relationshipType !== "root" && !parentEdgeMap.has(t.targetId)) {
        parentEdgeMap.set(
          t.targetId,
          t.edge || { relationshipType: t.relationshipType },
        );
      }
    }
  }

  batchWrite(() => {
    diagramEl.innerHTML = "";
    svgEl = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svgEl.setAttribute("class", "arbor-edges");
    svgEl.id = "arbor-edges";
    diagramEl.appendChild(svgEl);

    const nodeEls = new Map();
    const headingEls = new Map();
    const subheadingEls = new Map();
    for (const [nodeId, pos] of layout) {
      const node = nodesById.get(nodeId);
      if (!node) continue;

      const isRoot = nodeId === root.id;
      const parentEdge = parentEdgeMap.get(nodeId) || null;
      const modifier = nodeClassModifier(parentEdge, isRoot);

      const titleEl = createElement(
        "span",
        {
          className: "arbor-node-title",
        },
        [node.title || ""],
      );

      const verseEl = createElement(
        "span",
        {
          className: "arbor-node-verse",
        },
        [node.primary_verse || ""],
      );

      const nodeEl = createElement(
        "div",
        {
          className: ["arbor-node", modifier].filter(Boolean).join(" "),
          style: `left:${pos.x}px;width:${NODE_WIDTH}px`,
          tabIndex: "0",
          role: "link",
          "aria-label": node.title
            ? node.primary_verse
              ? `${node.title}, ${node.primary_verse}`
              : node.title
            : "",
          dataset: {
            nodeId: String(nodeId),
            slug: node.slug || "",
            title: node.title || "",
            description: node.description || "",
            verse: node.primary_verse || "",
          },
        },
        [titleEl, verseEl],
      );

      // Appended before its card, so a screen reader meets the heading first.
      const heading = BRANCH_HEADINGS.get(node.slug);
      if (heading) {
        const headingEl = createElement(
          "h3",
          { className: "arbor-branch-heading", style: `left:${pos.x}px` },
          [heading],
        );
        diagramEl.appendChild(headingEl);
        headingEls.set(nodeId, headingEl);
      }

      const subheadings = BRANCH_SUBHEADINGS.get(node.slug);
      if (subheadings) {
        const elements = subheadings.map((text) =>
          createElement(
            "h4",
            { className: "arbor-branch-subheading", style: `width:${NODE_WIDTH}px` },
            [text],
          ),
        );
        for (const element of elements) diagramEl.appendChild(element);
        subheadingEls.set(nodeId, elements);
      }

      diagramEl.appendChild(nodeEl);
      nodeEls.set(nodeId, nodeEl);
    }

    if (headingEls.size < BRANCH_HEADINGS.size) {
      console.warn(
        `arbor-render: ${BRANCH_HEADINGS.size - headingEls.size} branch heading slug(s) in BRANCH_HEADINGS match no node.`,
      );
    }

    if (loadingEl) loadingEl.hidden = true;
    canvasEl.hidden = false;
    if (emptyEl) emptyEl.hidden = true;

    // Card heights depend on the wrapped title, so they are only known once
    // the cards are in a visible document.
    const place = () => {
      const heightOf = (nodeId) => nodeEls.get(nodeId)?.offsetHeight || NODE_HEIGHT;
      const cards = [...nodeEls.keys()].map((nodeId) => ({
        y: layout.get(nodeId).y,
        height: heightOf(nodeId),
      }));
      const push = ({ x, y }) => ({ x, y: y + rowPush(y, cards) });
      nodePositions = new Map(
        [...layout].map(([nodeId, pos]) => [nodeId, push(pos)]),
      );
      for (const [nodeId, nodeEl] of nodeEls) {
        nodeEl.style.top = `${nodePositions.get(nodeId).y}px`;
      }
      for (const [nodeId, headingEl] of headingEls) {
        headingEl.style.top = `${nodePositions.get(nodeId).y + heightOf(nodeId) / 2}px`;
      }

      let maxX = 0;
      let maxY = 0;
      for (const [nodeId, pos] of nodePositions) {
        maxX = Math.max(maxX, pos.x + NODE_WIDTH);
        maxY = Math.max(maxY, pos.y + heightOf(nodeId));
      }
      const bottomOf = (nodeId) =>
        nodePositions.has(nodeId) ? nodePositions.get(nodeId).y + heightOf(nodeId) : 0;
      for (const [topId, elements] of subheadingEls) {
        const centre = nodePositions.get(topId).x + NODE_WIDTH / 2;
        const firstRowY = branchBottom(topId, adjacency, bottomOf) + V_GAP;
        elements.forEach((element, index) => {
          const row = Math.floor(index / SUBHEADINGS_PER_ROW);
          const inRow = Math.min(SUBHEADINGS_PER_ROW, elements.length - row * SUBHEADINGS_PER_ROW);
          const rowWidth = inRow * (NODE_WIDTH + H_GAP) - H_GAP;
          const x = centre - rowWidth / 2 + (index % SUBHEADINGS_PER_ROW) * (NODE_WIDTH + H_GAP);
          const y = firstRowY + row * NODE_HEIGHT;
          element.style.left = `${x}px`;
          element.style.top = `${y}px`;
          maxX = Math.max(maxX, x + NODE_WIDTH);
          maxY = Math.max(maxY, y + NODE_HEIGHT);
        });
      }
      maxX += LEFT_MARGIN;
      maxY += TOP_MARGIN;
      contentBox = { minX: 0, minY: 0, maxX, maxY };
      const rootPos = nodePositions.get(root.id);
      rootCentre = rootPos
        ? { x: rootPos.x + NODE_WIDTH / 2, y: rootPos.y + NODE_HEIGHT / 2 }
        : null;

      diagramEl.style.position = "absolute";
      diagramEl.style.width = `${maxX}px`;
      diagramEl.style.height = `${maxY}px`;
      svgEl.setAttribute("width", String(maxX));
      svgEl.setAttribute("height", String(maxY));
      svgEl.setAttribute("viewBox", `0 0 ${maxX} ${maxY}`);

      svgEl.replaceChildren();

      const pairCounts = new Map();
      for (const [sourceId, targets] of adjacency) {
        for (const { targetId } of targets) {
          const key = sourceId + "-" + targetId;
          pairCounts.set(key, (pairCounts.get(key) || 0) + 1);
        }
      }
      const pairIndex = new Map();

      for (const [sourceId, targets] of adjacency) {
        const sourcePos = nodePositions.get(sourceId);
        if (!sourcePos) continue;

        for (const { targetId, relationshipType, edge } of targets) {
          const targetPos = nodePositions.get(targetId);
          if (!targetPos) continue;

          const sx = sourcePos.x + NODE_WIDTH / 2;
          const sy = sourcePos.y + heightOf(sourceId);
          const tx = targetPos.x + NODE_WIDTH / 2;
          const ty = targetPos.y;

          const pairKey = sourceId + "-" + targetId;
          if (!pairIndex.has(pairKey)) pairIndex.set(pairKey, 0);
          const offsetIdx = pairIndex.get(pairKey);
          pairIndex.set(pairKey, offsetIdx + 1);

          const d = computeEdgePath(sx, sy, tx, ty, offsetIdx, edge && edge.waypoints && edge.waypoints.map(push));

          const path = document.createElementNS(
            "http://www.w3.org/2000/svg",
            "path",
          );
          path.setAttribute("d", d);

          const style = EDGE_STYLES[relationshipType] || EDGE_STYLES.default;
          for (const [attr, value] of Object.entries(style)) {
            path.setAttribute(attr, value);
          }

          svgEl.appendChild(path);
        }
      }
    };

    place();
    // A web font that arrives late rewraps titles and changes the heights.
    document.fonts.ready.then(place);
  });

  // Waits a frame so that batchWrite() has flushed before the height is read.
  requestAnimationFrame(() => {
    if (!canvasEl || !diagramEl || canvasEl.hidden) return;
    const contentHeight = diagramEl.getBoundingClientRect().height;
    if (contentHeight > CONTAINER_MIN_HEIGHT) {
      console.warn(
        `Arbor diagram content height (${Math.round(contentHeight)}px) exceeds container min-height (${CONTAINER_MIN_HEIGHT}px); content may clip. Consider increasing --arbor-canvas-min-height and CONTAINER_MIN_HEIGHT.`,
      );
    }
  });
}

/**
 * Get the computed positions map (used by interactions for tooltip positioning).
 *
 * @returns {Map<number, { x: number, y: number }>}
 */
export function getNodePositions() {
  return nodePositions;
}

/**
 * The node extent in world pixels. arbor-interactions.js passes this to
 * the gesture controller, which keeps the middle of the view inside it.
 *
 * @returns {{minX:number, minY:number, maxX:number, maxY:number}}
 */
export function getContentBox() {
  return { ...contentBox };
}

/**
 * The centre of the root node in world pixels, or null before the first
 * render. The home view centres it horizontally, near the top.
 *
 * @returns {{x:number, y:number}|null}
 */
export function getRootCentre() {
  return rootCentre ? { ...rootCentre } : null;
}
