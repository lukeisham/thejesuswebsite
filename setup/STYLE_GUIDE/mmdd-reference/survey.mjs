// Survey level: the city on a hill of Matthew 5:14.
import { C, Scene, box, cap, clamp, fbm, hash, mix, noise, randomFrom, smooth } from "./engrave.mjs";

const rand = randomFrom(514), s = new Scene({ scale: 2.15, tilt: 38, cy: 690 });
const reach = (x, y) => Math.hypot((x + .22 * (y - 40)) / 1.2, (y - 40) * 1.04) * (1 + .2 * noise(x / 62 + 3.4, y / 62 + .7));
const hill = (r) => 112 * Math.exp(-((r / 124) ** 2));
const natural = (x, y) => {
  const r = reach(x, y), step = 7, base = hill(r) + 26 * Math.exp(-(((x + 34) / 46) ** 2) - ((y - 62) / 34) ** 2) + 5 * noise(x / 33, y / 33) * smooth(125, 60, r), ledge = smooth(0, 1, (base / step) % 1 * 1.6 - .3);
  const terraced = r > 118 && r < 215 ? base * .45 + .55 * step * (Math.floor(base / step) + ledge) : base;
  const far = smooth(190, 520, y + .25 * Math.abs(x)) * (85 + 150 * (.55 + fbm(x / 210 + 4, y / 210, 5)) + 26 * (1 - Math.abs(noise(x / 55, y / 80))));
  return terraced + far + 9 * fbm(x / 95, y / 95, 4) * smooth(90, 190, r);
};
// Each point of the town's edge follows the uneven hill.
// Builders levelled the ground under each landmark: centre, half size, and the height it was cut to.
const pads = [[-33, 58, 23, 20, 0], [-66, 6, 13, 10, -1], [52, 74, 18, 17, 0]].map(([x, y, a, b, d]) => [x, y, a, b, natural(x, y) + d]);
const height = (x, y) => { let h = natural(x, y); for (const [a, b, u, v, z] of pads) { const w = 1 - smooth(0, 9, Math.max(Math.abs(x - a) - u, Math.abs(y - b) - v)); if (w > 0) h += (z - h) * w; } return h; };
const edge = (a, r) => { let q = r; for (let k = 0; k < 14; k++) { const x = q * Math.cos(a), y = 40 + q * Math.sin(a); q *= .5 + .5 * r / Math.max(1, reach(x, y)); } return [q * Math.cos(a), 40 + q * Math.sin(a)]; };
const gate = edge(-Math.PI / 2 + .12, 112);
const roadPoints = [gate, [gate[0] + 9, gate[1] - 20], [44, -108], [72, -134], [34, -160], [-34, -174], [-82, -200], [-52, -236], [14, -256], [50, -292], [34, -360], [20, -470]];
const road = []; for (let i = 0; i < roadPoints.length - 1; i++) for (let t = 0; t < 1; t += .05) { const p = (k) => roadPoints[clamp(i + k, 0, roadPoints.length - 1)], [a, b, c, d] = [p(-1), p(0), p(1), p(2)]; road.push([0, 1].map((j) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3))); }
const lanes = [road, [[-82, -200], [-130, -214], [-180, -200], [-260, -222]], [[72, -136], [120, -150], [170, -136], [260, -160]]];
const toRoad = (x, y) => { let d = 1e9; lanes.forEach((l, q) => { for (let i = 0; i < l.length - 1; i++) { const [ax, ay] = l[i], bx = l[i + 1][0] - ax, by = l[i + 1][1] - ay, h = clamp(((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by || 1)); d = Math.min(d, Math.hypot(x - ax - bx * h, y - ay - by * h) + q * .0 + (q ? 1.4 : 0)); } }); return d; };

// Fields are uneven plots, each with its own crop and its own plough line.
const plots = new Map(), G = 62;
const plot = (i, j) => { const k = i * 1000 + j; if (!plots.has(k)) plots.set(k, [(i + .2 + .6 * hash(i, j)) * G, (j + .2 + .6 * hash(i, j, 3)) * G * .8, hash(i, j, 7), hash(i, j, 9)]); return plots.get(k); };
const field = (x, y) => { const X = x + 8 * noise(x / 40, y / 40), Y = y + 8 * noise(y / 40, x / 40), i = Math.floor(X / G), j = Math.floor(Y / (G * .8)); let best = 1e9, out = null, id = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const p = plot(i + a, j + b), d = Math.abs(X - p[0]) + 1.15 * Math.abs(Y - p[1]); if (d < best) { best = d; out = p; id = 1 + (((i + a) & 63) * 64 + ((j + b) & 63)); } } return [out, id]; };
const crops = [[C.earth, .8], ["#c9ab66", .72], [C.green, .72], ["#a9ae7c", .7], [mix(C.earth, C.tile, .3), .62], ["#d5bd80", .7]].map(([c, a]) => s.material(mix(C.paper, c, a), { len: 1.1, dense: -.05 }));
const M = { street: s.material(mix(C.paper, C.earth, .22), { flat: true }), yard: s.material(mix(C.paper, mix(C.earth, C.green, .55), .7), { len: .4 }), slope: s.material(mix(C.paper, mix(C.earth, C.green, .35), .78), { len: .8 }), scrub: s.material(mix(C.paper, mix(C.earth, C.green, .72), .8), { len: .7 }), town: s.material(mix(C.paper, C.earth, .5), { len: .4, dense: -.1 }), road: s.material(mix(C.paper, C.earth, .28), { flat: true }),
  far: [0, 1, 2, 3].map((k) => s.material(mix(C.paper, mix(C.green, C.hill, .25 + .25 * k), .78 - .05 * k), { ink: C.inkLight, len: 1.2, dense: -.06 - .03 * k })),
  wall: s.material(mix(C.paper, C.stone, .72), { rot: .5, len: .4 }), roof: s.material(mix(C.paper, C.earth, .3), { dense: -.16, len: .4 }), city: s.material(mix(C.stone, C.earth, .3), { rot: .6, dense: .1, len: .5 }), dark: s.material("#46392e", { dense: .3 }), leaf: s.material("#7d9070", { len: .3, dense: .08 }), leafB: s.material("#8f9f79", { len: .3, dense: .05 }), dome: s.material("#667a5f", { len: .4, dense: .12 }), bark: s.material("#7c6650", { flat: true }) };
