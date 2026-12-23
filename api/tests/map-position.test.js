// Smoke tests for api/scripts/map-places/map-position.js.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { toViewBox, fromViewBox, unitsPerKmAt, kmBetween } = require("../scripts/map-places/map-position");

test("a point goes to the viewBox and back", () => {
  const spot = toViewBox("judea", 31.77667, 35.23417);
  const back = fromViewBox("judea", spot.x, spot.y);
  assert.ok(Math.abs(back.lat - 31.77667) < 0.001 && Math.abs(back.lng - 35.23417) < 0.001);
});

test("the stretch shows in the units per km of each direction", () => {
  const galilee = unitsPerKmAt("galilee", 32.85, 35.45);
  const judea = unitsPerKmAt("judea", 31.75, 35);
  assert.ok(Math.abs(galilee.eastWest / galilee.northSouth - 1) < 0.02, "Galilee is drawn to its true shape");
  assert.ok(Math.abs(judea.eastWest / judea.northSouth - 1) < 0.02, "Judea is drawn to its true shape");

  // The Roman Empire spans too much latitude to be true to shape everywhere.
  const north = unitsPerKmAt("roman-empire", 50, 10);
  const south = unitsPerKmAt("roman-empire", 27, 10);
  assert.ok(north.eastWest / north.northSouth > 1.1, "the north is stretched east–west");
  assert.ok(south.eastWest / south.northSouth < 0.9, "the south is squeezed east–west");
});

test("the distance between two drawn points is measured on the ground", () => {
  const units = unitsPerKmAt("judea", 31.75, 35).northSouth;
  const a = toViewBox("judea", 31.75, 35);
  assert.ok(Math.abs(kmBetween("judea", a, { x: a.x, y: a.y + 10 * units }) - 10) < 0.05);
});
