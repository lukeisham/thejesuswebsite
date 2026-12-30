/**
 * The geometry of the globe: an orthographic projection into a square of
 * VIEW_SIZE units. globe-view.js draws with it. A ring is an array of
 * [lng, lat], wound counterclockwise, as api/scripts/build-globe-land.js writes
 * the coastline and circleRing() writes a region.
 *
 * A projected vector is [x, y, z]: x to the right, y up, z towards the reader,
 * so z below 0 is the far side.
 *
 * @module globe-projection
 */

export const VIEW_SIZE = 400;
export const CENTRE = VIEW_SIZE / 2;
// Short of the edge, so the rim line is not clipped.
export const RADIUS = CENTRE - 4;

const EARTH_RADIUS_KM = 6371;
const ARC_STEP = 0.05;
const TAU = 2 * Math.PI;
// Radians. Rounding can put an entry a hair behind the exit it equals, which
// would read as a whole turn of the rim.
const SAME_ANGLE = 1e-6;

const radians = (degrees) => (degrees * Math.PI) / 180;
const degrees = (angle) => (angle * 180) / Math.PI;

/**
 * @param {number} lat0 - The latitude that faces the reader.
 * @param {number} lng0 - The longitude that faces the reader.
 * @returns {(lat: number, lng: number) => number[]}
 */
export function projector(lat0, lng0) {
  const sin0 = Math.sin(radians(lat0));
  const cos0 = Math.cos(radians(lat0));
  return (lat, lng) => {
    const sin = Math.sin(radians(lat));
    const cos = Math.cos(radians(lat));
    const delta = radians(lng - lng0);
    return [
      cos * Math.sin(delta),
      cos0 * sin - sin0 * cos * Math.cos(delta),
      sin0 * sin + cos0 * cos * Math.cos(delta),
    ];
  };
}

/**
 * @param {number[]} vector - From a projector.
 * @returns {number[]} [x, y] in view units.
 */
export const screenPoint = ([x, y]) => [CENTRE + RADIUS * x, CENTRE - RADIUS * y];

const pair = (point) => point.map((n) => n.toFixed(1)).join(" ");
const rimPoint = (angle) => screenPoint([Math.cos(angle), Math.sin(angle)]);
const closedPath = (points) => `M${points.map(pair).join("L")}Z`;

/**
 * An open line, such as a grid line, with its far side left out.
 *
 * @param {number[][]} points - [lat, lng] pairs.
 * @param {(lat: number, lng: number) => number[]} project
 * @returns {string} Path data.
 */
export function linePath(points, project) {
  let path = "";
  let last = null;
  for (const [lat, lng] of points) {
    const vector = project(lat, lng);
    const near = vector[2] >= 0;
    const wasNear = last !== null && last[2] >= 0;
    // Carried to the rim, or the line's end jumps as the globe turns.
    const edge = last !== null && near !== wasNear ? rimPoint(rimAngle(last, vector)) : null;
    if (near) path += edge ? `M${pair(edge)}L${pair(screenPoint(vector))}` : `${wasNear ? "L" : "M"}${pair(screenPoint(vector))}`;
    else if (edge) path += `L${pair(edge)}`;
    last = vector;
  }
  return path;
}

// Where the edge from a to b, one on each side, meets the rim.
function rimAngle(a, b) {
  const f = a[2] / (a[2] - b[2]);
  return Math.atan2(a[1] + f * (b[1] - a[1]), a[0] + f * (b[0] - a[0]));
}

// The parts of a ring on the near side, each from the rim angle where it comes
// into view to the angle where it leaves.
function nearChains(vectors) {
  const start = vectors.findIndex((v) => v[2] < 0);
  const ring = [...vectors.slice(start), ...vectors.slice(0, start)];
  const chains = [];
  let chain = null;
  for (let i = 1; i <= ring.length; i++) {
    const a = ring[i - 1];
    const b = ring[i % ring.length];
    if ((a[2] < 0) !== (b[2] < 0)) {
      const angle = rimAngle(a, b);
      if (a[2] < 0) chain = { in: angle, points: [rimPoint(angle)] };
      else {
        chain.points.push(rimPoint(angle));
        chains.push({ ...chain, out: angle });
        chain = null;
      }
    }
    if (b[2] >= 0 && chain) chain.points.push(screenPoint(b));
  }
  return chains;
}

// Joins the chains along the rim. The rings run counterclockwise, so the land
// that leaves at one angle comes back at the next entry counterclockwise.
function joinAlongRim(chains) {
  const left = new Set(chains);
  let path = "";
  for (const first of chains) {
    if (!left.has(first)) continue;
    const points = [];
    let chain = first;
    while (left.has(chain)) {
      left.delete(chain);
      points.push(...chain.points);
      const out = chain.out;
      const gap = (next) => (next.in - out + SAME_ANGLE + 2 * TAU) % TAU;
      chain = chains.reduce((best, next) => (gap(next) < gap(best) ? next : best));
      for (let a = ARC_STEP; a < gap(chain); a += ARC_STEP) points.push(rimPoint(out + a));
    }
    path += closedPath(points);
  }
  return path;
}

/**
 * The visible part of filled rings, cut at the horizon.
 *
 * @param {number[][][]} rings
 * @param {(lat: number, lng: number) => number[]} project
 * @returns {string} Path data.
 */
export function areaPath(rings, project) {
  return rings.map((ring) => {
    const vectors = ring.map(([lng, lat]) => project(lat, lng));
    if (vectors.every((v) => v[2] >= 0)) return closedPath(vectors.map(screenPoint));
    return joinAlongRim(nearChains(vectors));
  }).join("");
}

/**
 * The points at one distance from a place, as a counterclockwise ring.
 *
 * @param {number} lat
 * @param {number} lng
 * @param {number} km
 * @returns {number[][]} [lng, lat] pairs.
 */
export function circleRing(lat, lng, km) {
  const d = km / EARTH_RADIUS_KM;
  const p = radians(lat);
  return Array.from({ length: 60 }, (_, i) => {
    // Bearings run backwards: a falling compass bearing goes counterclockwise.
    const bearing = radians(360 - i * 6);
    const p2 = Math.asin(Math.sin(p) * Math.cos(d) + Math.cos(p) * Math.sin(d) * Math.cos(bearing));
    const turn = Math.atan2(
      Math.sin(bearing) * Math.sin(d) * Math.cos(p),
      Math.cos(d) - Math.sin(p) * Math.sin(p2),
    );
    return [lng + degrees(turn), degrees(p2)];
  });
}
