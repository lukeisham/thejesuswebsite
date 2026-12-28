/**
 * Arbor render module.
 *
 * Draws the arbor from left to right in the lanes that arbor-lanes.js works
 * out from the links, at every width: one layout, dragged and pinched on a
 * phone as on a desktop. Renders `.arbor-node` elements, branch headings, lane
 * names, and SVG links into the `.arbor-edges` layer, and exports the node
 * content box and root centre that arbor-interactions.js gives the shared
 * gesture controller (diagram-gestures/pan-zoom.js). Saved card positions are
 * the arbor editor's and are not read here.
 *
 * @module arbor/arbor-render
 */

import { createElement, batchWrite } from "../utils/dom.js";
import { buildGraph } from "./arbor-data.js";
import {
  NODE_WIDTH,
  NODE_HEIGHT,
  TOP_MARGIN,
  LEFT_MARGIN,
  EDGE_STYLES,
  nodeClassModifier,
  rowPusher,
} from "./arbor-geometry.js";
import { laneLayout, laneLinkPath, LANE_NAME_X } from "./arbor-lanes.js";
import { laneNames } from "./arbor-subheadings.js";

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
  ["the-pre-incarnation", "Events"],
  ["sermon-nazareth-synagogue", "Teaching"],
  ["jesuss-own-resurrection", "Miracles"],
  ["jerusalem", "Places"],
  ["cross", "Objects"],
  ["angel-of-the-lord", "Spiritual beings"],
]);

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

/** Drawn positions: the lane layout's, moved down by rowPusher(). */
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
 * The card of one node, with its title and verse, as a link for the
 * delegated click and key handlers in arbor-interactions.js.
 *
 * @param {Object} node - An arbor node.
 * @param {number} x - Left edge in world pixels.
 * @param {string} modifier - From nodeClassModifier().
 * @returns {HTMLElement}
 */
function nodeCard(node, x, modifier) {
  const titleEl = createElement("span", { className: "arbor-node-title" }, [node.title || ""]);
  const verseEl = createElement("span", { className: "arbor-node-verse" }, [node.primary_verse || ""]);
  return createElement(
    "div",
    {
      className: ["arbor-node", modifier].filter(Boolean).join(" "),
      style: `left:${x}px;width:${NODE_WIDTH}px`,
      tabIndex: "0",
      role: "link",
      "aria-label": node.title
        ? node.primary_verse
          ? `${node.title}, ${node.primary_verse}`
          : node.title
        : "",
      dataset: {
        nodeId: String(node.id),
        slug: node.slug || "",
        title: node.title || "",
        description: node.description || "",
        verse: node.primary_verse || "",
      },
    },
    [titleEl, verseEl],
  );
}

