// People and animals as soft solids, about seven heads tall (style guide §15.44).
import { C, box, cap, melt, mix, noise } from "./engrave.mjs";

// Joints in metres: right, forward, up. L and R are the figure's own sides.
const POSES = {
  stand: { head: [0, .03, 1.58], chest: [0, 0, 1.33], hip: [0, 0, .92], knee: [[-.1, .03, .5], [.1, .02, .5]], foot: [[-.11, .02, .04], [.12, .05, .04]], skirt: 1 },
  walk: { head: [0, .08, 1.57], chest: [0, .04, 1.32], hip: [0, 0, .92], knee: [[-.09, .16, .5], [.09, -.02, .5]], foot: [[-.1, .3, .04], [.1, -.26, .07]], skirt: 1 },
  sit: { head: [0, .06, 1.2], chest: [0, 0, .97], hip: [0, -.04, .55], knee: [[-.15, .42, .53], [.15, .42, .53]], foot: [[-.14, .46, .04], [.15, .42, .04]] },
  ride: { head: [0, .2, 1.1], chest: [0, .08, .9], hip: [0, -.04, .5], knee: [[-.27, .16, .42], [.27, .16, .42]], foot: [[-.3, .14, .02], [.3, .14, .02]] }, // Slumped, astride.
  floor: { head: [0, .07, .83], chest: [0, .02, .6], hip: [0, -.02, .16], knee: [[-.36, .26, .13], [.36, .26, .13]], foot: [[.1, .4, .06], [-.1, .4, .06]] },
  stoop: { head: [0, .5, 1.12], chest: [0, .26, .92], hip: [0, -.12, .46], knee: [[-.14, .3, .46], [.14, .16, .1]], foot: [[-.14, .34, .04], [.14, -.34, .07]] },
};
const HANDS = {
  fold: [[-.24, .12, -.27], [.02, .24, -.3], [.24, .12, -.27], [-.02, .25, -.27]],
  lap: [[-.24, .06, -.25], [-.08, .3, -.34], [.24, .06, -.25], [.08, .3, -.34]],
  teach: [[-.25, .06, -.25], [-.1, .32, -.33], [.31, .13, -.2], [.4, .3, .1]],
  scroll: [[-.24, .1, -.26], [-.07, .27, -.2], [.24, .1, -.26], [.08, .27, -.2]],
  staff: [[-.22, .04, -.27], [-.16, .2, -.4], [.27, .1, -.2], [.3, .34, -.1]],
  reach: [[-.2, .24, -.26], [-.12, .42, -.52], [.2, .26, -.26], [.14, .46, -.52]],
};

