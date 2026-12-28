// Smoke test of mmdd-flow.js and mmdd-camera.js.

import { test } from "node:test";
import assert from "node:assert/strict";
import { segmentPath } from "../mmdd-flow.js";
import { createCamera } from "../mmdd-camera.js";

test("a segment starts and ends on its two records", () => {
  const d = segmentPath({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 60, y: 30 }, { x: 60, y: 30 });
  assert.equal(d, "M0 0 C10 5 50 25 60 30");
});

function rig(isStill) {
  let view = { x: 0, y: 0, scale: 2 };
  let focus = 0;
  let frames = 0;
  const camera = createCamera({
    getView: () => view,
    setView: (next) => (view = next),
    getSize: () => ({ width: 800, height: 600 }),
    getFocus: () => focus,
    setFocus: (value) => (focus = value),
    isStill,
    duration: 100,
    frame: (callback) => setImmediate(() => callback((frames += 50))),
  });
  return { camera, state: () => ({ view, focus, frames }) };
}

test("a flight ends with the point in the middle at its own depth", async () => {
  const { camera, state } = rig(() => false);
  assert.equal(await camera.flyTo({ x: 100, y: 100, z: 300 }), true);
  assert.deepEqual(state().view, { x: 200, y: 100, scale: 2 });
  assert.equal(state().focus, 300);
});

test("under reduced motion the view jumps", async () => {
  const { camera, state } = rig(() => true);
  await camera.flyTo({ x: 100, y: 100, z: 300 });
  assert.equal(state().frames, 0);
  assert.equal(state().focus, 300);
});
