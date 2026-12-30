// Flick level: the Samaritan stops on the Jericho road (Luke 10:30-34).
import { C, Scene, box, clamp, fbm, hash, mix, noise, randomFrom, smooth } from "./engrave.mjs";
import { donkey, person } from "./figures.mjs";

const rand = randomFrom(1030), s = new Scene({ scale: 10.2, tilt: 38, cy: 545 });
const roadX = (y) => 15 * Math.sin(y / 23 + .35) + 5 * Math.sin(y / 11.3 + 1) - 2;
const wadiX = (y) => roadX(y) + 24 + 5 * Math.sin(y / 17) + 1.5 * noise(y / 5, 2);
const height = (x, y) => {
  const side = x - roadX(y), bed = x - wadiX(y), rough = fbm(x / 21, y / 21, 6);
  const west = smooth(3.5, 40, -side) * (31 + 9 * noise(y / 30, 1)) * (1 + .7 * rough), east = smooth(4, 40, bed) * (27 + 8 * noise(y / 26, 5)) * (1 + .7 * rough);
  let h = west + east, step = 4.6 + 2.4 * noise(x / 26, y / 26); // Limestone weathers into ledges.
  const k = h / step, t = k - Math.floor(k); h = h * .66 + .34 * step * (Math.floor(k) + smooth(.32, .8, t));
  h += (3.2 * rough + .45 * fbm(x / 4, y / 4, 4)) * smooth(2.6, 9, Math.abs(side));
  h -= 5.2 * Math.exp(-((bed / 4.6) ** 2)) - .5 * noise(x / 1.6, y / 1.6) * Math.exp(-((bed / 4) ** 2));
  const open = Math.exp(-(((x - roadX(-4) - 9) / 9) ** 2) - ((y + 4) / 5) ** 2); h = h * (1 - .92 * open) + .3 * open; // Level ground for the focus.
  return h + .045 * Math.max(0, y) + .06 * noise(x, y);
};
const M = { road: s.material(mix(C.paper, C.earth, .34), { dense: -.14, len: .5 }), rock: s.material(mix(C.paper, mix(C.stone, C.earth, .4), .85), { len: .55, dense: -.05 }), cliff: s.material(mix(C.stone, C.inkLight, .12), { len: .5, dense: -.04 }), soil: s.material(mix(C.paper, C.earth, .78), { len: .5, dense: -.05 }), scrub: s.material(mix(C.paper, mix(C.earth, C.green, .65), .8), { len: .4, dense: -.04 }), bed: s.material(mix(C.paper, mix(C.stone, C.hill, .22), .7), { len: .4 }),
  far: s.material(mix(C.paper, mix(C.earth, C.hill, .55), .7), { ink: C.inkLight, len: .6, dense: -.05 }), farCliff: s.material(mix(C.paper, mix(C.stone, C.hill, .6), .8), { ink: C.inkLight, len: .6 }), stone: s.material(mix(C.stone, C.paper, .2), { len: .4 }), bush: s.material("#8b9670", { len: .3, dense: .08 }), bushB: s.material("#a19c70", { len: .3, dense: .05 }) };
s.ground(height, (x, y, h, n) => {
  const side = Math.abs(x - roadX(y)), steep = 1 - n[2], bed = Math.abs(x - wadiX(y)), back = y + 46 * fbm(x / 26, y / 26, 5) > 68;
  if (side < 2.5 + .4 * noise(x / 2, y / 2)) { const rut = Math.abs(Math.abs(x - roadX(y)) - .85) < .13; return { look: M.road, bias: (rut ? .1 : -.05) + .08 * fbm(x, y, 3) }; }
  if (back) return { look: steep > .3 ? M.farCliff : M.far, bias: .3 * steep };
  if (bed < 3 + .6 * noise(x, y / 3)) return { look: M.bed, bias: .03 };
  if (steep > .34) return { look: M.cliff, bias: -.03 + .12 * noise(x / 2, h * 1.4) };
  if (steep > .14) return { look: M.rock, bias: .08 };
  return { look: fbm(x / 9 + 4, y / 9, 4) > .13 ? M.scrub : M.soil, bias: .03 + .1 * fbm(x / 2, y / 2, 3) };
}, -170, 190);

