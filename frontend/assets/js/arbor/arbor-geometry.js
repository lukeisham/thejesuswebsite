/**
 * Arbor geometry constants — shared between the public frontend renderer
 * and the admin diagram editor so both surfaces render nodes and edges
 * with identical dimensions, spacing, and styling hooks.
 *
 * @module arbor/arbor-geometry
 */

/**
 * The node box that saved positions are laid out against. A public card grows
 * past NODE_HEIGHT when its title wraps; rowPush() absorbs the difference.
 * NODE_HEIGHT must equal `.arbor-node` min-height in arbor-nodes.css.
 */
export const NODE_WIDTH = 200;
export const NODE_HEIGHT = 80;

/** Spacing between nodes. */
export const H_GAP = 50;
export const V_GAP = 80;

/** Top/left margins for the diagram. */
export const TOP_MARGIN = 40;
export const LEFT_MARGIN = 40;

/** Edge dash pattern for "related" relationship edges. */
export const RELATED_DASH = "6 4";

/** Stroke colours by relationship type (CSS custom-property references). */
export const EDGE_STYLES = {
  /** Supports / leads_to edges. */
  default: {
    stroke: "var(--border-strong)",
  },
  /** Root → child edges. */
  root: {
    stroke: "var(--accent)",
    "stroke-width": "2",
  },
  /** Cross-edges between collateral branches. */
  related: {
    "stroke-dasharray": RELATED_DASH,
    stroke: "var(--border-strong)",
  },
};

/** CSS class modifiers for node relationship types. */
export const NODE_CLASSES = {
  root: "root",
  related: "related",
};

/**
 * Determine the CSS class modifier for a node based on its relationship
 * to its parent edge.
 *
 * @param {Object|null} parentEdge - The edge from parent to this node.
 * @param {boolean} isRoot - Whether this is the root node.
 * @returns {string}
 */
export function nodeClassModifier(parentEdge, isRoot) {
  if (isRoot) return NODE_CLASSES.root;
  if (parentEdge && parentEdge.relationshipType === "related")
    return NODE_CLASSES.related;
  return "";
}

/**
 * How far to move a point down so that cards taller than NODE_HEIGHT keep the
 * designed gap to whatever sits under them, for many points over one set of
 * cards. arbor-render.js applies it to node positions at draw time only; the
 * admin editor draws fixed-height cards and saves unpushed positions.
 *
 * The cards are sorted once and each push is found by a binary search, so a
 * full arbor of n cards costs n log n, not the n cubed of calling rowPush()
 * once per card (D-351).
 *
 * @param {Array<{y: number, height: number}>} cards - Saved y and drawn height of each card.
 * @returns {(y: number) => number} Pixels to add to a saved y.
 */
export function rowPusher(cards) {
  const sorted = [...cards].sort((a, b) => a.y - b.y);
  // clearsAt rises with y, so clears[] is sorted; most[i] is the largest push
  // among the first i + 1 entries.
  const clears = [];
  const most = [];
  const pushAt = (pointY) => {
    let lo = 0;
    let hi = clears.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (clears[mid] <= pointY) lo = mid + 1;
      else hi = mid;
    }
    return lo === 0 ? 0 : most[lo - 1];
  };
  for (const card of sorted) {
    const push = pushAt(card.y) + Math.max(0, card.height - NODE_HEIGHT);
    clears.push(card.y + NODE_HEIGHT);
    most.push(Math.max(most.length ? most[most.length - 1] : 0, push));
  }
  return pushAt;
}

/**
 * How far to move one point down; see rowPusher().
 *
 * @param {number} y - Saved y of the point.
 * @param {Array<{y: number, height: number}>} cards - Saved y and drawn height of each card.
 * @returns {number} Pixels to add to y.
 */
export function rowPush(y, cards) {
  return rowPusher(cards)(y);
}
