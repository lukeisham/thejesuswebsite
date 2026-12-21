// Smoke tests for api/scripts/map-places/place-on-map.js.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { placeOnMaps, parsePlaceArgs } = require("../scripts/map-places/place-on-map");

test("Jerusalem is on every map but Galilee", () => {
  const { lat, lng } = parsePlaceArgs(["Jerusalem"]);
  assert.deepEqual(placeOnMaps(lat, lng).map((spot) => spot.mapKey).sort(), ["jerusalem", "judea", "levant", "roman-empire"]);
});

test("a latitude and longitude are read as numbers", () => {
  assert.deepEqual(parsePlaceArgs(["32.88", "35.575"]), { label: "32.88, 35.575", lat: 32.88, lng: 35.575 });
});

test("an unknown name is refused with the usage", () => {
  assert.throws(() => parsePlaceArgs(["Atlantis"]), /No place "Atlantis"/);
});
