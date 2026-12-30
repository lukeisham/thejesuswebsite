// Witness level: Jesus sits to teach in the synagogue at Nazareth (Luke 4:16-23).
import { C, Scene, box, cap, clamp, fbm, hash, masonry, melt, mix, noise, randomFrom, smooth } from "./engrave.mjs";
import { person } from "./figures.mjs";

const rand = randomFrom(423), s = new Scene({ scale: 32, tilt: 33, cy: 575 });
// The hall stands at an angle to the view, so that two far walls meet in a corner and the room has depth.
// It is measured along its own walls: u to the right, v towards the wall where Jesus sits.
const TURN = .52, cT = Math.cos(TURN), sT = Math.sin(TURN), W = 6.5, D = 4.9, T = .7, FULL = 3.7, LOW = .5;
const world = (u, v) => [u * cT - v * sT, u * sT + v * cT], hall = (x, y) => [x * cT + y * sT, y * cT - x * sT];
const inHall = (x, y, pad) => { const [u, v] = hall(x, y); return Math.abs(u) < W + pad && Math.abs(v) < D + pad; };
function solid(shape, [u, v, z], [hu, hv, hz], shade) {
  const [x, y] = world(u, v), e = .01;
  s.solid((X, Y, Z) => shape(...hall(X, Y), Z), [x, y, z], [hu * cT + hv * sT + e, hu * sT + hv * cT + e, hz], (X, Y, Z, n, part) => { const [a, b] = hall(X, Y); return shade(a, b, Z, [n[0] * cT + n[1] * sT, n[1] * cT - n[0] * sT, n[2]], part); });
}
const M = {
  earth: s.material(mix(C.paper, C.earth, .72), { len: .5, dense: -.085 }), path: s.material(mix(C.paper, C.earth, .34), { len: .5, dense: -.12 }), dry: s.material(mix(C.earth, C.green, .5), { len: .4, dense: -.05 }),
  floor: s.material(mix(C.paper, C.stone, .5), { dense: -.12 }), sun: s.material("#fbf3de"), bench: s.material(mix(C.paper, C.stone, .62), { dense: -.03 }), plaster: s.material(mix(C.paper, C.stone, .45), { rot: .5, dense: -.05 }), shadeWall: s.material(mix(C.stone, C.inkLight, .2), { rot: .5 }), stone: s.material(mix(C.stone, C.earth, .4), { rot: .5, len: .5 }),
  cut: s.material(mix(C.stone, C.inkLight, .22), { cross: true, dense: .42, rot: .75, weight: 1.3 }), wood: s.material("#8d6f4c", { len: .8 }), seat: s.material("#75634f", { len: .5, dense: .1 }), dark: s.material("#4d3f33", { dense: .3 }), roof: s.material(mix(C.paper, C.earth, .55), { len: .6, dense: -.05 }), roofB: s.material(mix(C.paper, C.tile, .28), { len: .6, dense: -.05 }), ochre: s.material(mix(C.paper, "#c79a62", .6), { rot: .5, dense: -.04 }),
  leaf: s.material("#7f9270", { len: .22, dense: .1 }), leafB: s.material("#93a27c", { len: .22, dense: .08 }), bark: s.material("#8b745a", { len: .6 }), clay: s.material(mix(C.tile, C.earth, .25)), red: s.material("#a8674f", { len: .6 }), blue: s.material("#74869a", { len: .6 }), reed: s.material("#b7a374", { len: .4, dense: .08 }),
};
const line = [[...world(0, -D - T)], [4.3, -8.6], [4.5, -11.6], [2.6, -15], [2.4, -19], [4, -26]], along = [];
for (let i = 0; i < line.length - 1; i++) for (let t = 0; t < 1; t += .1) { const p = (k) => line[clamp(i + k, 0, line.length - 1)], [a, b, c, d] = [p(-1), p(0), p(1), p(2)]; along.push([0, 1].map((j) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3))); }
const toPath = (x, y) => { let d = 99; for (const p of along) d = Math.min(d, Math.hypot(x - p[0], y - p[1])); return d; };
const height = (x, y) => {
  const [u, v] = hall(x, y), edge = Math.max(Math.abs(u) - W - T, Math.abs(v) - D - T); if (edge < 0) return 0;
  return (Math.max(0, y - 7) * .07 + .16 * fbm(x / 3.4, y / 3.4, 4)) * smooth(0, 1.4, edge) - .02;
};
s.ground(height, (x, y) => {
  if (inHall(x, y, .1)) {
    const [u, v] = hall(x, y), row = Math.floor(v / .85 + .1 * noise(u, v)), a = u / 1.1 + hash(row, 5) * 2, col = Math.floor(a + .08 * noise(u * 2, v * 2));
    const glow = Math.abs(u) < .66 + .08 * noise(v * 3, 1) && v < -D + 2.4 + .2 * noise(u * 4, 3); // Day comes in at the door.
    return { look: glow ? M.sun : M.floor, tex: 1 + ((row * 64 + col) & 4095), bias: glow ? -.2 : .04 + .1 * hash(row, col) };
  }
  if (y < 0 && toPath(x, y) < .95 + .25 * noise(x * .8, y * .9)) return { look: M.path, bias: -.06 };
  return { look: fbm(x / 2.6 + 9, y / 2.6, 4) > .16 ? M.dry : M.earth, bias: .05 + .12 * fbm(x * 1.2, y * 1.2, 3) };
}, -30, 50);

