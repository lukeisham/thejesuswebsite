const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildRings, crossesItself } = require("../scripts/build-globe-land");

const polygon = (ring) => ({ features: [{ geometry: { type: "Polygon", coordinates: [[...ring, ring[0]]] } }] });

test("a bow tie crosses itself and a square does not", () => {
  assert.equal(crossesItself([[0, 0], [1, 1], [1, 0], [0, 1]]), true);
  assert.equal(crossesItself([[0, 0], [1, 0], [1, 1], [0, 1]]), false);
});

test("a twist in a coast is cut off and the rest is kept", () => {
  const coast = [[0, 0], [20, 0], [20, 10], [10, 10], [9, 12], [10, 12], [9, 10], [0, 10]];
  const { land } = buildRings(polygon(coast));
  assert.equal(land.length, 1);
  assert.equal(crossesItself(land[0]), false);
  assert.ok(land[0].length >= 6);
});