const paths = [[[gate, [gate[0] - 3, gate[1] + 16], [10, -34], [14, -12], [-4, 12], [-24, 28], [-32, 44]], 3.4], [[[14, -12], [38, 4], [50, 30], [51, 54]], 2.5], [[[10, -34], [-26, -30], [-56, -14], [-66, 6], [-62, 34], [-68, 62]], 2.3], [[[38, 4], [66, 0], [92, 14]], 1.7], [[[-4, 12], [14, 34], [18, 62], [8, 92]], 2], [[[-26, -30], [-32, -48]], 1.5], [[[50, 30], [78, 42], [92, 60]], 1.6], [[[-62, 34], [-90, 28]], 1.5]];
const toStreet = (x, y) => { let d = 99; for (const [l, w] of paths) for (let i = 0; i < l.length - 1; i++) { const [ax, ay] = l[i], bx = l[i + 1][0] - ax, by = l[i + 1][1] - ay, h = clamp(((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by)); d = Math.min(d, Math.hypot(x - ax - bx * h + 1.6 * noise(x / 9, y / 9), y - ay - by * h) - w); } return Math.min(d, Math.hypot((x - 16) / 1.5, y + 22) - 9.5); };
s.ground(height, (x, y, h, n) => {
  const r = reach(x, y), d = y < -50 && y > -520 ? toRoad(x, y) : 99, steep = 1 - n[2];
  if (d < 3.4 + .5 * noise(x / 6, y / 6)) return { look: M.road };
  if (r < 113) { const lane = toStreet(x, y); return { look: lane < 0 ? M.street : noise(x / 9, y / 9) > .35 ? M.yard : M.town, bias: lane < 0 ? -.1 : .02 }; }
  const back = y + .25 * Math.abs(x) + 70 * fbm(x / 70, y / 70, 5);
  if (back > 236) return { look: M.far[clamp(Math.floor((back - 236) / 95), 0, 3)], bias: .04 + .3 * steep };
  if (r > 205 + 10 * noise(x / 30, y / 30)) { const [p, id] = field(x, y), k = Math.floor(p[2] * 6); return { look: crops[k], tex: id, angle: (p[3] - .5) * 1.5, bias: .07 + .09 * p[2] }; }
  return { look: noise(x / 24, y / 24) > .1 ? M.scrub : M.slope, bias: .02 + .5 * steep };
}, -560, 1100);

const cityWall = []; for (let i = 0; i < 34; i++) cityWall.push(edge(-Math.PI / 2 + .12 + (i + .5) * Math.PI * 2 / 34, 113));
const WALLS = [[C.stone, .5], ["#cfae7c", .75], ["#c9a08a", .6], ["#b9ab93", .75], ["#e6dcc4", .9], ["#c4a06a", .7]].map(([c, a]) => s.material(mix(C.paper, c, a), { rot: .5, len: .4 }));
const ROOFS = [[C.earth, .35], ["#c7a878", .6], ["#dfd3ba", .8], ["#b99b78", .6], [mix(C.earth, C.tile, .5), .5], ["#a89a80", .6]].map(([c, a]) => s.material(mix(C.paper, c, a), { dense: -.13, len: .4 }));
const X = { tile: s.material("#bd7f60", { len: .5, rot: 0 }), cloth: ["#a8674f", "#74869a", "#b89b5e", "#e2d6ba"].map((c) => s.material(c, { flat: true })), water: s.material("#7ba3b1", { flat: true }), pale: s.material(mix(C.paper, C.stone, .35), { len: .4, dense: -.05, weight: 1.3 }), reed: s.material("#a9956a", { len: .3, dense: .1 }), palm: s.material("#76895f", { len: .3, dense: .12 }), hot: s.material("#8a5a40", { flat: true }) };

// One building. Kinds: plain, upper (a roof room), court (a walled yard), tiled (pitched roof), tall, round.
function building({ x, y, hx, hy, turn, h, kind = "plain", seed, wall = WALLS[0], roof = ROOFS[0], top, weight }) {
  const c = Math.cos(turn), q = Math.sin(turn), local = (u, v) => [(u - x) * c + (v - y) * q, (v - y) * c - (u - x) * q];
  const corner = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => height(x + i * hx * c - j * hy * q, y + i * hx * q + j * hy * c)), low = Math.min(...corner) - 2, up = (top ?? height(x, y)) + h;
  const back = kind === "court" ? hy * .42 : hy, off = kind === "court" ? hy - back : 0, tall = up - low + 6, door = (hash(seed, 1) - .5) * hx * 1.1, foot = height(x + q * hy, y - c * hy);
  const flat = (a, b, z, u, v, t, r = .55) => Math.max(box(a, b, z - (t + low) / 2, u, v, (t - low) / 2, .25), -box(a, b, z - t, u - r, v - r, .7, .1));
  s.solid((X_, Y_, Z) => {
    const [a, b] = local(X_, Y_), n = .16 * noise(X_ / 3, Y_ / 3, Z / 3); let d, part = 0, e;
    if (kind === "round") d = Math.max(Math.hypot(a, b) - hx, Z - up, -Math.max(Math.hypot(a, b) - hx + .7, up - .9 - Z));
    else if (kind === "tiled") { d = Math.max(box(a, b, Z - (up + low) / 2, hx, hy, (up - low) / 2, .1)); e = Math.max((Z - up - (hy + .5 - Math.abs(b)) * .5) * .88, Math.abs(a) - hx - .5, Math.abs(b) - hy - .5, up - .3 - Z); if (e < d) { d = e; part = 1; } }
    else d = flat(a, b - off, Z, hx, back, up);
    if (kind === "upper" && (e = flat(a - (hash(seed, 2) > .5 ? 1 : -1) * hx * .42, b - hy * .25, Z, hx * .56, hy * .72, up + 2.7)) < d) { d = e; part = 2; }
    if (kind === "court") { const yard = Math.max(box(a, b + back, Z - (up - h * .5 + low) / 2, hx, hy - back, (up - h * .5 - low) / 2, .1), -box(a, b + back - .5, Z - up, hx - .6, hy - back, h * .93, .1)); if (yard < d) { d = yard; part = 3; } if ((e = flat(a - hx * .66, b + back * .7, Z, hx * .34, hy * .5, up - h * .28)) < d) { d = e; part = 4; } }
    return [d + n, part];
  }, [x, y, (up + low) / 2 + 2], [hx * Math.abs(c) + hy * Math.abs(q) + .8, hy * Math.abs(c) + hx * Math.abs(q) + .8, tall / 2 + 2], (X_, Y_, Z, n, part) => {
    const [a, b] = local(X_, Y_); if (part === 1) return { look: X.tile, part: b > 0 ? 1 : 6, tex: 1 + (Math.floor((a + 200) / .9) & 63) };
    if (n[2] > .6) return { look: part === 3 && Z < up - h * .6 ? M.town : roof, part: part * 3 + (Z > up - .3 ? 1 : 0), bias: -.03 };
    const side = Math.abs(n[0] * c + n[1] * q) > .7, z = Z - foot; if (kind !== "round" && !side && n[1] < 0 && ((Math.abs(a - door) < .8 && z > -1 && z < 2.4) || (h > 5 && Math.abs(Math.abs(a - door) - 2.3) < .38 && z > 2.7 && z < 3.8))) return { look: M.dark, part: 14, bias: .2 };
    return { look: wall, part: 7 + part + (side ? 5 : 0), bias: -.06 + .08 * hash(seed, 3) };
  });
}
const placed = [], street = 2.5;
const clash = (r, gap) => placed.some((o) => { if (Math.hypot(o.x - r.x, o.y - r.y) > o.hx + o.hy + r.hx + r.hy) return false; for (const t of [o.turn, r.turn]) for (const k of [0, Math.PI / 2]) { const u = Math.cos(t + k), v = Math.sin(t + k), size = (p) => Math.abs(Math.cos(p.turn) * u + Math.sin(p.turn) * v) * p.hx + Math.abs(-Math.sin(p.turn) * u + Math.cos(p.turn) * v) * p.hy; if (Math.abs((o.x - r.x) * u + (o.y - r.y) * v) > size(o) + size(r) + gap) return false; } return true; });
let made = 0; const put = (b, gap = .4) => { if (clash(b, gap)) return false; placed.push(b); building({ seed: ++made, ...b }); return true; };
const keep = (x, y, hx, hy, turn = 0) => placed.push({ x, y, hx, hy, turn }), z = height;