function wall(cu, cv, hu, hv, top, seed, bare, base = M.plaster) {
  const alongU = hu > hv;
  solid((u, v, z) => [box(u - cu, v - cv, z - top / 2, hu, hv, top / 2 + .03 * noise((alongU ? u : v) * 1.7, seed), .035) + .012 * noise(u * 4, v * 4, z * 4), 0], [cu, cv, top / 2], [hu + .06, hv + .06, top / 2 + .1], (u, v, z, n) => {
    if (n[2] > .55) return { look: M.cut, part: 1, bias: -.1 };
    const end = Math.abs(n[0]) > .7, tex = masonry(end ? v : u, z, seed, .27, .62, bare); return { look: tex ? M.stone : base, part: end ? 2 : 3, tex, bias: (tex ? .05 + .14 * hash(tex) : 0) - (cv > D ? .13 : 0) };
  });
}
wall(0, D + T / 2, W + T, T / 2, FULL, 3, .24); wall(W + T / 2, -T / 2, T / 2, D + T / 2, FULL, 8, .2, M.shadeWall); // The two far walls stand.
wall(-W - T / 2, 0, T / 2, D, LOW, 12, -.2); for (const q of [-1, 1]) wall(q * (W + T + .85) / 2, -D - T / 2, (W + T - .85) / 2, T / 2, LOW, 14 + q, -.2); // The two near walls are cut low.
const opening = (u, v, z, hu, hv, hz) => solid((a, b, c) => [box(a - u, b - v, c - z, hu, hv, hz, .02), 0], [u, v, z], [hu + .02, hv + .02, hz + .02], () => ({ look: M.dark, bias: .1 }));
for (const u of [-4.6, 0, 4.4]) opening(u, D, 2.95, .25, .05, .33); for (const v of [-2.6, 1.2]) opening(W, v, 2.95, .05, .25, .33);
for (let u = -6; u < 6.4; u += 1.05) solid((a, b, c) => [Math.max(Math.hypot(a - u, c - FULL + .1) - .1, Math.abs(b - D + .1) - .5 - .14 * hash(u * 9)) + .01 * noise(a * 9, b * 3, c * 9), 0], [u, D - .1, FULL - .1], [.12, .7, .12], (a, b, c, n) => ({ look: n[1] < -.7 ? M.cut : M.wood, part: n[1] < -.7 ? 1 : 0 })); // Sawn roof beams.

