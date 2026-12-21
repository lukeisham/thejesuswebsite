// Smoke tests for api/scripts/map-places/read-map-markers.js.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { readMapMarkers } = require("../scripts/map-places/read-map-markers");
const { START, END, MAPS_DIR } = require("../scripts/map-furniture/build-map-furniture");

test("a dot and the name beside it make one marker; the halo copy and the key do not", () => {
  const svg = `<svg><g id="towns">
    <circle cx="100" cy="200" r="3"/><circle cx="100" cy="200" r="1.4"/>
    <text x="94" y="196" font-size="10" stroke="#fff">Joppa</text><text x="94" y="196" font-size="10">Joppa</text>
    </g>${START}<g><circle cx="5" cy="5" r="3"/><text x="10" y="8">City</text></g>${END}</svg>`;
  assert.deepEqual(readMapMarkers(svg), [{ name: "Joppa", x: 100, y: 200 }]);
});

test("a label far from the last circle, or in another group, is not a marker", () => {
  const svg = `<svg><g><circle cx="10" cy="10" r="3"/></g><g><text x="12" y="12">GALILEE</text></g>
    <g><circle cx="10" cy="10" r="3"/><text x="400" y="400" font-size="12">TEMPLE</text></g></svg>`;
  assert.deepEqual(readMapMarkers(svg), []);
});

test("every live map but Jerusalem still has its places found", () => {
  for (const mapKey of ["roman-empire", "levant", "judea", "galilee"]) {
    const markers = readMapMarkers(fs.readFileSync(path.join(MAPS_DIR, `${mapKey}.svg`), "utf8"));
    assert.ok(markers.length >= 30, `${mapKey}.svg: only ${markers.length} places found; has the art changed how it draws a place?`);
  }
});
