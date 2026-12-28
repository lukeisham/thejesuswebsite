// Smoke test of mmdd-physics.js.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createPhysics, MAX_STEPS } from "../mmdd-physics.js";

const card = (id, x, y) => ({ id, x, y, width: 100, height: 40 });

function settled(targets) {
  const physics = createPhysics();
  physics.setTargets(targets);
  let steps = 0;
  while (physics.step()) steps += 1;
  return { physics, steps };
}

test("a lone card rests on its point", () => {
  assert.deepEqual(settled([card("a", 0, 0)]).physics.offset("a"), { dx: 0, dy: 0 });
});

test("two cards on one spot separate, the same way each time, and stop", () => {
  const first = settled([card("a", 5, 5), card("b", 5, 5)]);
  const gap = first.physics.offset("b").dy - first.physics.offset("a").dy;
  assert.ok(gap >= 40, `gap was ${gap}`);
  assert.ok(first.steps < MAX_STEPS);
  assert.deepEqual(settled([card("b", 5, 5), card("a", 5, 5)]).physics.offset("a"), first.physics.offset("a"));
});