// Landmarks first. Each quarter has its own shape and purpose, so the eye has places to go.
{ const [x, y] = [-34, 66], g = z(x, y), t = -.12; // The hall and its colonnade crown the western height.
  building({ x, y, hx: 15, hy: 8.5, turn: t, h: 13, seed: 901, wall: X.pale, roof: ROOFS[2] }); building({ x: x + 21, y: y - 1, hx: 4.4, hy: 4.8, turn: t, h: 21, seed: 902, wall: X.pale, roof: ROOFS[2] });
  for (let k = -6; k <= 6; k++) { const px = x - 1 + k * 2.75, py = y - 11.6 - k * .33; s.solid((a, b, c) => [Math.min(Math.hypot(a - px, b - py) - .62, box(a - px, b - py, c - g - 7.6, 1, 1, .5)), 0], [px, py, g + 3.6], [1.1, 1.1, 4.7], () => ({ look: X.pale })); }
  s.solid((a, b, c) => { const u = (a - x + 1) * Math.cos(t) + (b - y + 11.6) * Math.sin(t), v = (b - y + 11.6) * Math.cos(t) - (a - x + 1) * Math.sin(t); return [box(u, v - 1, c - g - 8.6, 18, 2.4, .65, .1), 0]; }, [x - 1, y - 11, g + 8.6], [18.5, 5.5, 1.2], (a, b, c, n) => ({ look: X.pale, part: n[2] > .6 ? 1 : 0 })); keep(x + 3, y - 8, 24, 20, t); }
{ const [x, y] = [52, 74]; // A royal official's house: tiled ranges round a garden.
  for (const [a, b, hx, hy, h] of [[0, 11, 16, 4, 6.5], [-12.5, -1, 3.6, 8, 5.5], [12.5, -1, 3.6, 8, 5.5]]) building({ x: x + a, y: y + b, hx: hy > hx ? hy : hx, hy: hy > hx ? hx : hy, turn: hy > hx ? Math.PI / 2 : 0, h, top: z(x, y), kind: "tiled", seed: 920 + a, wall: WALLS[4] });
  building({ x, y: y - 11, hx: 16, hy: .8, turn: 0, h: 2.6, top: z(x, y), seed: 925, wall: WALLS[4] }); keep(x, y, 18, 17); }
{ const [x, y] = [-66, 6], g = z(x, y); // The spring pool, with steps down to the water.
  s.solid((a, b, c) => { const u = a - x, v = b - y, w = c - g; const rim = Math.max(box(u, v, w - .4, 11, 7.5, 1.5, .2), -box(u, v, w - 3, 9, 5.6, 2), -box(u, v, w - 3, 7.6, 4.4, 2.5)), water = box(u, v, w - .55, 7.7, 4.5, .12); return water < rim ? [water, 1] : [rim, 0]; }, [x, y, g + .8], [11.5, 8, 1.8], (a, b, c, n, part) => (part ? { look: X.water, part: 1 } : { look: X.pale, part: n[2] > .6 ? 2 : 3 })); keep(x, y, 13, 10); }
