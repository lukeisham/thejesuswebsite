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

// Keyed by the slug of the branch's top evidence record. One name for each card
// chain of the branch, left to right. The saved card positions are laid out
// against these columns, so a change here moves the headings away from their
// cards.
const BRANCH_SUBHEADINGS = new Map([
  [
    "the-sceptre-of-judah",
    [
      "Family and birth",
      "The Twelve and followers",
      "The healed",
      "Gentiles and Samaritans",
      "Children and others he met",
      "Rulers, priests and the trial",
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
  const names = BRANCH_SUBHEADINGS.get(slug) ?? [];
  const left = topX + NODE_WIDTH / 2 - (names.length * PITCH - H_GAP) / 2;
  return names.map((text, index) => ({
    text,
    x: left + index * PITCH,
    y: topY + DROP,
    width: NODE_WIDTH,
  }));
}
