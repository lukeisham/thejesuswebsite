#!/usr/bin/env node
// Writes frontend/assets/js/globe/land.js, the coastline that globe-view.js
// draws. Run it by hand with the path of Natural Earth ne_50m_land.geojson,
// which is not in the repo:
//   node api/scripts/build-globe-land.js <ne_50m_land.geojson>

const fs = require("fs");
const path = require("path");

const OUTPUT = path.resolve(__dirname, "..", "..", "frontend", "assets", "js", "globe", "land.js");

// Degrees. A globe a few hundred pixels wide shows nothing finer.
const TOLERANCE = 0.35;
// Square degrees. A smaller island is a speck, except in the open Pacific,
// where dropping it would leave an event in Fiji or Tonga over bare sea.
const MIN_AREA = 0.6;
const MIN_PACIFIC_AREA = 0.02;

function signedArea(ring) {
  return ring.reduce((sum, [x, y], i) => {
    const [px, py] = ring.at(i - 1);
    return sum + px * y - x * py;
  }, 0) / 2;
}

function distanceToSegment([x, y], [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}

// Douglas-Peucker on an open line.
function simplifyLine(points, tolerance) {
  let farthest = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const distance = distanceToSegment(points[i], points[0], points.at(-1));
    if (distance > farthest) [farthest, index] = [distance, i];
  }
  if (farthest <= tolerance) return [points[0], points.at(-1)];
  return [
    ...simplifyLine(points.slice(0, index + 1), tolerance).slice(0, -1),
    ...simplifyLine(points.slice(index), tolerance),
  ];
}

// A GeoJSON ring repeats its first point. It is split at the point farthest
// from the first, because a line with equal ends has no chord to measure from.
function simplifyRing(ring, tolerance) {
  const [x0, y0] = ring[0];
  const far = ring.reduce((best, [x, y], i) => {
    const distance = Math.hypot(x - x0, y - y0);
    return distance > best.distance ? { distance, i } : best;
  }, { distance: 0, i: 0 }).i;
  return [
    ...simplifyLine(ring.slice(0, far + 1), tolerance).slice(0, -1),
    ...simplifyLine(ring.slice(far), tolerance).slice(0, -1),
  ];
}

const isPacific = ([lng, lat]) => (lng > 150 || lng < -130) && Math.abs(lat) < 30;

const unitVector = ([lng, lat]) => {
  const [a, b] = [(lat * Math.PI) / 180, (lng * Math.PI) / 180];
  return [Math.cos(a) * Math.cos(b), Math.cos(a) * Math.sin(b), Math.sin(a)];
};
const cross = ([a, b, c], [d, e, f]) => [b * f - c * e, c * d - a * f, a * e - b * d];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// True when two great circle edges cross inside both.
function arcsCross(a, b, c, d) {
  const n = cross(a, b);
  const m = cross(c, d);
  if (dot(n, c) * dot(n, d) >= 0 || dot(m, a) * dot(m, b) >= 0) return false;
  // Both straddle the other's circle; they must also do so on the same side of the globe.
  return dot(n, c) * dot(m, a) < 0;
}

// The first two edges that cross, as [i, j] with i < j, or null. Edge i runs
// from point i to the next.
function firstCrossing(ring) {
  const v = ring.map(unitVector);
  const next = (i) => v[(i + 1) % v.length];
  for (let i = 0; i < v.length; i++) {
    for (let j = i + 2; j < v.length; j++) {
      if ((i > 0 || j < v.length - 1) && arcsCross(v[i], next(i), v[j], next(j))) return [i, j];
    }
  }
  return null;
}

/**
 * globe-projection.js closes a ring along the rim on the understanding that it
 * never crosses itself. One that does can fill the whole disc.
 *
 * @param {number[][]} ring - [lng, lat] pairs.
 * @returns {boolean}
 */
const crossesItself = (ring) => firstCrossing(ring) !== null;

// Simplifying leaves a few small twists. Each is cut off by dropping the points
// of its shorter loop, which keeps the rest of the coast as coarse as it was.
function untwist(ring) {
  let points = ring;
  for (let found = firstCrossing(points); found; found = firstCrossing(points)) {
    const [i, j] = found;
    points = j - i <= points.length / 2
      ? [...points.slice(0, i + 1), ...points.slice(j + 1)]
      : points.slice(i + 1, j + 1);
  }
  return points;
}

const round = (ring, places) => ring
  .map((point) => point.map((n) => Math.round(n * 10 ** places) / 10 ** places))
  .filter(([x, y], i, all) => x !== all.at(i - 1)[0] || y !== all.at(i - 1)[1]);

// Simplified, rounded and wound counterclockwise, the direction that
// globe-projection.js closes a ring cut by the horizon. Null for a speck.
function prepareRing(ring) {
  const pacific = isPacific(ring[0]);
  if (Math.abs(signedArea(ring)) < (pacific ? MIN_PACIFIC_AREA : MIN_AREA)) return null;
  const tolerance = pacific ? TOLERANCE / 4 : TOLERANCE;
  const points = untwist(round(simplifyRing(ring, tolerance), 1));
  if (points.length < 3) return null;
  return signedArea(points) < 0 ? points.reverse() : points;
}

/**
 * @param {{features: Array<{geometry: {type: string, coordinates: any}}>}} geojson
 * @returns {{land: number[][][], lakes: number[][][]}} Rings of [lng, lat].
 */
function buildRings(geojson) {
  const polygons = geojson.features.flatMap(({ geometry }) =>
    geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates);
  const prepare = (rings) => rings.map(prepareRing).filter(Boolean);
  return {
    land: prepare(polygons.map(([outer]) => outer)),
    // An inner ring is a lake. It is drawn over the land in the sea colour.
    lakes: prepare(polygons.flatMap(([, ...inner]) => inner)),
  };
}

function main() {
  const source = process.argv[2];
  if (!source) {
    console.error("usage: node api/scripts/build-globe-land.js <ne_50m_land.geojson>");
    process.exit(1);
  }
  const { land, lakes } = buildRings(JSON.parse(fs.readFileSync(source, "utf8")));
  const text = [
    "// Generated by api/scripts/build-globe-land.js from Natural Earth (public",
    "// domain). Do not edit by hand. Rings of [lng, lat], wound counterclockwise.",
    "// globe-view.js draws LAKES over LAND in the sea colour.",
    "",
    `export const LAND = ${JSON.stringify(land)};`,
    `export const LAKES = ${JSON.stringify(lakes)};`,
    "",
  ].join("\n");
  fs.writeFileSync(OUTPUT, text);
  console.log(`wrote ${OUTPUT}: ${land.length} land rings, ${lakes.length} lakes, ${text.length} bytes`);
}

if (require.main === module) main();

module.exports = { buildRings, crossesItself };
