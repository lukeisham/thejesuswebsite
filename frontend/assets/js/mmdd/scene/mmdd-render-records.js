/**
 * The record cards. Each is a button placed by the projection plus the physics
 * offset, with a leader line and a dot at its true point when it has moved.
 * mmdd-stage.js calls `update` on every camera change and `tick` on each frame
 * until the cards rest.
 *
 * @module mmdd/scene/mmdd-render-records
 */

import { project } from "./mmdd-projection.js";
import { createPhysics } from "./mmdd-physics.js";

const SVG_NS = "http://www.w3.org/2000/svg";

/** Card box at scale 1, pixels: the width is --mmdd-card-width. */
const CARD = { width: 180, height: 56 };
const SCALE_RANGE = [0.4, 1.4];
/** A card smaller than this by depth is too far to tab to (style guide §15.3). */
const TAB_DEPTH = 0.6;
/** An offset under this needs no leader line, pixels. */
const LEADER_FROM = 6;

const clamp = (value, [low, high]) => Math.min(high, Math.max(low, value));

/**
 * @param {Object} options
 * @param {HTMLElement} options.layer - Holds the cards.
 * @param {SVGElement} options.leaders - Holds the leader lines.
 * @param {(record: object) => void} options.onActivate - A click or Enter on a card.
 * @param {(button: HTMLElement, record: () => object) => void} [options.decorate] -
 *   The admin editor adds its drag and arrow keys here.
 * @param {Document} [options.doc]
 * @returns {{update: Function, tick: Function, settle: Function, positionOf: Function}}
 */
export function createRecordRenderer({ layer, leaders, onActivate, decorate, doc = document }) {
  const physics = createPhysics();
  /** Card key to its elements and the last projection. */
  const cards = new Map();

  function create(record) {
    const button = doc.createElement("button");
    button.type = "button";
    button.className = "mmdd-card";
    const card = { button, record, line: doc.createElementNS(SVG_NS, "line"), at: null, dot: doc.createElementNS(SVG_NS, "circle") };
    card.line.setAttribute("class", "mmdd-leader");
    card.dot.setAttribute("class", "mmdd-leader-dot");
    // Before the click listener, so that the editor can stop the click that ends
    // one of its drags.
    decorate?.(button, () => card.record);
    button.addEventListener("click", () => onActivate(card.record));
    layer.append(button);
    leaders.append(card.line, card.dot);
    return card;
  }

  function place(key, card) {
    const { dx, dy } = physics.offset(key);
    const x = card.at.x + dx;
    const y = card.at.y + dy;
    card.button.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${card.size})`;
    const moved = Math.hypot(dx, dy) > LEADER_FROM && card.at.visible;
    card.line.style.display = moved ? "" : "none";
    card.dot.style.display = moved ? "" : "none";
    if (!moved) return;
    card.dot.setAttribute("cx", String(card.at.x));
    card.dot.setAttribute("cy", String(card.at.y));
    for (const [name, value] of [["x1", card.at.x], ["y1", card.at.y], ["x2", x], ["y2", y]]) {
      card.line.setAttribute(name, String(value));
    }
  }

  function placeAll() {
    for (const [key, card] of cards) place(key, card);
  }

  /**
   * @param {{key: string, id: number, title: string, point: {x: number, y: number, z: number}}[]} records
   * @param {{x: number, y: number, scale: number, focus: number}} camera
   * @param {{width: number, height: number}} viewportSize
   * @param {{current: ?number, visited: Set<number>}} state
   * @returns {void}
   */
  function update(records, camera, viewportSize, { current, visited }) {
    const keep = new Set(records.map((record) => record.key));
    for (const [key, card] of cards) {
      if (keep.has(key)) continue;
      card.button.remove();
      card.line.remove();
      card.dot.remove();
      cards.delete(key);
    }
    const targets = [];
    for (const record of records) {
      const card = cards.get(record.key) ?? create(record);
      cards.set(record.key, card);
      card.record = record;
      card.at = project(record.point, camera, viewportSize);
      card.size = clamp(card.at.scale, SCALE_RANGE);
      const { button } = card;
      button.textContent = record.title;
      button.hidden = !card.at.visible;
      button.style.opacity = String(card.at.opacity);
      // Nearer cards lie over farther ones.
      button.style.zIndex = String(Math.round(card.at.k * 100) + (record.id === current ? 1000 : 0));
      button.tabIndex = card.at.k >= TAB_DEPTH ? 0 : -1;
      button.classList.toggle("mmdd-card--current", record.id === current);
      button.classList.toggle("mmdd-card--visited", visited.has(record.id) && record.id !== current);
      if (record.id === current) button.setAttribute("aria-current", "true");
      else button.removeAttribute("aria-current");
      if (card.at.visible) {
        targets.push({ id: record.key, x: card.at.x, y: card.at.y, width: CARD.width * card.size, height: CARD.height * card.size });
      }
    }
    physics.setTargets(targets);
    placeAll();
  }

  /** @returns {boolean} True while the cards still move. */
  function tick() {
    const moving = physics.step();
    placeAll();
    return moving;
  }

  function settle() {
    physics.settle();
    placeAll();
  }

  /**
   * Where a card is drawn now, or null when there is no card for the key.
   *
   * @param {string} key
   * @returns {?{x: number, y: number}}
   */
  function positionOf(key) {
    const card = cards.get(key);
    if (!card) return null;
    const { dx, dy } = physics.offset(key);
    return { x: card.at.x + dx, y: card.at.y + dy };
  }

  return { update, tick, settle, positionOf };
}