/**
 * Render the full arbor diagram. Called by arbor-interactions.js.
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

  // Positions before rowPusher(), so a second placement never pushes twice.
  const { positions: layout, branches, wraps } = laneLayout(
    root,
    adjacency,
    nodesById,
    (headId) => laneNames(nodesById.get(headId).slug).length > 0,
  );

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
    const laneNameEls = [];

    // Added in reading order, root first, then each branch lane by lane, so a
    // keyboard or a screen reader meets each heading or lane name before its cards.
    const addCard = (nodeId) => {
      const node = nodesById.get(nodeId);
      const modifier = nodeClassModifier(parentEdgeMap.get(nodeId) || null, nodeId === root.id);
      const nodeEl = nodeCard(node, layout.get(nodeId).x, modifier);
      diagramEl.appendChild(nodeEl);
      nodeEls.set(nodeId, nodeEl);
    };

    addCard(root.id);
    for (const { headId, lanes } of branches) {
      const head = headId == null ? null : nodesById.get(headId);
      const heading = head && BRANCH_HEADINGS.get(head.slug);
      if (heading) {
        const headingEl = createElement(
          "h3",
          { className: "arbor-branch-heading", style: `left:${layout.get(headId).x}px` },
          [heading],
        );
        diagramEl.appendChild(headingEl);
        headingEls.set(headId, headingEl);
      }
      if (head) addCard(headId);

      const names = head ? laneNames(head.slug) : [];
      lanes.forEach(({ cardIds }, index) => {
        if (names[index]) {
          const nameEl = createElement(
            "h4",
            {
              className: "arbor-branch-subheading",
              style: `left:${LANE_NAME_X}px;max-width:${NODE_WIDTH}px`,
            },
            [names[index]],
          );
          diagramEl.appendChild(nameEl);
          laneNameEls.push({ element: nameEl, firstCardId: cardIds[0] });
        }
        for (const nodeId of cardIds) addCard(nodeId);
      });
    }

    if (headingEls.size < BRANCH_HEADINGS.size) {
      console.warn(
        `arbor-render: ${BRANCH_HEADINGS.size - headingEls.size} branch heading slug(s) in BRANCH_HEADINGS match no branch head.`,
      );
    }

    if (loadingEl) loadingEl.hidden = true;
    canvasEl.hidden = false;
    if (emptyEl) emptyEl.hidden = true;

    // Card heights depend on the wrapped title, so they are only known once
    // the cards are in a visible document.
    const place = () => {
      // Every height is read before any card moves, so the browser lays the
      // page out once here, not once per card (D-351).
      const heights = new Map();
      for (const [nodeId, nodeEl] of nodeEls) heights.set(nodeId, nodeEl.offsetHeight || NODE_HEIGHT);
      const heightOf = (nodeId) => heights.get(nodeId) || NODE_HEIGHT;
      const cards = [...nodeEls.keys()].map((nodeId) => ({
        y: layout.get(nodeId).y,
        height: heightOf(nodeId),
      }));
      const pushOf = rowPusher(cards);
      const push = ({ x, y }) => ({ x, y: y + pushOf(y) });
      nodePositions = new Map(
        [...layout].map(([nodeId, pos]) => [nodeId, push(pos)]),
      );
      for (const [nodeId, nodeEl] of nodeEls) {
        nodeEl.style.top = `${nodePositions.get(nodeId).y}px`;
      }
      // arbor.css puts a heading above its head card and a lane name beside
      // the link into its lane's first card.
      for (const [nodeId, headingEl] of headingEls) {
        headingEl.style.top = `${nodePositions.get(nodeId).y}px`;
      }
      for (const { element, firstCardId } of laneNameEls) {
        element.style.top = `${nodePositions.get(firstCardId).y + NODE_HEIGHT / 2}px`;
      }

      let maxX = 0;
      let maxY = 0;
      for (const [nodeId, pos] of nodePositions) {
        maxX = Math.max(maxX, pos.x + NODE_WIDTH);
        maxY = Math.max(maxY, pos.y + heightOf(nodeId));
      }
      maxX += LEFT_MARGIN;
      maxY += TOP_MARGIN;
      contentBox = { minX: 0, minY: 0, maxX, maxY };
      const rootPos = nodePositions.get(root.id);
      rootCentre = { x: rootPos.x + NODE_WIDTH / 2, y: rootPos.y + NODE_HEIGHT / 2 };

      diagramEl.style.position = "absolute";
      diagramEl.style.width = `${maxX}px`;
      diagramEl.style.height = `${maxY}px`;
      svgEl.setAttribute("width", String(maxX));
      svgEl.setAttribute("height", String(maxY));
      svgEl.setAttribute("viewBox", `0 0 ${maxX} ${maxY}`);

      svgEl.replaceChildren();

      for (const [sourceId, targets] of adjacency) {
        const sourcePos = nodePositions.get(sourceId);
        if (!sourcePos) continue;

        for (const { targetId, relationshipType } of targets) {
          const targetPos = nodePositions.get(targetId);
          if (!targetPos) continue;

          const path = document.createElementNS(
            "http://www.w3.org/2000/svg",
            "path",
          );
          path.setAttribute("d", laneLinkPath(sourcePos, targetPos, wraps.has(`${sourceId}-${targetId}`)));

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
