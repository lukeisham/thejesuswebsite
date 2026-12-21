// Smoke tests for api/scripts/map-places/check-map-places.js.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { checkMapPlaces } = require("../scripts/map-places/check-map-places");
const { toViewBox } = require("../scripts/map-places/map-position");
const { findPlace } = require("../scripts/map-places/map-places");

function town(name, x, y) {
  return `<circle cx="${x}" cy="${y}" r="3"/><text x="${x + 5}" y="${y}" font-size="10">${name}</text>`;
}

test("a place drawn where its coordinates put it passes, and one drawn 5 km away does not", () => {
  const joppa = findPlace("Joppa");
  const right = toViewBox("judea", joppa.lat, joppa.lng);
  const svg = `<svg><g>${town("Joppa", right.x, right.y)}</g><g>${town("Joppa", right.x + 30, right.y)}</g></svg>`;
  const result = checkMapPlaces("judea", svg);
  assert.equal(result.checked, 2);
  assert.equal(result.off.length, 1);
  assert.ok(result.off[0].km > 4 && result.off[0].km < 6);
});

test("a labelled place with no coordinates is reported", () => {
  const result = checkMapPlaces("judea", `<svg><g>${town("Atlantis", 100, 100)}</g></svg>`);
  assert.deepEqual(result.unknown, ["Atlantis"]);
});