const market = [16, -22]; keep(...market, 17, 10, -.2); // Cloth stalls on the open market place.
for (let k = 0; k < 16; k++) { const x = market[0] - 13 + (k % 6) * 5.2 + 1.5 * rand(), y = market[1] + 6 - Math.floor(k / 6) * 6 - 1.2 * rand(), g = z(x, y), t = (rand() - .5) * .7, c = Math.cos(t), q = Math.sin(t), l = X.cloth[k % 4]; if (Math.abs(x - market[0]) > 15) continue; s.solid((X_, Y_, Z) => { const a = (X_ - x) * c + (Y_ - y) * q, b = (Y_ - y) * c - (X_ - x) * q; return [Math.min(box(a, b, Z - g - 2.5 - .22 * b + .12 * a * a / 4, 1.9, 1.45, .12) * .8, Math.hypot(Math.abs(a) - 1.7, Math.abs(b) - 1.2) + Math.max(0, Z - g - 2.4) - .1), 0]; }, [x, y, g + 1.5], [2.6, 2.4, 1.8], () => ({ look: l })); }

const angleOf = (x, y) => { const e = 5; return Math.atan2(height(x, y + e) - height(x, y - e), height(x + e, y) - height(x - e, y)) - Math.PI / 2; };
for (let k = 0; k < 15000; k++) {
  const a = rand() * Math.PI * 2, r = 103 * Math.sqrt(rand()), [x, y] = edge(a, r), east = x > 30 && y < 44, rich = y > 52 && !east, big = k < 900;
  const hx = (big ? 5.5 : rich ? 4.4 : east ? 2.6 : 3) + rand() * (big ? 3.5 : 2.4), hy = hx * (.6 + .35 * rand()), turn = angleOf(x, y) + .3 * noise(x / 22, y / 22) + .16 * (rand() - .5), pick = rand();
  if (toStreet(x, y) < Math.min(hx, hy) * .92 + .2) continue; if (reach(x, y) > 104) continue;
  const kind = big ? (pick < .62 ? "court" : "upper") : pick < .3 ? "upper" : pick < .42 && rich ? "court" : "plain", tone = noise(x / 26 + 5, y / 26) * 3 + rand() * 4;
  put({ x, y, hx, hy, turn, h: (kind === "court" ? 4 : 3.6) + (rand() < .16 ? 3.4 : 0) + 1.3 * rand(), kind, wall: WALLS[clamp(Math.floor(tone + 1), 0, 5)], roof: ROOFS[Math.floor(rand() * 6)] }, east ? .5 : .6);
}
for (const [x, y] of [[-88, 34], [84, 20], [-6, 104]]) put({ x, y, hx: 5, hy: 5, turn: 0, h: 11, kind: "round", wall: WALLS[3], roof: ROOFS[2] });