const bench = (cu, cv, hu, hv, h, seed) => solid((u, v, z) => [box(u - cu, v - cv, z - h / 2, hu, hv, h / 2, .05) + .01 * noise(u * 3, v * 3, z * 3), 0], [cu, cv, h / 2], [hu + .05, hv + .05, h / 2 + .05], (u, v, z, n) => {
  const top = n[2] > .6, k = 1 + Math.floor((hu > hv ? u : v) / 1.1 + hash(seed) + 40); return { look: top ? M.bench : M.stone, part: top ? 1 : Math.abs(n[0]) > .7 ? 3 : 2, tex: k, bias: top ? -.02 : .06 + .08 * hash(k, seed) };
});
for (const q of [-1, 1]) { const mid = q * (W + 1.5) / 2, half = (W - 1.5) / 2; bench(mid, D - .3, half, .3, .86, 1 + q); bench(mid, D - .88, half, .3, .44, 5 + q); }
for (const q of [-1, 1]) { bench(q * (W - .3), -.55, .3, D - 1.15, .86, 9 + q); bench(q * (W - .88), -.75, .3, D - 1.35, .44, 13 + q); }
for (const [u, v, h] of [[-3.5, 1.5, FULL - .2], [3.5, 1.5, FULL - .2], [-3.5, -2.3, .95], [3.5, -2.3, 1.3]]) {
  const whole = h > 2;
  solid((a, b, Z) => {
    const p = a - u, q = b - v, r = Math.hypot(p, q); let d = Math.max(r - .26 + .012 * (Z / h), Z - h + (whole ? .3 : .07 * noise(p * 6, q * 6)));
    d = Math.min(d, box(p, q, Z - .09, .42, .42, .1, .03), Math.max(Math.abs(Z - .24) - .05, r - .35)); if (whole) d = Math.min(d, melt(box(p, q, Z - h + .08, .4, .4, .09, .02), Math.max(Math.abs(Z - h + .24) - .08, r - .33), .06));
    return [d + .006 * noise(a * 7, b * 7, Z * 5), 0];
  }, [u, v, h / 2], [.48, .48, h / 2 + .08], (a, b, Z, n) => ({ look: Z > h - .2 && n[2] > .6 ? M.cut : M.bench, part: n[2] > .6 ? 1 : 2, tex: 1 + Math.floor(Z / .95 + hash(u * 9)), bias: .04 }));
}
// The focus: one dark seat on a pale step, with bare wall behind and open floor in front.
solid((u, v, z) => [Math.min(box(u, v - 3.75, z - .11, 1.25, 1.05, .11, .04), box(u, v - 3.3, z - .31, .95, .1, .0, .0) + 9), 0], [0, 3.75, .11], [1.3, 1.1, .15], (u, v, z, n) => ({ look: M.bench, part: n[2] > .6 ? 1 : Math.abs(n[0]) > .7 ? 3 : 2 }));
solid((u, v, z) => [Math.min(box(u, v - 3.95, z - .44, .5, .34, .22, .04), box(u, v - 4.28, z - .82, .5, .1, .62, .12), box(Math.abs(u) - .46, v - 3.98, z - .72, .07, .32, .1, .04)), 0], [0, 4, .75], [.6, .5, .8], (u, v, z, n) => ({ look: M.seat, part: n[2] > .6 ? 1 : Math.abs(n[0]) > .7 ? 3 : 2 }));

