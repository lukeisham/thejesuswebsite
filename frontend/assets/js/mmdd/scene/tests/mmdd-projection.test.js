// Smoke test of mmdd-projection.js.

import { test } from "node:test";
import assert from "node:assert/strict";
import { project } from "../mmdd-projection.js";

const camera = { x: 30, y: -20, scale: 0.5, focus: 0 };
const size = { width: 800, height: 600 };

test("at the focus depth it equals the pan and zoom transform", () => {
  const at = project({ x: 100, y: 200, z: 0 }, camera, size);
  assert.deepEqual([at.x, at.y, at.scale], [80, 80, 0.5]);
});

test("a far point moves less than a near one when the view moves", () => {
  const shift = (z) =>
    project({ x: 0, y: 0, z }, { ...camera, x: camera.x + 100 }, size).x - project({ x: 0, y: 0, z }, camera, size).x;
  assert.ok(shift(1000) < shift(0) && shift(0) < shift(-300));
});

test("a point behind the camera is not drawn", () => {
  assert.equal(project({ x: 0, y: 0, z: -900 }, camera, size).visible, false);
});
