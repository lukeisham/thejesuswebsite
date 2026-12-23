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
 * designed gap to whatever sits under them. arbor-render.js applies it to node
 * and waypoint positions at draw time only; the admin editor draws fixed-height
 * cards and saves unpushed positions.
 *
 * @param {number} y - Saved y of the point.
 * @param {Array<{y: number, height: number}>} cards - Saved y and drawn height of each card.
 * @returns {number} Pixels to add to y.
 */
export function rowPush(y, cards) {
  const sorted = [...cards].sort((a, b) => a.y - b.y);
  const pushes = [];
  const pushAt = (pointY) =>
    pushes.reduce(
      (most, p) => (p.clearsAt <= pointY ? Math.max(most, p.push) : most),
      0,
    );
  for (const card of sorted) {
    pushes.push({
      clearsAt: card.y + NODE_HEIGHT,
      push: pushAt(card.y) + Math.max(0, card.height - NODE_HEIGHT),
    });
  }
  return pushAt(y);
}
