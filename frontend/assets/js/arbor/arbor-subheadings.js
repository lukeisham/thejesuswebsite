/**
 * The sub-headings that head the columns of a branch, and where each one is.
 * They are not evidence records, so they have no card, edge or saved position
 * of their own: each is placed from the saved position of the branch's top
 * card. arbor-render.js draws them on the public page and
 * admin/assets/js/admin-arbor-subheadings.js in the editor, so both show
 * the same columns.
 *
 * @module arbor/arbor-subheadings
 */

import { NODE_WIDTH, H_GAP } from "./arbor-geometry.js";

/** From the top card's saved y to the sub-heading's. Cards start below it. */
const DROP = 140;

const PITCH = NODE_WIDTH + H_GAP;

// Keyed by the slug of the branch's top evidence record. Each entry is a name
// and the number of card columns that it covers, left to right. The saved card
// positions are laid out against these columns, so a change here moves the
// headings away from their cards.
const BRANCH_SUBHEADINGS = new Map([
  [
    "the-sceptre-of-judah",
    [
      ["Family of Jesus", 2],
      ["The birth and John the Baptist", 1],
      ["The Twelve and their families", 1],
      ["Followers and friends", 1],
      ["The healed and their families", 1],
      ["People he met", 2],
      ["Rulers and their households", 1],
      ["Priests and teachers", 1],
      ["The trial and the cross", 1],
    ],
  ],
]);

/**
 * The sub-headings of the branch under one card, centred on that card.
 *
 * @param {string} slug - Slug of the branch's top card.
 * @param {number} topX - Its saved x.
 * @param {number} topY - Its saved y.
 * @returns {Array<{text: string, x: number, y: number, width: number}>} Left
 *   edge, top and width of each column; empty for a card with no sub-headings.
 */
export function subheadingColumns(slug, topX, topY) {
  const groups = BRANCH_SUBHEADINGS.get(slug) ?? [];
  const total = groups.reduce((sum, [, columns]) => sum + columns, 0) * PITCH - H_GAP;
  let x = topX + NODE_WIDTH / 2 - total / 2;
  return groups.map(([text, columns]) => {
    const column = { text, x, y: topY + DROP, width: columns * PITCH - H_GAP };
    x += columns * PITCH;
    return column;
  });
}