function rampart(x, y, hx, hy, h, turn, seed, round = false) {
  const c = Math.cos(turn), q = Math.sin(turn), g = height(x, y), low = g - 10, up = g + h;
  s.solid((X_, Y_, Z) => { const u = X_ - x, v = Y_ - y, a = u * c + v * q, b = v * c - u * q, ang = round ? Math.atan2(v, u) * hx : a + b; let d = round ? Math.max(Math.hypot(u, v) - hx - .05 * (up - Z) * .5, Z - up, -Math.max(Math.hypot(u, v) - hx + .8, up - 1.4 - Z)) : Math.max(box(a, b, Z - (up + low) / 2, hx, hy, (up - low) / 2, .3), -box(a, b, Z - up, hx - .7, hy - .7, 1.2)); if (Z > up - 1.5) d = Math.max(d, Math.min(.9 - Math.abs(((ang + 300) % 3.2) - 1.6), Z - up + 1.5)); return [d * .85 + .15 * noise(X_ / 2, Y_ / 2, Z / 2), 0]; },
    [x, y, (up + low) / 2], [hx * Math.abs(c) + hy * Math.abs(q) + 1.2, hy * Math.abs(c) + hx * Math.abs(q) + 1.2, (up - low) / 2 + .5], (X_, Y_, Z, n) => ({ look: n[2] > .6 ? M.wall : M.city, part: n[2] > .6 ? 1 : 2, bias: .02 }));
}
cityWall.forEach(([x, y], i) => {
  const [X_, Y_] = cityWall[(i + 1) % 34], turn = Math.atan2(Y_ - y, X_ - x), long = Math.hypot(X_ - x, Y_ - y);
  if (i !== 33) for (const t of [.25, .75]) rampart(x + (X_ - x) * t, y + (Y_ - y) * t, long / 4 + .5, 1.5, 8.5, turn, i);
  if (i === 0 || i === 33) rampart(x, y, 5, 5.4, 17, turn, i); else if (i % 4 === 1) rampart(x, y, 4.6, 4.6, 12 + 4 * hash(i), turn, i, hash(i, 5) > .5); else if (i % 4 === 3) rampart(x, y, 3.4, 3.8, 11, turn, i);
});
{ const [a, b] = [cityWall[33], cityWall[0]], x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, g = height(x, y), w = Math.abs(b[0] - a[0]) / 2;
  s.solid((X_, Y_, Z) => { const u = X_ - x; return [Math.max(box(u, Y_ - y, Z - g - 2, w, 3.2, 10, .3), -Math.max(Math.abs(u) - 3, Z - g - 5.5 + .3 * u * u)), 0]; }, [x, y, g + 2], [w, 3.5, 11], (X_, Y_, Z, n) => ({ look: Z < g + 6 && Math.abs(X_ - x) < 3.1 ? M.dark : n[2] > .6 ? M.wall : M.city, part: n[2] > .6 ? 1 : 2 })); }