// ---- outside: true surroundings, plainer than the room (§15.32) -------------------------------
function house(cx, cy, hx, hy, h, turn, seed, { stair = 0, wing = 0, upper = 0, awning = null, base = M.plaster, roof = M.roof } = {}) {
  const z0 = height(cx, cy) - .3, c = Math.cos(turn), q = Math.sin(turn), door = (hash(seed) - .5) * hx, low = h * .72, local = (x, y) => [(x - cx) * c + (y - cy) * q, (y - cy) * c - (x - cx) * q], up = 2.1;
  const shell = (a, b, w, x, y, t, r = .26) => Math.max(box(a, b, w - t / 2, x, y, t / 2, .1), -box(a, b, w - t, x - r, y - r, .24, .05)), reachX = hx + (wing || stair ? 2.5 : .2), reachY = hy + (awning ? 2 : .2);
  s.solid((x, y, z) => {
    const [a, b] = local(x, y), w = z - z0, lean = .05 * noise(x * 1.1, y * 1.1, z * 1.1); let d = shell(a, b, w, hx, hy, h) + lean, part = 0, e;
    if (-(e = box(a - door, b + hy, w - 1.15, .42, .16, .95, .04)) > d) { d = -e; part = 1; }
    if (wing && (e = shell(a - wing * (hx + 1), b + hy * .3, w, 1.2, hy * .7, low) + lean) < d) { d = e; part = 6; }
    if (upper && (e = shell(a - upper * hx * .42, b - hy * .25, w - h + .2, hx * .55, hy * .7, up) + lean) < d) { d = e; part = 7; }
    if (stair) for (let k = 0; k < 9; k++) if ((e = box(a - stair * (hx + .4), b + hy - .4 - k * .34, w - (k + 1) * h / 20, .42, .19, (k + 1) * h / 20, .03)) < d) { d = e; part = 8; }
    if (awning) { const sag = 2.15 - .16 * (b + hy + 1.8) * -1 - .1 * Math.cos((a - door) * 1.9); if ((e = box(a - door, b + hy + .85, w - sag, 1.25, .85, .04, .02) * .8) < d) { d = e; part = 9; } for (const p of [-1.15, 1.15]) if ((e = cap(a, b, w, [door + p, -hy - 1.6, 0, door + p, -hy - 1.6, 1.95, .05, .05])) < d) { d = e; part = 10; } }
    return [d, part];
  }, [cx, cy, z0 + (h + (upper ? up : 0)) / 2], [reachX * Math.abs(c) + reachY * Math.abs(q), reachY * Math.abs(c) + reachX * Math.abs(q), (h + (upper ? up : 0)) / 2 + .25], (x, y, z, n, part) => {
    if (part === 9) return { look: awning, part }; if (part === 10) return { look: M.wood, part };
    const [a, b] = local(x, y); if (part === 1 || (Math.abs(a - door) < .42 && b > -hy + .08 && b < -hy + .4 && z - z0 < 2.1 && n[2] < .5)) return { look: M.dark, part: 1, bias: .25 };
    const f = part * 16 % 7; if (n[2] > .6) return { look: part === 8 ? M.bench : roof, part: part === 7 ? 11 : part === 6 ? 7 : part === 8 ? 8 : z - z0 > h - .12 ? 4 : 0, bias: .03 + .1 * fbm(x, y, 3) };
    const end = Math.abs(n[0] * c + n[1] * q) > .7, tex = masonry(end ? y : x, z, seed, .3, .6, .22); return { look: tex ? M.stone : base, part: (part === 6 ? 12 : part === 7 ? 14 : part === 8 ? 9 : 2) + (end && part !== 8 ? 1 : 0), tex, bias: tex ? .06 : .02 };
  });
}
house(-11.2, 14.2, 2.7, 2.3, 2.8, .34, 21, { stair: -1, upper: 1, base: M.ochre }); house(-3.2, 17.4, 2.4, 2, 2.6, .1, 24, { wing: -1, roof: M.roofB }); house(5.2, 17.6, 2.9, 2.2, 3, -.3, 27, { awning: M.red, upper: -1 }); house(13.2, 13, 2.3, 2.1, 2.7, .25, 33, { stair: -1, base: M.ochre }); house(-14.4, 4.4, 2.1, 1.9, 2.5, -.28, 36, { awning: M.blue }); house(12.6, -4.6, 2, 1.8, 2.5, .42, 39, { wing: 1, roof: M.roofB }); house(-11.4, -12.4, 2.4, 2, 2.6, .3, 45, { awning: M.reed, wing: 1 });
house(-6.6, 23.5, 2.6, 2.1, 2.7, -.2, 51, { stair: 1 }); house(2.4, 25.5, 2.2, 2, 2.6, .25, 54, { base: M.ochre, wing: 1 }); house(11.6, 23, 2.5, 2.1, 2.9, -.1, 57, { upper: 1 }); house(-15, 22.5, 2.3, 2, 2.6, .15, 60, { roof: M.roofB });

