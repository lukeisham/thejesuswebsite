// The scale bars of the map key, worked out from the bounds that each map is
// drawn to. MAP_BBOXES and MAP_VIEWBOXES in api/lib/map-geo.js are the source:
// if a map is redrawn to new bounds, its bars follow with no edit here.
//
// The maps are equirectangular (plate carrée), and each is stretched to its
// own viewBox, so one viewBox unit is a different distance north–south and
// east–west. North–south the scale holds over the whole map; east–west it
// holds only at one latitude. When the two differ by more than
// ONE_BAR_TOLERANCE, the key shows a bar for each direction, so neither
// misleads a reader.

const { MAP_BBOXES, MAP_VIEWBOXES } = require("../../lib/map-geo");

const ONE_BAR_TOLERANCE = 0.03;
const KM_PER_MILE = 1.609344;

const PAPER_MM = { A4: { width: 210, height: 297 }, A3: { width: 297, height: 420 } };
// Most printers leave the outer 4 to 6 mm of a sheet blank, so a map must fit
// inside this margin on every side or the printer shrinks it off its ratio.
const PRINT_MARGIN_MM = 10;

/** Length in km of one degree of latitude at latitude phi (WGS84). */
function kmPerDegreeLat(phiDeg) {
  const phi = (phiDeg * Math.PI) / 180;
  return (111132.954 - 559.822 * Math.cos(2 * phi) + 1.175 * Math.cos(4 * phi)) / 1000;
}

/** Length in km of one degree of longitude at latitude phi (WGS84). */
function kmPerDegreeLon(phiDeg) {
  const phi = (phiDeg * Math.PI) / 180;
  return (111412.84 * Math.cos(phi) - 93.5 * Math.cos(3 * phi) + 0.118 * Math.cos(5 * phi)) / 1000;
}

/** The largest 1, 2 or 5 times a power of ten that is at most `limit`. */
function roundDown125(limit) {
  const power = 10 ** Math.floor(Math.log10(limit));
  for (const step of [5, 2, 1]) {
    if (step * power <= limit) return step * power;
  }
  return power;
}

/**
 * viewBox units per km of a map, north–south and east–west (at the map's
 * middle latitude).
 * @param {string} mapKey
 * @param {{width: number, height: number}} [box] the box the bars are drawn in;
 *   build-map-furniture.js passes the smaller box of a map whose furniture is
 *   drawn small and enlarged (`scale` in map-furniture-config.js)
 * @returns {{northSouth: number, eastWest: number, midLat: number}}
 */
function unitsPerKm(mapKey, box = MAP_VIEWBOXES[mapKey]) {
  const bbox = MAP_BBOXES[mapKey];
  if (!bbox || !box) throw new Error(`No bounds for map "${mapKey}" in api/lib/map-geo.js.`);
  const midLat = (bbox.lat_min + bbox.lat_max) / 2;
  const northSouthKm = (bbox.lat_max - bbox.lat_min) * kmPerDegreeLat(midLat);
  const eastWestKm = (bbox.lon_max - bbox.lon_min) * kmPerDegreeLon(midLat);
  return { northSouth: box.height / northSouthKm, eastWest: box.width / eastWestKm, midLat };
}

/**
 * The bars for a map's key: one round length that fits `maxWidth`, drawn
 * once per direction that needs its own bar.
 * @param {string} mapKey
 * @param {number} maxWidth widest bar, in viewBox units
 * @param {{width: number, height: number}} [box] as for unitsPerKm
 * @returns {{distance: number, unit: string, miles: string, caption: string, segments: number, bars: Array<{direction: string, width: number}>}}
 */
function scaleBars(mapKey, maxWidth, box = MAP_VIEWBOXES[mapKey]) {
  const { northSouth, eastWest, midLat } = unitsPerKm(mapKey, box);
  const oneBar = Math.abs(eastWest / northSouth - 1) <= ONE_BAR_TOLERANCE;
  const widest = oneBar ? (northSouth + eastWest) / 2 : Math.max(northSouth, eastWest);
  const km = roundDown125(maxWidth / widest);
  const leading = km / 10 ** Math.floor(Math.log10(km));
  const metres = km < 1;
  const distance = metres ? km * 1000 : km;
  const unit = metres ? "m" : "km";
  const miles = formatMiles(km / KM_PER_MILE);
  const bars = oneBar
    ? [{ direction: "", width: km * ((northSouth + eastWest) / 2) }]
    : [
        { direction: "N–S", width: km * northSouth },
        { direction: "E–W", width: km * eastWest },
      ];
  const caption = oneBar
    ? `Scale · ${distance} ${unit} ≈ ${miles}`
    : `Scale · ${distance} ${unit} ≈ ${miles} · E–W at ${Math.round(midLat * 2) / 2}° N`;
  return { distance, unit, miles, caption, segments: leading === 2 ? 4 : 5, bars };
}

/**
 * The size a map prints at so that 1 mm on paper is `print.ratio` mm on the
 * ground. build-map-furniture.js writes it as the SVG's width and height in
 * mm, and the key states the ratio. It uses the same average of the two
 * directions as the single scale bar, so the ratio and the bar agree.
 * @param {string} mapKey
 * @param {{paper: string, ratio: number}} print from map-furniture-config.js
 * @returns {{width: number, height: number, ratio: number, paper: string, metresPerMm: number}} width and height in mm
 */
function printSize(mapKey, print) {
  const { northSouth, eastWest } = unitsPerKm(mapKey);
  if (Math.abs(eastWest / northSouth - 1) > ONE_BAR_TOLERANCE) {
    throw new Error(`Map "${mapKey}" measures differently north–south and east–west, so no one printed ratio holds on it.`);
  }
  const paper = PAPER_MM[print.paper];
  if (!paper) throw new Error(`Map "${mapKey}": no paper size "${print.paper}". Use one of ${Object.keys(PAPER_MM).join(", ")}.`);
  const mmPerUnit = 1e6 / (((northSouth + eastWest) / 2) * print.ratio);
  const { width: units, height: unitsHigh } = MAP_VIEWBOXES[mapKey];
  const width = units * mmPerUnit;
  const height = unitsHigh * mmPerUnit;
  const roomShort = paper.width - 2 * PRINT_MARGIN_MM;
  const roomLong = paper.height - 2 * PRINT_MARGIN_MM;
  const fits = Math.max(width, height) <= roomLong && Math.min(width, height) <= roomShort;
  if (!fits) {
    throw new Error(`Map "${mapKey}" prints ${width.toFixed(0)} × ${height.toFixed(0)} mm at 1:${print.ratio}, larger than ${print.paper} inside ${PRINT_MARGIN_MM} mm margins. Choose a larger ratio or paper.`);
  }
  return { width, height, ratio: print.ratio, paper: print.paper, metresPerMm: print.ratio / 1000 };
}

/** 12500 as "12,500", the way a map writes a ratio. */
function formatRatio(ratio) {
  return String(ratio).replace(/\B(?=(\d{3})+$)/g, ",");
}

function formatMiles(miles) {
  if (miles >= 10) return `${Math.round(miles)} mi`;
  if (miles >= 1) return `${Number(miles.toFixed(1))} mi`;
  return `${Number(miles.toFixed(2))} mi`;
}

module.exports = { scaleBars, unitsPerKm, printSize, formatRatio, kmPerDegreeLat, kmPerDegreeLon, ONE_BAR_TOLERANCE };
