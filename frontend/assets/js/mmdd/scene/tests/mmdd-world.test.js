// Smoke test of mmdd-world.js with an invented loader.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld, MAX_DIAGRAMS } from "../mmdd-world.js";

const subfields = Array.from({ length: 8 }, (_, i) => ({ key: `d${i}`, title: `D${i}`, x: i * 1000, y: 0, z: 0 }));
const node = (evidence_id, subfield) => ({ evidence_id, subfield, x: 10, y: 20, z: 30, title: `R${evidence_id}` });
const loader = {
  list: async () => subfields,
  load: async (key) => ({
    subfield: subfields.find((s) => s.key === key),
    nodes: [node(Number(key.slice(1)), key)],
    links: [],
    elsewhere: key === "d0" ? [node(7, "d7")] : [],
  }),
};

test("only the nearest diagrams are loaded, and far ones are dropped", async () => {
  const world = createWorld(loader);
  await world.init();
  await world.focus({ x: 0, y: 0 });
  assert.equal(world.loaded().size, MAX_DIAGRAMS);
  await world.focus({ x: 7500, y: 500 });
  assert.ok(world.loaded().has("d7") && !world.loaded().has("d0"));
});

test("a linked record in an unloaded diagram still has its place", async () => {
  const world = createWorld(loader);
  await world.init();
  await world.ensure("d0");
  assert.deepEqual(world.locate(7, "d0").point, { x: 7010, y: 20, z: 30 });
});
