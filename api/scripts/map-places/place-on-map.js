#!/usr/bin/env node
// place-on-map.js — where to draw a place on the site maps. Give it a name
// from map-places.js, or a latitude and longitude, and it prints the viewBox
// position on every map whose bounds hold the point, the units to use in the
// art of frontend/assets/images/maps/<key>.svg.
//
// It also prints how many viewBox units make 1 km there, east–west and
// north–south. Each map is true, or nearly so, at its middle latitude, and
// the east–west stretch grows away from it, most on the Roman Empire map, so
// a label offset, a ring or a hill drawn to a size in km uses the figure for
// its direction at its own point. Positions come from api/lib/map-geo.js
// through map-position.js, which measures the stretch there, so they follow
// any change to a map's bounds, size or projection. check-map-places.js checks
// the result once it is drawn.
//
// Run:  npm run maps:place -- Capernaum          (from api/)
//       npm run maps:place -- 32.8811 35.5750    (latitude, then longitude)

const { MAP_VIEWBOXES, isInBounds } = require("../../lib/map-geo");
const { findPlace } = require("./map-places");
const { toViewBox, unitsPerKmAt } = require("./map-position");

const USAGE = "Usage: npm run maps:place -- <place name>   or   npm run maps:place -- <latitude> <longitude>";

/**
 * The position of a point on every map whose bounds hold it.
 * @param {number} lat
 * @param {number} lng
 * @returns {Array<{mapKey: string, x: number, y: number, unitsPerKm: {eastWest: number, northSouth: number}}>}
 */
function placeOnMaps(lat, lng) {
  return Object.keys(MAP_VIEWBOXES)
    .filter((mapKey) => isInBounds(mapKey, lat, lng))
    .map((mapKey) => ({ mapKey, ...toViewBox(mapKey, lat, lng), unitsPerKm: unitsPerKmAt(mapKey, lat, lng) }));
}

/**
 * Reads the command line: a place name, or a latitude and a longitude.
 * @param {string[]} args
 * @returns {{label: string, lat: number, lng: number}}
 * @throws {Error} when the arguments name no known place and are not two numbers
 */
function parsePlaceArgs(args) {
  const numbers = args.map(Number);
  if (args.length === 2 && numbers.every(Number.isFinite)) {
    return { label: `${numbers[0]}, ${numbers[1]}`, lat: numbers[0], lng: numbers[1] };
  }
  const name = args.join(" ");
  const place = name && findPlace(name);
  if (!place) throw new Error(name ? `No place "${name}" in api/scripts/map-places/map-places.js.\n${USAGE}` : USAGE);
  const note = place.note ? `; ${place.note}` : "";
  return { label: `${place.name} (${place.source}${note})`, lat: place.lat, lng: place.lng };
}

function main() {
  let point;
  try {
    point = parsePlaceArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
    return;
  }
  const spots = placeOnMaps(point.lat, point.lng);
  console.log(`${point.label}: latitude ${point.lat}, longitude ${point.lng}`);
  if (spots.length === 0) console.log("  on no map: outside the bounds of all five");
  for (const spot of spots) {
    console.log(
      `  ${spot.mapKey}: x ${spot.x.toFixed(1)}, y ${spot.y.toFixed(1)}; ` +
        `1 km = ${spot.unitsPerKm.eastWest.toFixed(2)} units east–west, ${spot.unitsPerKm.northSouth.toFixed(2)} north–south`,
    );
  }
}

module.exports = { placeOnMaps, parsePlaceArgs };

if (require.main === module) main();
