#!/usr/bin/env node
// check-map-places.js — the linter for places drawn on the site maps. For
// every named dot or ring in the art of frontend/assets/images/maps/<key>.svg
// it looks up the place's latitude and longitude in map-places.js, works out
// where the map's bounds and projection put it, and reports each place drawn
// too far from there, and each label it has no coordinates for. It exits
// non-zero when it reports any, and writes nothing.
//
// Four maps are drawn to viewBoxes that stretch them east–west, so a place
// drawn by eye, or moved by the same distance in every direction, lands in
// the wrong spot. The positions come from api/lib/map-geo.js through
// map-position.js: when a map is redrawn to new bounds or a new projection,
// this check names every place that has to move and where it goes.
//
// A place is off when it is more than TOLERANCE_UNITS from its position, so
// the gap can be seen at the map's own scale, and more than TOLERANCE_KM on
// the ground, the spread of an ancient site and of the sources for it.
//
// Run:  npm run maps:check-places   (from api/)

const fs = require("fs");
const path = require("path");
const { MAP_VIEWBOXES } = require("../../lib/map-geo");
const { MAPS_DIR } = require("../map-furniture/build-map-furniture");
const { findPlace } = require("./map-places");
const { readMapMarkers } = require("./read-map-markers");
const { toViewBox, kmBetween } = require("./map-position");

const TOLERANCE_UNITS = 3;
const TOLERANCE_KM = 1;

/**
 * Checks the drawn places of one map against their coordinates.
 * @param {string} mapKey
 * @param {string} svgText the map SVG
 * @returns {{checked: number, off: Array<{name: string, drawn: {x: number, y: number}, expected: {x: number, y: number}, units: number, km: number, source: string}>, unknown: string[]}}
 */
function checkMapPlaces(mapKey, svgText) {
  const off = [];
  const unknown = [];
  const markers = readMapMarkers(svgText);

  for (const marker of markers) {
    const place = findPlace(marker.name);
    if (!place) {
      unknown.push(marker.name);
      continue;
    }
    const expected = toViewBox(mapKey, place.lat, place.lng);
    const units = Math.hypot(expected.x - marker.x, expected.y - marker.y);
    const km = kmBetween(mapKey, marker, expected);
    if (units > TOLERANCE_UNITS && km > TOLERANCE_KM) {
      off.push({ name: marker.name, drawn: { x: marker.x, y: marker.y }, expected, units, km, source: place.source });
    }
  }
  return { checked: markers.length, off, unknown };
}

const fixed = (value) => value.toFixed(1);

function main() {
  let problems = 0;
  for (const mapKey of Object.keys(MAP_VIEWBOXES)) {
    const svgText = fs.readFileSync(path.join(MAPS_DIR, `${mapKey}.svg`), "utf8");
    const { checked, off, unknown } = checkMapPlaces(mapKey, svgText);
    problems += off.length + unknown.length;
    console.log(`${mapKey}: ${checked} places checked, ${off.length} off, ${unknown.length} without coordinates`);
    for (const place of off) {
      console.log(
        `  ${place.name}: drawn at ${fixed(place.drawn.x)}, ${fixed(place.drawn.y)}; belongs at ` +
          `${fixed(place.expected.x)}, ${fixed(place.expected.y)} (${fixed(place.units)} units, ${fixed(place.km)} km; ${place.source})`,
      );
    }
    for (const name of unknown) {
      console.log(`  ${name}: no row in api/scripts/map-places/map-places.js`);
    }
  }
  if (problems > 0) process.exitCode = 1;
}

module.exports = { checkMapPlaces, TOLERANCE_UNITS, TOLERANCE_KM };

if (require.main === module) main();