function palm(x, y, h) {
  const g = height(x, y); s.solid((X_, Y_, Z) => { const u = X_ - x, v = Y_ - y, w = Z - g - h, r = Math.hypot(u, v), a = Math.atan2(v, u), e = Math.max(Math.abs(w + .16 * r * r - .5) - .22, r - 2.1 - 1.1 * Math.cos(9 * a)) * .5, d = cap(X_, Y_, Z, [x, y, g - 1, x + .3, y, g + h, .34, .24]); return e < d ? [e, 1] : [d, 0]; }, [x, y, g + h / 2 + .5], [3.3, 3.3, h / 2 + 1.6], (X_, Y_, Z, n, p) => ({ look: p ? X.palm : M.bark }));
}
for (const [x, y] of [[-52, 12], [-54, 1], [-80, 8], [-76, -3], [50, 72], [54, 70], [48, 66], [31, -14], [-1, -14], [-12, 44], [8, 40]]) palm(x + rand(), y + rand(), 6 + 3 * rand());
{ const [x, y] = [-118, -92], g = height(x, y); s.solid((a, b, c) => [Math.max(Math.hypot(a - x, b - y) - 9 - .4 * noise(a, b), Math.abs(c - g) - .8), 0], [x, y, g], [10, 10, 1], (a, b, c, n) => ({ look: n[2] > .6 ? ROOFS[1] : M.wall, part: n[2] > .6 ? 1 : 0 })); keep(x, y, 11, 11); } // A threshing floor.
for (const [x, y, t] of [[-133, -82, .3], [118, -112, -.3], [130, -106, .2], [-150, -168, .1], [-139, -174, -.2], [96, -196, .2]]) put({ x, y, hx: 5 + 2 * rand(), hy: 4, turn: t, h: 4.4, kind: rand() < .5 ? "court" : "upper", wall: WALLS[made % 6], roof: ROOFS[made % 5] });
for (let k = 0; k < 900; k++) { const [x, y] = edge(rand() * 6.283, 108 * Math.sqrt(rand())); if (toStreet(x, y) < 2 || clash({ x, y, hx: 1.3, hy: 1.3, turn: 0 }, 0)) continue; keep(x, y, 2.4, 2.4); tree(x, y, 1.5 + rand(), rand() * 1.05); }