for (const [ax, ay, bx, by] of [[-16, -7.4, -8, -9.4], [-8, -9.4, 2.9, -12.4], [6.2, -12.9, 16, -10.8]]) { // Dry stone yard wall, stone by stone.
  const long = Math.hypot(bx - ax, by - ay); for (let q = 0; q < long; q += .38) for (const row of [0, 1, 2]) { if (row === 2 && rand() < .25) continue; const t = (q + .15 * rand()) / long, px = ax + (bx - ax) * t, py = ay + (by - ay) * t + .15 * Math.sin(q), z = height(px, py) + .13 + row * .23, k = rand() * 9, w = .19 + .13 * rand(); s.solid((X, Y, Z) => [box(X - px, Y - py, Z - z, w, .2, .14, .09) + .045 * noise(X * 5 + k, Y * 5, Z * 5), 0], [px, py, z], [w + .06, .26, .2], () => ({ look: M.stone, bias: .02 + .1 * hash(k * 99) })); }
}
function olive(x, y, size, seed) {
  const z = height(x, y), limbs = [[0, 0, 0, .1, .05, .9, .24, .17], [.1, .05, .8, -.5, .1, 1.7, .15, .07], [.1, .05, .8, .55, -.1, 1.75, .14, .07]], tufts = [];
  for (let k = 0; k < 26; k++) { const a = k * 2.4, r = (1.1 + .5 * hash(seed, k, 2)) * Math.sqrt((k + .5) / 26); tufts.push([r * Math.cos(a), r * Math.sin(a) * .9, 2.2 + .85 * (1 - (r / 1.6) ** 2) * hash(k, seed) - .25 * r, .3 + .24 * hash(seed, k)]); }
  s.solid((X, Y, Z) => {
    const u = (X - x) / size, v = (Y - y) / size, w = (Z - z) / size; let d = 9, e = 9; for (const l of limbs) d = melt(d, cap(u, v, w, l), .12); d += .02 * noise(u * 9, v * 9, w * 3);
    for (const t of tufts) e = Math.min(e, Math.hypot(u - t[0], v - t[1], (w - t[2]) * 1.25) - t[3]); e += .11 * noise(u * 7, v * 7, w * 8 + seed) + .05 * noise(u * 17, v * 17, w * 17); return e < d ? [e * size * .75, 1] : [d * size, 0];
  }, [x, y, z + 1.6 * size], [2 * size, 1.9 * size, 1.7 * size], (X, Y, Z, n, part) => (part ? { look: noise(X * 2, Y * 2, Z * 2) > 0 ? M.leaf : M.leafB, bias: .02 } : { look: M.bark, bias: .1 }));
}
olive(-9.4, -4.6, 1.05, 5); olive(10.6, 8.6, 1.15, 8); olive(-7.6, 11.6, .9, 12); olive(9, -15.5, 1.25, 15); olive(-3.4, -17, 1.1, 18); olive(-14.6, 13, .9, 22);
function jar(x, y, size, z = height(x, y)) { s.solid((X, Y, Z) => { const r = Math.hypot(X - x, Y - y) / size, w = (Z - z) / size, belly = (Math.hypot(r / .3, (w - .36) / .38) - 1) * .28, neck = Math.max(r - .12 - .05 * smooth(.76, .86, w), Math.abs(w - .75) - .12), mouth = Math.hypot(r / .1, (w - .88) / .1) * .1 - .1; return [Math.max(melt(belly, neck, .08), -mouth) * size, 0]; }, [x, y, z + .45 * size], [.36 * size, .36 * size, .5 * size], () => ({ look: M.clay })); }
for (const j of [[-1.2, -8.2, .9], [-1.7, -8.6, .7], [-.9, -8.9, .62], [6.3, -4, .75], [2.6, 15, .8], [3.1, 14.7, .6], [-12.3, 1.6, .7]]) jar(...j);
for (let k = 0; k < 90; k++) { const x = (rand() - .5) * 31, y = -22 + rand() * 48, r = .06 + .16 * rand() ** 3, z = height(x, y) + r * .3, q = rand() * 9; if (inHall(x, y, 1) || toPath(x, y) < 1.2) continue; s.solid((X, Y, Z) => [Math.hypot(X - x, Y - y, (Z - z) * 1.4) * .75 - r + .5 * r * noise(X * 2 / r / 3 + q, Y / r, Z / r), 0], [x, y, z], [r * 1.9, r * 1.9, r * 1.6], () => ({ look: M.stone, bias: .05 })); }
for (let k = 0; k < 700; k++) { const x = (rand() - .5) * 31, y = -24 + rand() * 54; if (inHall(x, y, .9) || toPath(x, y) < 1.1 || fbm(x / 2.6 + 9, y / 2.6, 4) < .02) continue; const h = 3 + 5 * rand(); s.mark(x, y, [-2, -1, 0, 1, 2].map((q) => [[q * .7, 0], [q * 1.1, h * .6], [q * 1.9 + rand(), h * (.8 + .3 * rand())]]), rand() < .5 ? "#6f8060" : C.inkLight, .6); }

