// Finds the named place markers in the hand-drawn art of a map SVG, so
// check-map-places.js can compare each one with the place's latitude and
// longitude. The furniture block that build-map-furniture.js writes is left
// out, because its key samples are circles with labels too.
//
// The art draws a place as one or more circles on one centre (a town dot, a
// ringed city, a hill), then its name as the next <text> in the same <g>,
// set beside the circle. A text that does not follow a circle in its own
// group, or sits further than NEAR font sizes from it, is a region, water
// or hill label, not a marker. A second text straight after a name is its
// halo copy and is skipped. If the art stops drawing places this way, this
// reader finds fewer markers, and api/tests/read-map-markers.test.js fails
// on the live maps.

const { currentFurniture } = require("../map-furniture/build-map-furniture");

const ELEMENT = /<circle\b[^>]*>|<text\b[^>]*>([\s\S]*?)<\/text>|<g\b[^>]*>|<\/g>/g;
const NEAR = 4;
const DEFAULT_FONT_SIZE = 10;
const ENTITIES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&apos;": "'" };

function attr(tag, name) {
  const match = tag.match(new RegExp(`\\s${name}="([^"]*)"`));
  return match ? match[1] : null;
}

function decode(text) {
  return text
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&[a-z]+;/g, (entity) => ENTITIES[entity] ?? entity)
    .trim();
}

function isBeside(textTag, centre) {
  const fontSize = Number(attr(textTag, "font-size")) || DEFAULT_FONT_SIZE;
  const dx = Number(attr(textTag, "x")) - centre.x;
  const dy = Number(attr(textTag, "y")) - centre.y;
  return Math.hypot(dx, dy) <= NEAR * fontSize;
}

/**
 * The named markers drawn in a map SVG's art, in document order.
 * @param {string} svg the whole SVG text
 * @returns {Array<{name: string, x: number, y: number}>} x and y are the
 *   marker's centre in viewBox units
 */
function readMapMarkers(svg) {
  const markers = [];
  let pending = null;

  for (const match of svg.replace(currentFurniture(svg) ?? "", "").matchAll(ELEMENT)) {
    const tag = match[0];
    if (tag.startsWith("<g") || tag.startsWith("</g")) {
      pending = null;
    } else if (tag.startsWith("<circle")) {
      const x = Number(attr(tag, "cx"));
      const y = Number(attr(tag, "cy"));
      if (!pending || pending.x !== x || pending.y !== y) pending = { x, y };
    } else if (pending) {
      const name = decode(match[1]);
      if (name && isBeside(tag, pending)) markers.push({ name, x: pending.x, y: pending.y });
      pending = null;
    }
  }
  return markers;
}

module.exports = { readMapMarkers };
