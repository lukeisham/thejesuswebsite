// The engraver behind the reference drawings of style guide §15.52. survey.mjs, flick.mjs and
// witness.mjs build a Scene with it, and figures.mjs adds the people. A scene is modelled in metres
// (x east, y north, z up) and seen from the south. The model gives form, and three passes turn it
// into one SVG: washes, streamlines that follow each surface, and outlines.
import { writeFileSync } from "node:fs";
import { join } from "node:path";

// Style guide §15.29. A change there must be copied here.
export const C = {
  paper: "#f1e9d6", ink: "#3d3024", inkLight: "#7a6650", figureInk: "#4a3424", skin: "#a88468",
  sky: "#a9c0c6", hill: "#7f93a6", green: "#8ea083", earth: "#cdb58a", stone: "#dcc79c", tile: "#b97b5c",
  gold: "#ffd36b", inkEdge: "#2a1d12", veil: "#1b1612",
  garments: ["#8c5a48", "#66788a", "#a58a58", "#6f7d5c"], tunic: "#e8dfc8", mantle: "#d6c7a4",
};
const RES = 4, N = 1000 * RES, K = RES / 3; // K keeps every pen measure the same at any resolution.

const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
/** Blend two hex colours. @param {string} a @param {string} b @param {number} t Share of b, 0 to 1. @returns {string} */
export const mix = (a, b, t) => { const [p, q] = [rgb(a), rgb(b)]; return "#" + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, "0")).join(""); };
/** @param {number} v @param {number} [a] @param {number} [b] @returns {number} v held between a and b. */
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
/** @param {number} a @param {number} b @param {number} v @returns {number} An eased 0 to 1 as v goes from a to b. */
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** @param {number} seed @returns {() => number} The same run of numbers for the same seed, so a drawing repeats exactly. */
export function randomFrom(seed) {
  let a = seed;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** @param {number} x @param {number} [y] @param {number} [z] @returns {number} A fixed value from 0 to 1 for whole numbers. */
export function hash(x, y = 0, z = 0) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 2147483647 ^ 91138233);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Smooth noise from -1 to 1. @param {number} x @param {number} y @param {number} [z] @returns {number} */
export function noise(x, y, z = 0) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  const s = (t) => t * t * t * (t * (t * 6 - 15) + 10), u = s(x - i), v = s(y - j), w = s(z - k);
  const layer = (kk) => { const a = hash(i, j, kk), b = hash(i + 1, j, kk), c = hash(i, j + 1, kk), d = hash(i + 1, j + 1, kk); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
  const n = w === 0 ? layer(k) : layer(k) * (1 - w) + layer(k + 1) * w;
  return n * 2 - 1;
}
/** Layered noise. @param {number} x @param {number} y @param {number} [octaves] @returns {number} */
export function fbm(x, y, octaves = 5) {
  let sum = 0, amp = .5;
  for (let i = 0; i < octaves; i++) { sum += amp * noise(x, y, i * 7); const t = x * 1.6 - y * 1.2; y = x * 1.2 + y * 1.6; x = t; amp *= .5; }
  return sum;
}

// ---- distance shapes -------------------------------------------------------------------------
/** Distance to a rounded limb. @param {number} x @param {number} y @param {number} z @param {number[]} c Two ends and their radii. @returns {number} */
export const cap = (x, y, z, c) => {
  const [ax, ay, az, bx, by, bz, ra, rb] = c, dx = bx - ax, dy = by - ay, dz = bz - az;
  const h = clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz || 1));
  return Math.hypot(x - ax - dx * h, y - ay - dy * h, z - az - dz * h) - ra - (rb - ra) * h;
};
/** Distance to a box at the origin. @param {number} x @param {number} y @param {number} z @param {number} a @param {number} b @param {number} c Half sizes. @param {number} [r] Corner radius. @returns {number} */
export const box = (x, y, z, a, b, c, r = 0) => {
  const p = Math.abs(x) - a + r, q = Math.abs(y) - b + r, s = Math.abs(z) - c + r;
  return Math.hypot(Math.max(p, 0), Math.max(q, 0), Math.max(s, 0)) + Math.min(Math.max(p, q, s), 0) - r;
};
/** Join two distances with a soft seam. @param {number} a @param {number} b @param {number} k @returns {number} */
export const melt = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };

