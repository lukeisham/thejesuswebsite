// Smoke tests for api/scripts/map-places/map-places.js.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { MAP_PLACES, findPlace } = require("../scripts/map-places/map-places");

test("every place has coordinates and a source, and no name is used twice", () => {
  const names = MAP_PLACES.flatMap((place) => [place.name, ...(place.also ?? [])].map((name) => name.toLowerCase()));
  assert.equal(new Set(names).size, names.length, "a name is listed for two places");
  for (const place of MAP_PLACES) {
    assert.ok(Number.isFinite(place.lat) && Number.isFinite(place.lng), `${place.name} has no coordinates`);
    assert.match(place.source, /^(OpenBible|Pleiades|Wikipedia|Ordnance Survey of Jerusalem \(1864–65\)): /, `${place.name} has no source`);
  }
});

test("every place has a Pleiades page and how sure the match is, or says why it has none", () => {
  for (const place of MAP_PLACES) {
    if (place.pleiades === null) {
      assert.ok(place.pleiadesNote, `${place.name} has no Pleiades entry and no note saying why`);
    } else {
      assert.match(place.pleiades, /^https:\/\/pleiades\.stoa\.org\/places\/\d+$/, `${place.name}: not a Pleiades place page`);
      assert.ok(["sure", "likely", "doubtful"].includes(place.pleiadesMatch), `${place.name} does not say how sure its Pleiades match is`);
    }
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