function tree(x, y, size, k) {
  const z = height(x, y), cypress = k > .93;
  if (cypress) return s.solid((X, Y, Z) => { const w = clamp((Z - z) / (size * 3.4)); return [(Math.hypot(X - x, Y - y) - size * .55 * Math.sin(Math.PI * Math.sqrt(w)) ** .8 - .1) * .5 + .25 * noise(X, Y, Z), 0]; }, [x, y, z + size * 1.7], [size, size, size * 1.9], () => ({ look: M.dome }));
  s.solid((X, Y, Z) => { const e = Math.hypot(X - x, Y - y, (Z - z - size * 1.15) * 1.3) - size + .75 * noise(X / 1.5, Y / 1.5, Z / 1.3 + k * 50) + .3 * noise(X * 1.5, Y * 1.5, Z * 1.5), d = cap(X, Y, Z, [x, y, z - 1, x, y, z + size, .5, .4]); return e < d ? [e * .7, 1] : [d, 0]; }, [x, y, z + size], [size * 1.3, size * 1.3, size * 1.3], (X, Y, Z, n, p) => ({ look: p ? (k > .5 ? M.leaf : M.leafB) : M.bark }));
}
let trees = 0;
for (let y = 235; y > -520; y -= 9.5) for (let x = -240; x < 240; x += 9.5) {
  const px = x + 5 * (rand() - .5), py = y + 5 * (rand() - .5), r = reach(px, py); if (toRoad(px, py) < 9 || r < 124 || clash({ x: px, y: py, hx: 3, hy: 3, turn: 0 }, 0)) continue;
  let want = 0; if (r < 205) want = noise(px / 34, py / 34) > .12 ? .55 : .05; else { const [p, id] = field(px, py), [, near] = field(px + 5, py); want = p[2] > .66 && p[2] < .84 ? .9 : id !== near ? .22 : .012; }
  if (rand() < want) { tree(px, py, 2.7 + 1.5 * rand(), rand()); trees++; }
}
console.log(made, "houses", trees, "trees");
s.save("survey-city-on-a-hill", "City on a hill, seen from the south", "A walled Galilean hill city in pale limestone. A pillared hall crowns the western height, with a tiled official's house to the east, a spring pool, a market place inside the gate, and crowded lanes between. The gate faces the viewer, and a road winds down from it between olives and fields. Imagined: Matthew 5:14 names no city. Reasoned: houses, wall and farming follow the hill towns of first-century Galilee.", rand);