/** Rough stone courses. @param {number} a @param {number} z @param {number} seed @param {number} course @param {number} wide @param {number} bare @returns {number} The stone's number, or 0 where plaster hides it. */
export function masonry(a, z, seed, course, wide, bare) {
  if (noise(a * .8 + seed, z * .9, seed) < bare) return 0;
  const zz = z + .06 * course * noise(a * 2, z * 2, seed) * 4, row = Math.floor(zz / course);
  let u = a / wide + hash(row, seed) * 3, col = Math.floor(u);
  if (u - col > .45 + .5 * hash(row, col, seed)) col += .5;
  return 1 + ((row * 512 + Math.floor(col * 2)) & 0xffff);
}

// ---- the model -------------------------------------------------------------------------------
export class Scene {
  constructor({ scale, tilt, cx = 500, cy }) {
    const a = tilt * Math.PI / 180;
    Object.assign(this, { scale, cx, cy, sin: Math.sin(a), cos: Math.cos(a), px: scale * RES, count: 1 });
    this.depth = new Float32Array(N * N).fill(1e9);
    this.normal = [0, 1, 2].map(() => new Float32Array(N * N));
    this.id = new Int32Array(N * N); this.tex = new Int32Array(N * N); this.look = new Uint16Array(N * N); this.angle = new Float32Array(N * N).fill(9);
    this.bias = new Float32Array(N * N);
    this.looks = [{ colour: C.paper, ink: C.ink }]; this.names = new Map(); this.marks = []; this.calm = [];
  }
  /** Drawing units of a place in metres. */
  at(x, y, z = 0) { return [this.cx + this.scale * x, this.cy - this.scale * (y * this.sin + z * this.cos)]; }
  /** A material. `rot` turns its lines, `len` sets their length, `dense` how soon they start. */
  material(colour, { ink = C.ink, rot = 0, len = 1, dense = 0, cross = false, flat = false, weight = 1 } = {}) {
    const key = [colour, ink, rot, len, dense, cross, flat, weight].join();
    if (!this.names.has(key)) { this.names.set(key, this.looks.length); this.looks.push({ colour, ink, rot, len, dense, cross, flat, weight }); }
    return this.names.get(key);
  }
  put(i, t, n, id, s) {
    this.depth[i] = t; for (let k = 0; k < 3; k++) this.normal[k][i] = n[k];
    this.id[i] = id; this.look[i] = s.look; this.tex[i] = s.tex ?? 0; this.angle[i] = s.angle ?? 9; this.bias[i] = s.bias ?? 0;
  }
  /** Ground as a height function, drawn column by column from the front. */
  ground(height, shade, near, far) {
    this.height = height;
    const step = .45 / this.px, e = 1 / this.px;
    for (let c = 0; c < N; c++) {
      const x = ((c + .5) / RES - this.cx) / this.scale;
      let top = N, py = near, pr = N + 1;
      for (let y = near; y < far && top > 0; y += step) {
        const z = height(x, y), r = (this.cy - this.scale * (y * this.sin + z * this.cos)) * RES;
        while (top > 0 && top - .5 >= r) {
          top--;
          const yy = pr > r ? py + (y - py) * clamp((pr - top - .5) / (pr - r)) : y, h = height(x, yy);
          let nx = height(x - e, yy) - height(x + e, yy), ny = height(x, yy - e) - height(x, yy + e), nz = 2 * e;
          const l = Math.hypot(nx, ny, nz), n = [nx / l, ny / l, nz / l];
          this.put(top * N + c, yy * this.cos - h * this.sin, n, 1, shade(x, yy, h, n));
        }
        py = y; pr = r;
      }
    }
  }
  /** One solid. `solid(x,y,z)` gives [distance, part], and `shade` its look at a point. */
  solid(solid, [bx, by, bz], [hx, hy, hz], shade) {
    const id = ++this.count * 16, [sx, sy] = this.at(bx, by, bz), reach = hy * this.sin + hz * this.cos, deep = hy * this.cos + hz * this.sin;
    const c0 = Math.max(0, Math.floor((sx - hx * this.scale) * RES)), c1 = Math.min(N, Math.ceil((sx + hx * this.scale) * RES));
    const r0 = Math.max(0, Math.floor((sy - reach * this.scale) * RES)), r1 = Math.min(N, Math.ceil((sy + reach * this.scale) * RES));
    const t0 = by * this.cos - bz * this.sin - deep, eps = .25 / this.px, e = .8 / this.px;
    for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) {
      const i = r * N + c, X = ((c + .5) / RES - this.cx) / this.scale, Y = (this.cy - (r + .5) / RES) / this.scale;
      const oy = Y * this.sin, oz = Y * this.cos, end = Math.min(t0 + 2 * deep, this.depth[i]);
      let t = t0;
      for (let k = 0; k < 90 && t < end; k++) {
        const y = oy + t * this.cos, z = oz - t * this.sin, [d, part] = solid(X, y, z);
        if (d < eps) {
          let nx = solid(X + e, y, z)[0] - solid(X - e, y, z)[0], ny = solid(X, y + e, z)[0] - solid(X, y - e, z)[0], nz = solid(X, y, z + e)[0] - solid(X, y, z - e)[0];
          const l = Math.hypot(nx, ny, nz) || 1, n = [nx / l, ny / l, nz / l];
          const s = shade(X, y, z, n, part); this.put(i, t, n, id + (s.part ?? part), s); break;
        }
        t += d * .8;
      }
    }
  }
  /** Quiet ground round a focus point: fewer lines there, so the eye goes to what stands on it. `r` is in drawing units. */
  focus(x, y, r, strength = .3) { const [u, v] = this.at(x, y, this.height(x, y)); this.calm.push([u, v, r, strength]); }
  /** A pen mark on the ground, hidden where something stands in front of it. */
  mark(x, y, strokes, colour, width) {
    const z = this.height(x, y), [u, v] = this.at(x, y, z), i = Math.floor(v * RES) * N + Math.floor(u * RES);
    if (u < 0 || v < 0 || u >= 1000 || v >= 1000 || this.id[i] !== 1 || this.depth[i] < y * this.cos - z * this.sin - .4 / this.scale * 4) return;
    this.marks.push(`<path fill="none" stroke="${colour}" stroke-width="${width}" d="${strokes.map((s) => line(s.map(([a, b]) => [u + a, v - b]))).join("")}"/>`);
  }

  // ---- light: form and nearness only, so the hatching never fixes the sun (§15.25) -----------
  tones() {
    const { depth, normal: [nx, ny, nz], bias } = this, tone = new Float32Array(N * N), H = N / 2, near = new Float32Array(H * H);
    const L = [-.62, -.34, .71], ring = [];
    for (let k = 0; k < 18; k++) { const a = k * 2.4, r = K * 3 + K * 44 * (k / 18) ** 1.5; ring.push([Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r)]); }
    for (let r = 0; r < H; r++) for (let c = 0; c < H; c++) {
      const i = r * 2 * N + c * 2; let sum = 0;
      for (const [a, b] of ring) {
        const cc = c * 2 + a, rr = r * 2 + b; if (cc < 0 || rr < 0 || cc >= N || rr >= N) continue;
        const X = a / this.px, Y = -b / this.px, T = depth[rr * N + cc] - depth[i];
        const y = Y * this.sin + T * this.cos, z = Y * this.cos - T * this.sin, d = Math.hypot(X, y, z) || 1;
        sum += Math.max(0, (X * nx[i] + y * ny[i] + z * nz[i]) / d - .12) * clamp(1.6 - d * this.px / (50 * K));
      }
      near[r * H + c] = sum / ring.length;
    }
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const i = r * N + c; let o = 0, w = 0;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const rr = (r >> 1) + a, cc = (c >> 1) + b; if (rr >= 0 && cc >= 0 && rr < H && cc < H && Math.abs(depth[rr * 2 * N + cc * 2] - depth[i]) < 21 * K / this.px) { o += near[rr * H + cc]; w++; } }
      const lit = nx[i] * L[0] + ny[i] * L[1] + nz[i] * L[2];
      const [px, py] = [c / RES, r / RES]; let calm = 0; for (const f of this.calm) calm = Math.max(calm, f[3] * (1 - smooth(.45, 1, Math.hypot((px - f[0]) / f[2], (py - f[1]) / f[2] / .7))));
      tone[i] = clamp((this.id[i] === 1 ? -calm : 0) + .86 - .86 * Math.max(0, lit * .82 + .18) + 2.6 * (w ? o / w : 0) + bias[i]);
    }
    this.tone = tone;
  }

  // ---- washes --------------------------------------------------------------------------------
  washes() {
    const F = 2, M = 1000 * F, S = RES / F, label = new Int32Array(M * M);
    for (let r = 0; r < M; r++) for (let c = 0; c < M; c++) {
      const i = r * S * N + c * S, t = (this.tone[i] + this.tone[i + 1] + this.tone[i + N] + this.tone[i + N + 1]) / 4;
      label[r * M + c] = this.look[i] * 8 + clamp(Math.floor((t + .07 * fbm(c / 46 / F, r / 46 / F, 3)) * 7), 0, 6);
    }
    for (let pass = 0; pass < 2; pass++) { // Drop specks that no brush would leave.
      const old = label.slice();
      for (let r = 1; r < M - 1; r++) for (let c = 1; c < M - 1; c++) {
        const i = r * M + c, v = old[i]; let same = 0;
        for (const k of [-M - 1, -M, -M + 1, -1, 1, M - 1, M, M + 1]) same += old[i + k] === v;
        if (same < 3) label[i] = old[i - 1] === old[i + 1] ? old[i - 1] : old[i - M];
      }
    }
    const paths = new Map();
    outline(label, M, () => true, (points, v) => { const q = simplify(soften(points, true).map(([a, b]) => [a / F, b / F]), .22); if (q.length > 2) { if (!paths.has(v)) paths.set(v, []); paths.get(v).push(line(q) + "Z"); } });
    return [...paths].map(([v, d]) => {
      const base = this.looks[v >> 3].colour, k = v & 7;
      const tint = k < 2 ? mix(base, "#fffaf0", [.34, .15][k]) : mix(base, k > 4 ? "#4a4038" : "#6d5c50", [0, 0, 0, .1, .2, .28, .4][k]);
      return `<path fill="${tint}" stroke="${tint}" stroke-width=".8" fill-rule="evenodd" d="${d.join("")}"/>`;
    }).join("");
  }

  // ---- engraved lines ------------------------------------------------------------------------
  flow(i, turn) {
    const nx = this.normal[0][i], ny = this.normal[1][i], nz = this.normal[2][i], look = this.looks[this.look[i]];
    let x, y, z;
    if (this.angle[i] < 9) { x = Math.cos(this.angle[i]); y = Math.sin(this.angle[i]); z = -(x * nx + y * ny) / (nz || 1); }
    else if (nz > .985) { x = 1; y = .12; z = 0; }
    else { x = nx * nz; y = ny * nz; z = nz * nz - 1; } // Straight down the surface.
    const a = look.rot + turn;
    if (a) { const c = Math.cos(a), s = Math.sin(a), u = ny * z - nz * y, v = nz * x - nx * z, w = nx * y - ny * x; x = x * c + u * s; y = y * c + v * s; z = z * c + w * s; }
    const X = x, Y = -(y * this.sin + z * this.cos), l = Math.hypot(X, Y) || 1;
    return [X / l, Y / l];
  }
  lines(rand) {
    const out = new Map(), seeds = [];
    for (let r = 1; r < N; r += 3) for (let c = 1; c < N; c += 3) seeds.push((r + Math.floor(rand() * 3 - 1)) * N + c + Math.floor(rand() * 3 - 1));
    for (let k = seeds.length - 1; k > 0; k--) { const j = Math.floor(rand() * (k + 1)); [seeds[k], seeds[j]] = [seeds[j], seeds[k]]; }
    for (const [turn, floor, tight] of [[0, .2, 1], [1.05, .6, 1.15]]) {
      const taken = new Int32Array(N * N); let number = 0;
      const free = (c, r, d, own) => {
        const R = Math.ceil(d), dd = d * d;
        for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) if (a * a + b * b <= dd) { const cc = c + a, rr = r + b; if (cc >= 0 && rr >= 0 && cc < N && rr < N) { const v = taken[rr * N + cc]; if (v && v !== own) return false; } }
        return true;
      };
      const gap = (t) => K * (14.5 - 11.4 * Math.pow(clamp((t - .15) / .75), .62)) * tight;
      for (const seed of seeds) {
        if (seed < 0 || seed >= N * N || !this.id[seed]) continue;
        const look = this.looks[this.look[seed]]; if (look.flat) continue;
        const start = this.tone[seed] + look.dense; if (start < (look.cross ? .1 : floor)) continue;
        const c0 = seed % N, r0 = (seed / N) | 0;
        if (!free(c0, r0, gap(start), 0)) continue;
        number++;
        const half = K * (16 + 44 * rand()) * look.len, arms = [];
        for (const way of [1, -1]) {
          let c = c0, r = r0, [px, py] = this.flow(seed, turn); px *= way; py *= way; const arm = [];
          for (let run = 0; run < half; run += 2) {
            c += px * 2; r += py * 2; const ci = Math.round(c), ri = Math.round(r); if (ci < 0 || ri < 0 || ci >= N || ri >= N) break;
            const i = ri * N + ci; if (this.id[i] !== this.id[seed] || this.look[i] !== this.look[seed]) break;
            const t = this.tone[i] + look.dense; if (t < floor - .05 && !look.cross) break;
            if (!free(ci, ri, gap(t) * .55, number)) break;
            let [x, y] = this.flow(i, turn); if (x * px + y * py < 0) { x = -x; y = -y; } if (x * px + y * py < .6) break;
            px = x; py = y; arm.push([c, r]);
          }
          arms.push(arm);
        }
        const path = [...arms[1].reverse(), [c0, r0], ...arms[0]]; if (path.length < 4) continue;
        for (const [c, r] of path) taken[Math.round(r) * N + Math.round(c)] = number;
        const points = simplify(path.map(([c, r]) => [c / RES, r / RES]), .12), w = .2 + .5 * clamp(start) ** 1.3;
        const save = (width, p) => { const key = `${look.ink}|${width.toFixed(1)}`; if (!out.has(key)) out.set(key, []); out.get(key).push(line(p)); };
        save(w * .7, points); // The burin swells a line in its middle and thins it at both ends.
        if (path.length > 8) save(w * 1.25, simplify(path.slice(Math.floor(path.length * .25), Math.ceil(path.length * .75)).map(([c, r]) => [c / RES, r / RES]), .12));
      }
    }
    return pens(out);
  }
  contours() {
    const { id, depth, tex, look, looks } = this, out = new Map();
    const save = (ink, width) => (p) => { const q = simplify(soften(p, false).map(([a, b]) => [a / RES, b / RES]), .14); if (q.length < 2) return; const key = `${ink}|${width}`; if (!out.has(key)) out.set(key, []); out.get(key).push(line(q)); };
    const jump = 7 * K / this.px, kind = (i, j) => (id[i] === id[j] ? 0 : depth[j] - depth[i] > jump ? 2 : depth[i] - depth[j] > jump ? 0 : id[i] > id[j] ? 1 : 0);
    for (const [want, width] of [[2, .95], [1, .6]]) outline(id, N, (i, j) => kind(i, j) === want, (p, v, i) => p.length > 5 && save(looks[look[i]].ink, (width * (looks[look[i]].weight ?? 1)).toFixed(2))(p), true);
    outline(tex, N, (i, j) => id[i] === id[j] && tex[i] > tex[j] && depth[j] - depth[i] < jump, (p) => p.length > 5 && save(C.inkLight, .45)(p), true);
    return pens(out);
  }
  /** Writes the drawing alone. The page adds the pathway, scale and compass over it (§15.4, §15.37). */
  save(name, title, desc, rand) {
    this.tones();
    const body = `<g id="washes">${this.washes()}</g><g id="lines" fill="none" stroke-linecap="round" stroke-linejoin="round">${this.lines(rand)}${this.contours()}${this.marks.join("")}</g>`;
    if (!process.argv[2]) throw new Error("Name the folder for the drawing: node survey.mjs <folder>");
    writeFileSync(join(process.argv[2], `${name}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" role="img"><title>${title}</title><desc>${desc}</desc><rect width="1000" height="1000" fill="${C.paper}"/>${body}</svg>`);
    console.log(name, `${(body.match(/<path/g) || []).length} shapes, ${(body.length / 1048576).toFixed(1)} MB`);
  }
}

