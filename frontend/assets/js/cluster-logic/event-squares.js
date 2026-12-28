/**
 * Timeline event squares.
 *
 * Pure, DOM-free. An event is drawn as a square that holds the records placed
 * around it: there is no stored link, so the drawn positions alone decide what
 * is inside. Both pages size their squares here (timeline-render.js, and the
 * admin timeline-events.js through cluster-logic-bridge/timeline-bridge.js), so
 * a record inside a square in the editor is inside it on the public page.
 *
 * @module cluster-logic/event-squares
 */

import { TIMELINE_CANVAS_HEIGHT_PX } from "../timeline/timeline-geometry.js";

/** Categories that no square holds: they are not happenings within an event. */
const NEVER_INSIDE = new Set(["theme", "ot-predictions"]);

/** A record this far from an event's centre, on both axes, is inside it. */
const REACH_PX = 48;

/** Side of a square that holds no record. */
const EMPTY_SIDE_PX = 32;

/** Space between the centre of the outermost record and the square's edge. */
const PADDING_PX = 12;

/**
 * Side length of each event square of one period. A record belongs to the
 * nearest event within reach, and each square is centred on its event and
 * grows to its furthest record. Pass one period at a time: a square holds no
 * record of another period.
 *
 * @param {Array<{x:number, topPercent:number, category:?string, isMember?:boolean}>} nodes -
 *   drawn positions, as `placeNode` returns them, with each record's
 *   `gospel_category`. `isMember: false` keeps a record from sizing a square.
 * @returns {Array<number|null>} one entry per node, in order: the side in world
 *   pixels for an event, null for any other node
 */
export function sizeEventSquares(nodes) {
  if (!Array.isArray(nodes)) {
    console.warn("event-squares: nodes is not a list", { nodes });
    return [];
  }

  const isEvent = (node) => node.category === "events";
  const furthest = nodes.map((node) => (isEvent(node) ? 0 : null));
  const events = [...nodes.keys()].filter((i) => isEvent(nodes[i]));

  for (const node of nodes) {
    if (isEvent(node) || node.isMember === false || NEVER_INSIDE.has(node.category)) continue;
    let nearest = null;
    let nearestDistance = Infinity;
    for (const i of events) {
      const dx = Math.abs(node.x - nodes[i].x);
      const dy =
        (Math.abs(node.topPercent - nodes[i].topPercent) / 100) * TIMELINE_CANVAS_HEIGHT_PX;
      const distance = Math.max(dx, dy);
      if (distance <= REACH_PX && distance < nearestDistance) {
        nearest = i;
        nearestDistance = distance;
      }
    }
    if (nearest !== null) furthest[nearest] = Math.max(furthest[nearest], nearestDistance);
  }

  return furthest.map((distance) =>
    distance === null ? null : Math.ceil(Math.max(EMPTY_SIDE_PX, 2 * (distance + PADDING_PX))),
  );
}
