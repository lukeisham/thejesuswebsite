// The latitude and longitude lines of a site map. build-map-furniture.js
// draws them first in the furniture block, so they lie over the art and under
// the key and title. The maps are equirectangular (docs/maps/README.md,
// section 2), so every line is straight and sits where latLngToPercent() in
// api/lib/map-geo.js would put a pin on it; the bounds come from MAP_BBOXES
// and the spacing from `graticule.minutes` in map-furniture-config.js.

const { MAP_BBOXES, MAP_VIEWBOXES } = require("../../lib/map-geo");
const { PALETTE, n, text } = require("./furniture-symbols");

/** The inner rule of the frame, where the lines stop and the labels sit. */
const INSET = 16;
const LABEL = { size: 7.5, gap: 3 };
const LINE = `stroke="${PALETTE.rule}" stroke-width="0.4" stroke-opacity="0.45"`;
/** A line this close to the frame is left out, so it does not double the frame rule. */
const MIN_FRAME_GAP = 6;

/**
 * Every multiple of `step` strictly inside (low, high), counted in seconds of arc
 * so that steps like 30″ add up without floating-point drift.
 */
function multiplesInside(low, high, stepMinutes) {
  const step = Math.round(stepMinutes * 60);
  const first = Math.floor((low * 3600) / step) + 1;
  const out = [];
  for (let s = first * step; s < high * 3600; s += step) out.push(s);
  return out;
}

/**
 * Write a whole number of seconds of arc as degrees, minutes and seconds.
 * @param {number} seconds signed
 * @param {"N"|"E"} positive hemisphere letter for a positive value
 * @returns {string} e.g. 35°15′E, 31°46′30″N, 5°W, 0°
 */
function formatAngle(seconds, positive) {
  if (seconds === 0) return "0°";
  const hemisphere = seconds > 0 ? positive : positive === "N" ? "S" : "W";
  const total = Math.abs(seconds);
  const deg = Math.floor(total / 3600);
  const min = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  return `${deg}°${min || sec ? `${min}′` : ""}${sec ? `${sec}″` : ""}${hemisphere}`;
}

function labelStyle(anchor) {
  return { size: LABEL.size, italic: true, fill: PALETTE.rule, anchor, halo: PALETTE.paper };
}

/**
 * The graticule of one map: a line for each meridian and parallel at the
 * configured spacing, named at both ends.
 * @param {string} mapKey a key of MAP_BBOXES and MAP_VIEWBOXES
 * @param {{minutes: number}} graticule spacing in minutes of arc
 * @param {{width: number, height: number}} [box] the box the lines are drawn in;
 *   build-map-furniture.js passes a smaller one when the furniture is enlarged
 * @returns {string} SVG
 */
function drawGraticule(mapKey, graticule, box = MAP_VIEWBOXES[mapKey]) {
  const { lon_min, lon_max, lat_min, lat_max } = MAP_BBOXES[mapKey];
  const { width, height } = box;
  const right = width - INSET;
  const bottom = height - INSET;
  const parts = [];

  for (const s of multiplesInside(lon_min, lon_max, graticule.minutes)) {
    const x = ((s / 3600 - lon_min) / (lon_max - lon_min)) * width;
    if (x - INSET < MIN_FRAME_GAP || right - x < MIN_FRAME_GAP) continue;
    const name = formatAngle(s, "E");
    parts.push(`<line x1="${n(x)}" y1="${INSET}" x2="${n(x)}" y2="${bottom}" ${LINE}/>`);
    parts.push(text(x, INSET + LABEL.gap + LABEL.size, name, labelStyle("middle")));
    parts.push(text(x, bottom - LABEL.gap, name, labelStyle("middle")));
  }
  for (const s of multiplesInside(lat_min, lat_max, graticule.minutes)) {
    const y = ((lat_max - s / 3600) / (lat_max - lat_min)) * height;
    if (y - INSET < MIN_FRAME_GAP || bottom - y < MIN_FRAME_GAP) continue;
    const name = formatAngle(s, "N");
    parts.push(`<line x1="${INSET}" y1="${n(y)}" x2="${right}" y2="${n(y)}" ${LINE}/>`);
    parts.push(text(INSET + LABEL.gap, y - LABEL.gap, name, labelStyle("start")));
    parts.push(text(right - LABEL.gap, y - LABEL.gap, name, labelStyle("end")));
  }
  return [`<g id="map-graticule">`, ...parts, "</g>"].join("\n");
}

module.exports = { drawGraticule, formatAngle, multiplesInside };
