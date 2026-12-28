/**
 * The names of a branch's card chains. They are not evidence records, so they
 * have no card, edge or saved position of their own. arbor-render.js names the
 * public page's lanes with laneNames(), and the arbor editor
 * (admin/assets/js/admin-arbor-subheadings.js) heads its columns with
 * subheadingColumns(), placed from the saved position of the branch's top card.
 *
 * @module arbor/arbor-subheadings
 */

import { NODE_WIDTH, H_GAP } from "./arbor-geometry.js";

/** From the top card's saved y to the sub-heading's. Cards start below it. */
const DROP = 140;

const PITCH = NODE_WIDTH + H_GAP;

// Keyed by the slug of the branch's top evidence record. One name for each card
// chain of the branch, in the order of the links from the top card, which is
// the order of the public lanes (arbor-lanes.js) and the editor's columns, left
// to right. The editor's saved card positions are laid out against the columns,
// so a change here moves its headings away from their cards.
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
  [
    // The nine event groups of D-268, from A.T. Robertson's harmony.
    "the-pre-incarnation",
    [
      "Birth and childhood",
      "Beginnings of the ministries",
      "Great Galilean ministry",
      "Training of the Twelve",
      "Later Judean and Perean",
      "Last ministry in Jerusalem",
      "In the shadow with Jesus",
      "Arrest, trial, crucifixion, burial",
      "Resurrection and ascension",
    ],
  ],
  ["sermon-nazareth-synagogue", ["Parables", "Sermons", "Discourses", "Aphorisms"]],
  [
    "jesuss-own-resurrection",
    ["Healings", "Exorcisms", "Raising the dead", "Power over nature", "Ascension and Pentecost"],
  ],
  [
    "jerusalem",
    [
      "Lands and regions",
      "Towns of Judea",
      "Towns of Galilee",
      "Towns beyond Judea and Galilee",
      "Faraway places",
      "Waters, hills and wilderness",
      "Sites in Jerusalem",
      "Houses and other spots",
    ],
  ],
  [
    "cross",
    [
      "Clothing and cloth",
      "Food and drink",
      "Money and treasure",
      "Worship, anointing and burial",
      "Home and daily life",
      "Weapons, bonds and the Passion",
      "Outdoors and at sea",
    ],
  ],
  ["angel-of-the-lord", ["Angels", "Moses and Elijah", "Satan and unclean spirits"]],
]);

/**
 * The lane names of the branch under one card, top lane first.
 *
 * @param {string} slug - Slug of the branch's top card.
 * @returns {Array<string>} Empty for a card with no names.
 */
export function laneNames(slug) {
  return BRANCH_SUBHEADINGS.get(slug) ?? [];
}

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
  const names = laneNames(slug);
  const left = topX + NODE_WIDTH / 2 - (names.length * PITCH - H_GAP) / 2;
  return names.map((text, index) => ({
    text,
    x: left + index * PITCH,
    y: topY + DROP,
    width: NODE_WIDTH,
  }));
}