/** Adds one person to a scene. @param {object} scene @param {object} who Place, `face` (0 looks south), `pose`, `hands`, dress colours, `size` and `main`. @returns {void} */
export function person(scene, { x, y, z = 0, face = 0, pose = "stand", hands = "fold", tunic, mantle, cover = null, beard = true, hair = "#4b3a2d", size = 1, main = false, seed = 1 }) {
  const j = POSES[pose], h = HANDS[hands], c = j.chest, p = j.hip, k = j.head, tilt = noise(seed * 3.1, 2) * .025;
  const lerp = (t, dx = 0, dy = 0) => [c[0] + (p[0] - c[0]) * t + dx, c[1] + (p[1] - c[1]) * t + dy, c[2] + (p[2] - c[2]) * t];
  const arm = (i) => [c[0] + h[i][0], c[1] + h[i][1], c[2] + h[i][2]], add = (a, dx, dy, dz) => [a[0] + dx, a[1] + dy, a[2] + dz];
  const sL = add(c, -.17, 0, .03), sR = add(c, .17, 0, .03);
  const robe = [[...sL, ...sR, .078, .078], [...c, ...p, .15, .165], [...sL, ...arm(0), .07, .072], [...arm(0), ...arm(1), .068, .055], [...sR, ...arm(2), .07, .072], [...arm(2), ...arm(3), .068, .055]];
  for (let i = 0; i < 2; i++) robe.push([...add(p, i ? .08 : -.08, 0, 0), ...j.knee[i], .135, .115], [...j.knee[i], ...add(j.foot[i], 0, -.05, .12), .11, j.skirt ? .13 : .1]);
  if (j.skirt) robe.push([...p, 0, .02, .24, .16, .2]);
  if (pose === "sit") robe.push([0, .4, .5, 0, .43, .17, .14, .16], [-.13, .42, .3, .13, .42, .3, .12, .12]); // Cloth hangs from knee to knee.
  const wrap = [[...add(sL, 0, 0, .03), ...lerp(.95, -.19), .095, .125], [...lerp(.02, 0, -.08), ...lerp(1, 0, -.1), .135, .165], [...lerp(-.05, -.12, .09), ...lerp(.7, .14, .13), .062, .07], [...lerp(.7, .14, .13), ...lerp(1, -.12, .17), .07, .085]];
  if (j.skirt) wrap.push([...lerp(1, -.13, 0), -.13, 0, .42, .125, .13], [...lerp(1, 0, -.1), 0, -.09, .4, .16, .17]);
  else wrap.push([...lerp(.9, .12, .2), ...lerp(1, -.13, .26), .09, .1]);
  const K = [k[0] + tilt, k[1], k[2]], f = (dx, dy, dz) => [K[0] + dx, K[1] + dy, K[2] + dz];
  const flesh = [[...f(0, .015, -.045), ...f(0, .01, .03), .073, .086], [...f(0, .098, -.005), ...f(0, .108, -.022), .012, .016], [...f(0, -.02, -.08), ...c, .052, .06]];
  for (const i of [1, 3]) flesh.push([...arm(i), ...add(arm(i), 0, .06, i === 3 && hands === "teach" ? .08 : 0), .04, .032]);
  for (const a of j.foot) flesh.push([...add(a, 0, -.05, .02), ...add(a, 0, .11, 0), .044, .036]);
  const locks = [[...f(0, -.03, .035), ...f(0, -.055, -.09), .1, .078]]; if (beard) locks.push([...f(0, .068, -.075), ...f(0, .055, -.13), .046, .03]);
  const cloth = cover && [[...f(0, -.024, .036), ...f(0, -.07, -.15), .114, .135], [...f(0, -.07, -.15), ...lerp(.35, 0, -.09), .14, .16]];
  const props = hands === "scroll" ? [[...add(arm(1), .02, .06, -.12), ...add(arm(1), .02, .06, .16), .032, .032], [...add(arm(3), -.02, .06, -.12), ...add(arm(3), -.02, .06, .16), .032, .032]]
    : hands === "staff" ? [[...add(arm(3), 0, .04, .42), arm(3)[0] + .03, arm(3)[1] + .1, 0, .017, .015]] : [];
  const join = (X, Y, Z, list, m) => { let d = 9; for (const s of list) d = melt(d, cap(X, Y, Z, s), m); return d; };
  const cs = Math.cos(face), sn = Math.sin(face), a = seed * 1.7;
  const body = (wx, wy, wz) => {
    const dx = (wx - x) / size, dy = (wy - y) / size, Z = (wz - z) / size, X = dx * cs + dy * sn, Y = dx * sn - dy * cs;
    let d = Math.max(join(X, Y, Z, robe, .085) + .011 * Math.sin(X * 40 + Y * 24 + Z * 4 + a), .05 - Z), part = 0, e;
    if ((e = join(X, Y, Z, wrap, .07) + .011 * Math.sin(X * 24 - Z * 27 + Y * 17 + a)) < d) { d = e; part = 1; }
    if ((e = join(X, Y, Z, flesh, .02)) < d) { d = e; part = 2; }
    if ((e = join(X, Y, Z, locks, .02) + .004 * Math.sin(X * 90 + a)) < d) { d = e; part = 3; }
    if (cloth && (e = join(X, Y, Z, cloth, .05) + .006 * Math.sin(X * 50 + Z * 14 + a)) < d) { d = e; part = 4; }
    for (const s of props) if ((e = cap(X, Y, Z, s)) < d) { d = e; part = 5; }
    return [d * size, part];
  };
  const ink = { ink: C.figureInk, flat: scene.scale < 15, weight: main ? 1.55 : scene.scale < 15 ? 1.2 : 1 }, m = [scene.material(tunic, ink), scene.material(mantle, ink), scene.material(mix("#dcb48f", C.skin, .75), { ...ink, len: .5 }), scene.material(hair, { ...ink, len: .5 }), scene.material(cover ?? mantle, ink), scene.material("#cdb48a", ink)];
  const calm = main ? -.1 : 0;
  scene.solid(body, [x, y, z + .85 * size], [.75 * size, .75 * size, .95 * size], (X, Y, Z, n, part) => ({ look: m[part], bias: part === 2 && Z - z > k[2] * size - .15 ? .16 : calm }));
}

/** @param {object} scene @param {number} x @param {number} y @param {number} z @param {number} [way] 1 faces east, -1 west. @returns {void} */
export function donkey(scene, x, y, z, way = 1) {
  const hide = [[-.45, 0, .9, .42, 0, .93, .23, .21], [.42, 0, .98, .74, 0, 1.28, .14, .09], [.74, 0, 1.3, 1.02, 0, 1.12, .095, .055], [.7, .05, 1.36, .64, .09, 1.58, .03, .02], [.7, -.05, 1.36, .66, -.1, 1.57, .03, .02], [-.66, 0, .98, -.76, 0, .5, .025, .03]];
  for (const [a, b] of [[-.5, .1], [-.42, -.1], [.38, .1], [.46, -.1]]) hide.push([a, b, .8, a + .03, b, .4, .085, .045], [a + .03, b, .4, a, b, .04, .042, .045]);
  const m = [scene.material("#77695b", { ink: C.figureInk, len: .5, flat: scene.scale < 15, weight: 1.35 }), scene.material(C.garments[2], { ink: C.figureInk, flat: scene.scale < 15, weight: 1.35 })];
  scene.solid((X, Y, Z) => { const a = (X - x) * way, b = Y - y, c = Z - z; let d = 9; for (const s of hide) d = melt(d, cap(a, b, c, s), .06); const e = box(a + .05, b, c - 1.02, .27, .3, .17, .1); return e < d ? [e, 1] : [d, 0]; }, [x, y, z + .8], [1.15, .5, .9], (X, Y, Z, n, part) => ({ look: m[part] }));
}
