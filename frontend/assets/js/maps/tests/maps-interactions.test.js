// Maps interactions tests — node:test + node:assert.
// Imports the real module (no copy of its zoom code), so the start level is tested as shipped.

const { test, describe, before } = require("node:test");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const path = require("node:path");

let getZoomLevel;
let setInitialZoom;

before(async () => {
  const moduleUrl = pathToFileURL(
    path.join(__dirname, "..", "maps-interactions.js"),
  );
  ({ getZoomLevel, setInitialZoom } = await import(moduleUrl.href));
});

describe("setInitialZoom", () => {
  test("sets the level the controls count from", () => {
    setInitialZoom(2);
    assert.equal(getZoomLevel(), 2);
  });

  test("clamps above the 3.0× maximum", () => {
    setInitialZoom(9);
    assert.equal(getZoomLevel(), 3);
  });

  test("clamps below the 0.5× minimum", () => {
    setInitialZoom(0.1);
    assert.equal(getZoomLevel(), 0.5);
  });
});