const spot = -4, sx = roadX(spot) + 8.2, clear = (x, y) => Math.hypot(x - sx + 1, y - spot) < 8.5;
for (let k = 0; k < 760; k++) {
  const y = -85 + rand() * 195, bed = rand() < .3, x = bed ? wadiX(y) + (rand() - .5) * 7 : (rand() - .5) * 108; if (Math.abs(x - roadX(y)) < 3.2 || clear(x, y)) continue;
  const z = height(x, y), r = (bed ? .3 : .22) + (bed ? .6 : 1.15) * rand() ** 5, q = rand() * 90;
  if (bed || rand() < .52) s.solid((X, Y, Z) => { const a = (X - x) / r, b = (Y - y) / r, c = (Z - z) / r, d = Math.max(Math.hypot(a, b, c * 1.35) - 1, Math.abs(a * .8 + b * .6) - .82, Math.abs(c + a * .3) - .62) + .3 * noise(a * 1.3 + q, b * 1.3, c * 1.3); return [d * r * .7, 0]; }, [x, y, z], [r * 1.4, r * 1.4, r * 1.2], () => ({ look: M.stone, bias: .03 }));
  else { const w = r * 1.25; s.solid((X, Y, Z) => { const a = (X - x) / w, b = (Y - y) / w, c = (Z - z) / w; return [(Math.hypot(a, b, c * 1.2 - .35) - .85 + .42 * noise(a * 3 + q, b * 3, c * 3) + .2 * noise(a * 7, b * 7 + q, c * 7)) * w * .6, 0]; }, [x, y, z + w * .3], [w * 1.3, w * 1.3, w * 1.2], () => ({ look: q > 45 ? M.bush : M.bushB })); }
}
for (let k = 0; k < 1100; k++) { const x = (rand() - .5) * 108, y = -88 + rand() * 190; if (Math.abs(x - roadX(y)) < 3 || clear(x, y)) continue; const h = 1.6 + 2.6 * rand(); s.mark(x, y, [-1, 0, 1].map((q) => [[q * .6, 0], [q * 1.4 + .3 * rand(), h]]), rand() < .5 ? "#75835f" : C.inkLight, .45); }

const Z = (x, y) => height(x, y);
const cx = sx + .4, cz = Z(cx, spot);
// Luke 10:34: he set him on his own animal. Three separate outlines read at Flick, where a kneeling pair does not.
donkey(s, cx - .6, spot, cz, 1);
person(s, { x: cx - .75, y: spot - .02, z: cz + .66, face: Math.PI / 2, pose: "ride", hands: "lap", tunic: "#efe4cb", mantle: "#5f7386", beard: false, seed: 6 });
person(s, { x: cx + 1.35, y: spot - .25, z: cz, face: Math.PI / 2 - .25, pose: "walk", hands: "staff", tunic: "#dcc59c", mantle: "#a34a33", main: true, seed: 3 });
s.focus(cx + .3, spot + .6, 95, .45);
// The priest and the Levite wear ordinary dress away from the Temple (§15.22).
for (const [y, mantle, seed] of [[24, C.garments[1], 5], [44, C.garments[3], 8]]) { const x = roadX(y) + 1.95; person(s, { x, y, z: Z(x, y), face: Math.PI + (seed > 6 ? .3 : -.5), pose: "walk", hands: "staff", tunic: "#d2c09a", mantle, cover: seed > 6 ? "#b7a98f" : null, seed }); }
s.save("flick-good-samaritan", "The Samaritan on the Jericho road, seen from the south", "A worn road bends between ledged limestone hills, with a dry stream bed to its east. Beside the road a Samaritan leads his donkey, with the wounded man on its back. Farther up the road two travellers walk on. Attested: the road between Jerusalem and Jericho. Imagined: this bend and its people, from Luke 10:30-34.", rand);
