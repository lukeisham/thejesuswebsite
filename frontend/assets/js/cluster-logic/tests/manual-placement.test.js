const { test, describe, before } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

let placeNode;
let height;

before(async () => {
  ({ placeNode } = await import(
    pathToFileURL(path.resolve(__dirname, "..", "manual-placement.js")).href
  ));
  ({ TIMELINE_CANVAS_HEIGHT_PX: height } = await import(
    pathToFileURL(path.resolve(__dirname, "../../timeline/timeline-geometry.js")).href
  ));
});

const PERIOD = { centre: 500, width: 100, offsetX: null, offsetY: null };

describe("placeNode", () => {
  test("a stored offset is where the node is drawn", () => {
    const spot = placeNode({ ...PERIOD, index: 0, count: 3, offsetX: 0.25, offsetY: 0.1 });
    assert.equal(spot.x, 525);
    assert.equal(spot.topPercent, 50 + (0.1 * height) / 2);
  });

  test("unplaced nodes form a column centred on the spine", () => {
    const tops = [0, 1, 2].map((index) => placeNode({ ...PERIOD, index, count: 3 }).topPercent);
    const step = (12 * 100) / height; // 12 screen px as a percentage
    assert.equal(tops[1], 50);
    assert.ok(Math.abs(tops[2] - tops[1] - step) < 1e-9);
    assert.ok(Math.abs(tops[1] - tops[0] - step) < 1e-9);
  });

  test("a long column wraps into columns beside each other", () => {
    const first = placeNode({ ...PERIOD, index: 0, count: 11 });
    const eleventh = placeNode({ ...PERIOD, index: 10, count: 11 });
    assert.equal(first.x, 480);
    assert.equal(eleventh.x, 520);
    assert.equal(eleventh.topPercent, 50);
  });

  test("a stored x past the edge of its period stays inside it", () => {
    assert.equal(placeNode({ ...PERIOD, index: 0, count: 1, offsetX: 9 }).x, 550);
  });
});
