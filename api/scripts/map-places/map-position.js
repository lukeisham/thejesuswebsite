// Where a latitude and longitude falls on a map, in the viewBox units the art
// is drawn in, and how far apart two drawn points are on the ground. Used by
// place-on-map.js and check-map-places.js.
//
// Every position goes through latLngToPercent() and percentToLatLng() in
// api/lib/map-geo.js, the sums the pin API uses, and MAP_VIEWBOXES, so a map
// redrawn to new bounds or a new projection there moves these answers with
// it. Nothing here assumes the maps are equirectangular: the stretch of a
// map is measured from those sums at the point asked about. Each map is true,
// or nearly so, at its middle latitude, and the east–west stretch grows away
// from it, most on the Roman Empire map.

const {
  MAP_VIEWBOXES,
  latLngToPercent,
  percentToLatLng,
  getBBox,
} = require("../../lib/map-geo");
const { kmPerDegreeLat, kmPerDegreeLon } = require("../map-furniture/furniture-scale");

// A step of one tenth of the map keeps the 0.01% rounding of latLngToPercent
// below 0.1% of the measured stretch.
const STEP_FRACTION = 0.1;

/**
 * The viewBox position of a latitude and longitude on a map.
 * @param {string} mapKey
 * @param {number} lat
 * @param {number} lng
 * @returns {{x: number, y: number}}
 */
function toViewBox(mapKey, lat, lng) {
  const box = MAP_VIEWBOXES[mapKey];
  const percent = latLngToPercent(mapKey, lat, lng);
  return { x: (percent.x / 100) * box.width, y: (percent.y / 100) * box.height };
}

/**
 * The latitude and longitude of a viewBox position on a map.
 * @param {string} mapKey
 * @param {number} x
 * @param {number} y
 * @returns {{lat: number, lng: number}}
 */
function fromViewBox(mapKey, x, y) {
  const box = MAP_VIEWBOXES[mapKey];
  return percentToLatLng(mapKey, (x / box.width) * 100, (y / box.height) * 100);
}

/**
 * viewBox units per km at one point of a map, east–west and north–south.
 * On a stretched map the two differ, so an offset or a shape drawn to
 * scale uses the one for its direction.
 * @param {string} mapKey
 * @param {number} lat
 * @param {number} lng
 * @returns {{eastWest: number, northSouth: number}}
 */
function unitsPerKmAt(mapKey, lat, lng) {
  const bbox = getBBox(mapKey);
  const lngStep = (bbox.lon_max - bbox.lon_min) * STEP_FRACTION;
  const latStep = (bbox.lat_max - bbox.lat_min) * STEP_FRACTION;
  const here = toViewBox(mapKey, lat, lng);
  const east = toViewBox(mapKey, lat, lng + lngStep);
  const north = toViewBox(mapKey, lat + latStep, lng);
  return {
    eastWest: Math.hypot(east.x - here.x, east.y - here.y) / (lngStep * kmPerDegreeLon(lat)),
    northSouth: Math.hypot(north.x - here.x, north.y - here.y) / (latStep * kmPerDegreeLat(lat)),
  };
}

/**
 * The distance on the ground, in km, between two viewBox positions on a map.
 * @param {string} mapKey
 * @param {{x: number, y: number}} a
 * @param {{x: number, y: number}} b
 * @returns {number}
 */
function kmBetween(mapKey, a, b) {
  const from = fromViewBox(mapKey, a.x, a.y);
  const to = fromViewBox(mapKey, b.x, b.y);
  const midLat = (from.lat + to.lat) / 2;
  return Math.hypot(
    (to.lng - from.lng) * kmPerDegreeLon(midLat),
    (to.lat - from.lat) * kmPerDegreeLat(midLat),
  );
}

module.exports = { toViewBox, fromViewBox, unitsPerKmAt, kmBetween };
