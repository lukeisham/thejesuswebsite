/**
 * Timeline event squares.
 *
 * Pure, DOM-free. An event is drawn as a square that holds what is around it.
 * There is no stored link. A record is inside the square that it is placed
 * near. An event is a sub-event of a nearby event when its Bible verses fall
 * within that event's verses. Both pages size their squares here
 * (timeline-render.js, and the admin timeline-events.js through
 * cluster-logic-bridge/timeline-bridge.js), so what is inside a square in the
 * editor is inside it on the public page.
 *
 * @module cluster-logic/event-squares
 */

import { TIMELINE_CANVAS_HEIGHT_PX } from "../timeline/timeline-geometry.js";
import { verseSpans } from "./verse-spans.js";

/** Categories that no square holds: they are not happenings within an event. */
const NEVER_INSIDE = new Set(["theme", "ot-predictions"]);

/** A record this far from an event's centre, on both axes, is inside it. */
const REACH_PX = 48;

/** The same for a sub-event, which needs room for a square of its own. */
const SUB_EVENT_REACH_PX = 96;

/** Side of a square that holds nothing. */
const EMPTY_SIDE_PX = 32;

/** Space between what a square holds and its edge. */
const PADDING_PX = 12;

/** Distance between two drawn centres, the larger of the two axes. */
function distance(a, b) {
  const dx = Math.abs(a.x - b.x);
  const dy = (Math.abs(a.topPercent - b.topPercent) / 100) * TIMELINE_CANVAS_HEIGHT_PX;
  return Math.max(dx, dy);
}

/**
 * An event's references, and how much text they cover together.
 *
 * @param {{verses?: Array<?string>}} node
 */
function versesOf(node) {
  const references = (node.verses ?? []).map(verseSpans).filter((spans) => spans.length > 0);
  const size = references.flat().reduce((sum, span) => sum + span.to - span.from + 1, 0);
  return { references, size };
}

/**
 * Whether one reference of `inner` lies wholly within the references of
 * `outer`. The outer event must also cover more text, so two events with the
 * same verses hold neither, and no chain of events can loop.
 */
function versesContain(outer, inner) {
  if (outer.size <= inner.size) return false;
  const spans = outer.references.flat();
  return inner.references.some((reference) =>
    reference.every((part) =>
      spans.some((s) => s.book === part.book && s.from <= part.from && part.to <= s.to),
    ),
  );
}

/**
 * Size each event square of one period. A record belongs to the nearest event
 * within reach. A sub-event belongs to the event with the least text that
 * contains its verses, within reach. Each square is centred on its event and
 * grows to hold what belongs to it. Pass one period at a time: a square holds
 * nothing from another period.
 *
 * @param {Array<{x:number, topPercent:number, category:?string, verses?:Array<?string>, isMember?:boolean}>} nodes -
 *   drawn positions, as `placeNode` returns them, with each record's
 *   `gospel_category` and, for an event, its `primary_verse` and
 *   `secondary_verse`. `isMember: false` keeps a node from sizing a square.
 * @returns {Array<{side:number, height:number}|null>} one entry per node, in
 *   order: for an event, its side in world pixels and the number of sub-event
 *   levels inside it; null for any other node
 */
export function sizeEventSquares(nodes) {
  if (!Array.isArray(nodes)) {
    console.warn("event-squares: nodes is not a list", { nodes });
    return [];
  }

  const events = [...nodes.keys()].filter((i) => nodes[i].category === "events");
  const verses = new Map(events.map((i) => [i, versesOf(nodes[i])]));
  /** Half a side needed so far, and levels inside, by event. */
  const squares = new Map(events.map((i) => [i, { half: EMPTY_SIDE_PX / 2, height: 0 }]));

  for (const [index, node] of nodes.entries()) {
    if (verses.has(index) || node.isMember === false || NEVER_INSIDE.has(node.category)) continue;
    const [nearest] = events
      .map((i) => ({ i, d: distance(node, nodes[i]) }))
      .filter(({ d }) => d <= REACH_PX)
      .sort((a, b) => a.d - b.d);
    if (!nearest) continue;
    const square = squares.get(nearest.i);
    square.half = Math.max(square.half, nearest.d + PADDING_PX);
  }

  // Least text first, so a sub-event has its full size before its parent does.
  for (const child of [...events].sort((a, b) => verses.get(a).size - verses.get(b).size)) {
    if (nodes[child].isMember === false) continue;
    const [parent] = events
      .filter((i) => versesContain(verses.get(i), verses.get(child)))
      .map((i) => ({ i, d: distance(nodes[child], nodes[i]) }))
      .filter(({ d }) => d <= SUB_EVENT_REACH_PX)
      .sort((a, b) => verses.get(a.i).size - verses.get(b.i).size || a.d - b.d);
    if (!parent) continue;
    const inner = squares.get(child);
    const outer = squares.get(parent.i);
    outer.half = Math.max(outer.half, parent.d + inner.half + PADDING_PX);
    outer.height = Math.max(outer.height, inner.height + 1);
  }

  return nodes.map((_, i) => {
    const square = squares.get(i);
    return square ? { side: Math.ceil(2 * square.half), height: square.height } : null;
  });
}