// ---- the people: `u`, `v` and `face` belong to the hall, and face 0 looks at the door -----------
const place = ({ u, v, face = 0, ...rest }) => { const [x, y] = world(u, v); person(s, { ...rest, x, y, face: face + TURN }); };
place({ u: 0, v: 3.86, z: .22, face: -.22, pose: "sit", hands: "teach", tunic: "#f3ecda", mantle: C.mantle, hair: "#33261d", main: true, seed: 4 });
place({ u: 2.05, v: 3.05, face: -.9, hands: "scroll", tunic: "#c6b087", mantle: C.garments[1], seed: 9, cover: "#a99c85" });
// No listener wears the pale pair of the template (§15.39), and nobody sits in the open aisle.
const cloth = ["#9b6551", "#71849a", "#a98f58", "#7a8a62", "#8d7b6a", "#7d5b4e", "#637888", "#9a744e"], under = ["#b89f74", "#ad9a7a", "#a58c6a", "#b3957a"], hairs = ["#4b3a2d", "#3a2f28", "#6d5a48", "#8d8174", "#54402f"], veil = ["#b59d78", "#7b8998", "#9a7c62", "#87926f"];
let turn = 0; const dress = () => { turn++; return { mantle: cloth[(turn * 3) % 8], tunic: under[(turn * 5) % 4], hair: hairs[(turn * 2) % 5], seed: turn * 1.3 + 2, size: .94 + .09 * hash(turn, 8) }; };
const look = (u, v) => Math.atan2(-u, -(3.8 - v)); // Turned to Jesus.
for (const u of [-5.5, -4.4, -3.25, 3.6, 5.65]) place({ ...dress(), u, v: D - 1.0, face: -.35 * Math.sign(u) + .25 * noise(u * 2, 1), pose: "sit", hands: turn % 3 ? "lap" : "fold", cover: turn % 2 ? veil[turn % 4] : null });
for (const q of [-1, 1]) for (const v of [2.0, .5, -1.1, -2.9]) { if (q === 1 && v === -1.1) continue; const d = dress(), woman = turn % 4 === 1; place({ ...d, u: q * (W - .95), v: v + .12 * noise(v, q), face: -q * (Math.PI / 2 + .3), pose: "sit", hands: turn % 3 ? "lap" : "fold", beard: !woman, cover: woman || turn % 3 === 0 ? veil[turn % 4] : null }); }
for (const [u, v] of [[-2.3, .7], [-1.75, -.75], [1.9, .75], [2.5, -.7]]) { const d = dress(), woman = turn % 3 === 0; place({ ...d, u, v, face: look(u, v), pose: "floor", hands: "lap", beard: !woman, cover: woman ? veil[turn % 4] : null }); }
place({ ...dress(), u: 1.55, v: -1.0, face: look(1.55, -1), pose: "floor", hands: "lap", size: .66, beard: false });
place({ ...dress(), u: -2.2, v: -3.7, face: look(-2.2, -3.7), cover: veil[1] }); place({ ...dress(), u: 2.3, v: -3.8, face: look(2.3, -3.8) });
s.focus(...world(0, 2.4), 70, .3);

s.save("witness-physician-heal-yourself", "Jesus teaching in the synagogue at Nazareth, seen from the south",
  "A stone hall set at an angle, with its roof and two near walls cut away. Jesus sits on a dark seat against the far left wall with one hand raised, and the attendant stands by with the scroll. Townspeople sit on stepped benches and on the floor, with an open aisle from the door. Attested: he read, gave back the scroll and sat down (Luke 4:16-23). Reasoned: the hall, from Gamla and Magdala. Imagined: its plan, its place and the houses.", rand);
