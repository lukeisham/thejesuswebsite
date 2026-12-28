/**
 * The left-to-right lane layout of the public arbor. Every place is worked out
 * from the links alone, so a card's place follows from what it hangs under and
 * never from a saved position. The root sits at the left. Each card linked from
 * the root heads a branch, and the branches stack downwards. Each card linked
 * from a branch head starts a lane, and a lane follows its chain of links to
 * the right, wrapping after CARDS_PER_ROW cards. A branch whose lanes have
 * names leaves a column for them before its lanes. arbor-render.js draws the
 * result, moving rows down by rowPush() once card heights are known.
 *
 * @module arbor/arbor-lanes
 */

import { getChildren } from "./arbor-data.js";
import { NODE_WIDTH, NODE_HEIGHT, H_GAP, TOP_MARGIN, LEFT_MARGIN } from "./arbor-geometry.js";

const PITCH = NODE_WIDTH + H_GAP;

/** Cards in one row of a lane before it wraps to the next row. */
export const CARDS_PER_ROW = 16;

/** Left edge of each column: the root, the branch heads, then the lane names. */
export const ROOT_X = LEFT_MARGIN;
export const HEAD_X = ROOT_X + PITCH;
export const LANE_NAME_X = HEAD_X + PITCH;

const ROW_PITCH = NODE_HEIGHT + 40;
const LANE_GAP = 30;
// Room above each branch's first row for its heading, which arbor.css puts
// above the head card.
const BRANCH_GAP = 90;
const FIRST_ROW_Y = TOP_MARGIN + 60;

/** The y of a card's link anchor: the middle of a card NODE_HEIGHT tall. */
const anchorY = (pos) => pos.y + NODE_HEIGHT / 2;

/**
 * Split the tree under each branch head into lanes. A lane follows the first
 * unplaced child of each card; any other child starts a lane of its own, just
 * after the lane it left, so a fork keeps its cards together.
 *
 * @param {Array<number>} starts - First cards of the branch's lanes, in link order.
 * @param {Map} adjacency - Source id to its children, in link order (arbor-data.js).
 * @param {Set<number>} placed - Ids already in a lane; updated here.
 * @returns {Array<Array<number>>} The lanes, each a list of card ids.
 */
function chainLanes(starts, adjacency, placed) {
  const pending = starts.filter((id) => !placed.has(id));
  const lanes = [];
  for (let i = 0; i < pending.length; i++) {
    if (placed.has(pending[i])) continue;
    const lane = [];
    const forks = [];
    let current = pending[i];
    while (current != null && !placed.has(current)) {
      placed.add(current);
      lane.push(current);
      const next = getChildren(adjacency, current)
        .map(({ targetId }) => targetId)
        .filter((id) => !placed.has(id));
      forks.push(...next.slice(1));
      current = next[0];
    }
    pending.splice(i + 1, 0, ...forks);
    lanes.push(lane);
  }
  return lanes;
}

/**
 * Lay out the whole arbor in lanes.
 *
 * @param {Object} root - The root node (buildGraph() in arbor-data.js).
 * @param {Map} adjacency - Source id to its children, in link order.
 * @param {Map<number, Object>} nodesById - Every node to place.
 * @param {(headId: number) => boolean} hasLaneNames - Whether a branch head's
 *   lanes are named, so that its lanes start one column further right.
 * @returns {{
 *   positions: Map<number, {x: number, y: number}>,
 *   branches: Array<{headId: number|null, lanes: Array<{cardIds: Array<number>, y: number}>}>,
 *   wraps: Set<string>,
 * }} Positions before rowPush(); the branches in reading order, where a null
 *   head holds the cards that no link reaches; and the "source-target" keys of
 *   the links that carry a lane onto its next row.
 */
export function laneLayout(root, adjacency, nodesById, hasLaneNames) {
  const positions = new Map();
  const branches = [];
  const wraps = new Set();
  const placed = new Set([root.id]);
  const childIds = (id) => getChildren(adjacency, id).map(({ targetId }) => targetId);

  const heads = childIds(root.id).filter((id) => !placed.has(id));
  for (const id of heads) placed.add(id);
  for (const headId of heads) {
    branches.push({ headId, lanes: chainLanes(childIds(headId), adjacency, placed) });
  }
  const unreached = [...nodesById.keys()].filter((id) => !placed.has(id));
  if (unreached.length > 0) {
    branches.push({ headId: null, lanes: [unreached] });
  }

  let y = FIRST_ROW_Y;
  positions.set(root.id, { x: ROOT_X, y });
  for (const branch of branches) {
    if (branch.headId != null) positions.set(branch.headId, { x: HEAD_X, y });
    const laneX = branch.headId != null && hasLaneNames(branch.headId) ? LANE_NAME_X + PITCH : LANE_NAME_X;
    branch.lanes = branch.lanes.map((cardIds) => {
      const laneY = y;
      cardIds.forEach((id, index) => {
        const column = index % CARDS_PER_ROW;
        const row = Math.floor(index / CARDS_PER_ROW);
        positions.set(id, { x: laneX + column * PITCH, y: laneY + row * ROW_PITCH });
        if (index > 0 && column === 0) wraps.add(`${cardIds[index - 1]}-${id}`);
      });
      y += Math.ceil(cardIds.length / CARDS_PER_ROW) * ROW_PITCH + LANE_GAP;
      return { cardIds, y: laneY };
    });
    if (branch.lanes.length === 0) y += ROW_PITCH + LANE_GAP;
    y += BRANCH_GAP;
  }
  return { positions, branches, wraps };
}

/**
 * The SVG path of one link between two drawn cards. A link leaves the right of
 * its source, turns down or up half a gap later, and enters the left of its
 * target. A link that wraps a lane onto its next row is drawn from the lane's
 * own upright line instead, so it does not cross back over the row above.
 *
 * @param {{x: number, y: number}} source - Drawn top left of the source card.
 * @param {{x: number, y: number}} target - Drawn top left of the target card.
 * @param {boolean} wrap - Whether the link is in laneLayout()'s wraps.
 * @returns {string} SVG path `d` attribute.
 */
export function laneLinkPath(source, target, wrap) {
  if (wrap) {
    return `M ${target.x - H_GAP / 2} ${anchorY(source)} V ${anchorY(target)} H ${target.x}`;
  }
  const startX = source.x + NODE_WIDTH;
  return `M ${startX} ${anchorY(source)} H ${startX + H_GAP / 2} V ${anchorY(target)} H ${target.x}`;
}