// ---- line tools ------------------------------------------------------------------------------
const line = (p) => { let s = `M${+p[0][0].toFixed(1)} ${+p[0][1].toFixed(1)}`; for (let i = 1; i < p.length; i++) s += `L${+p[i][0].toFixed(1)} ${+p[i][1].toFixed(1)}`; return s; };
const pens = (out) => [...out].map(([key, d]) => { const [ink, w] = key.split("|"); return `<path stroke="${ink}" stroke-width="${w}" d="${d.join("")}"/>`; }).join("");
function simplify(p, tol) {
  if (p.length < 3) return p;
  const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1; const todo = [[0, p.length - 1]];
  while (todo.length) {
    const [a, b] = todo.pop(), dx = p[b][0] - p[a][0], dy = p[b][1] - p[a][1], l = Math.hypot(dx, dy); let far = tol, at = 0;
    for (let i = a + 1; i < b; i++) { const d = l ? Math.abs((p[i][0] - p[a][0]) * dy - (p[i][1] - p[a][1]) * dx) / l : Math.hypot(p[i][0] - p[a][0], p[i][1] - p[a][1]); if (d > far) { far = d; at = i; } }
    if (at) { keep[at] = 1; todo.push([a, at], [at, b]); }
  }
  return p.filter((_, i) => keep[i]);
}
/** Pixel steps become the even line of a pen. */
function soften(p, closed) {
  const n = p.length; if (n < 4) return p;
  for (let pass = 0; pass < 3; pass++) p = p.map((v, i) => { if (!closed && (i === 0 || i === n - 1)) return v; const a = p[(i + n - 1) % n], b = p[(i + 1) % n]; return [(a[0] + 2 * v[0] + b[0]) / 4, (a[1] + 2 * v[1] + b[1]) / 4]; });
  return p;
}
/** Walks the edge of every region, region on the right. `open` gives only the runs that `keep` accepts. */
function outline(label, M, keep, use, open = false) {
  const seen = new Uint8Array(M * M), DX = [1, 0, -1, 0], DY = [0, 1, 0, -1], is = (x, y, v) => x >= 0 && y >= 0 && x < M && y < M && label[y * M + x] === v;
  const right = (x, y, d) => (d === 0 ? [x, y] : d === 1 ? [x - 1, y] : d === 2 ? [x - 1, y - 1] : [x, y - 1]), left = (x, y, d) => (d === 0 ? [x, y - 1] : d === 1 ? [x, y] : d === 2 ? [x - 1, y] : [x - 1, y - 1]);
  for (let sy = 0; sy < M; sy++) for (let sx = 0; sx < M; sx++) {
    const v = label[sy * M + sx]; if (seen[sy * M + sx] & 1 || is(sx, sy - 1, v)) continue;
    let x = sx, y = sy, d = 0; const points = [], kept = [], cells = [];
    do {
      const [rx, ry] = right(x, y, d), [lx, ly] = left(x, y, d), i = ry * M + rx; if (d === 0) seen[i] |= 1;
      points.push([x + DX[d] / 2, y + DY[d] / 2]); cells.push(i);
      kept.push(lx >= 0 && ly >= 0 && lx < M && ly < M && keep(i, ly * M + lx));
      x += DX[d]; y += DY[d];
      const a = right(x, y, d), b = left(x, y, d);
      if (!is(a[0], a[1], v)) d = (d + 1) & 3; else if (is(b[0], b[1], v)) d = (d + 3) & 3;
    } while (x !== sx || y !== sy || d !== 0);
    if (!open) { use(points, v); continue; }
    const n = points.length; let from = kept.indexOf(false); if (from < 0) { use([...points, points[0]], v, cells[0]); continue; }
    let run = [], cell = 0;
    for (let k = 1; k <= n; k++) { const i = (from + k) % n; if (kept[i]) { if (!run.length) cell = cells[i]; run.push(points[i]); } else if (run.length) { use(run, v, cell); run = []; } }
  }
}
