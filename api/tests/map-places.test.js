// Smoke tests for api/scripts/map-places/map-places.js.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { MAP_PLACES, findPlace } = require("../scripts/map-places/map-places");

test("every place has coordinates and a source, and no name is used twice", () => {
  const names = MAP_PLACES.flatMap((place) => [place.name, ...(place.also ?? [])].map((name) => name.toLowerCase()));
  assert.equal(new Set(names).size, names.length, "a name is listed for two places");
  for (const place of MAP_PLACES) {
    assert.ok(Number.isFinite(place.lat) && Number.isFinite(place.lng), `${place.name} has no coordinates`);
    assert.match(place.source, /^(OpenBible|Pleiades|Wikipedia): /, `${place.name} has no source`);
  }
});

test("a label finds its place whatever its case or question mark", () => {
  assert.equal(findPlace("JERUSALEM").name, "Jerusalem");
  assert.equal(findPlace("Arimathea?").name, "Arimathea");
  assert.equal(findPlace("Hierosolyma").name, "Jerusalem");
});

test("an unknown label finds nothing", () => {
  assert.equal(findPlace("Atlantis"), undefined);
});
