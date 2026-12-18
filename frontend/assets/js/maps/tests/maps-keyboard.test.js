// Maps keyboard tests — node:test + node:assert.
// A keyboard-focused pin is panned into view by the shared gesture
// controller, which calls revealBox from diagram-gestures/pan-zoom-math.js.
// This imports the real function, as the controller does.

const { test, describe, before } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { pathToFileURL } = require("url");

let revealBox;
before(async () => {
  ({ revealBox } = await import(
    pathToFileURL(
      path.resolve(__dirname, "..", "..", "diagram-gestures", "pan-zoom-math.js"),
    ).href
  ));
});

// A 1000×800 viewport on a picture of the same size at scale 1, zoomed to
// the middle at scale 2: the view is {x: -500, y: -400, scale: 2}.
const SIZE = { width: 1000, height: 800 };
const VIEW = { x: -500, y: -400, scale: 2 };
const pinAt = (fractionX, fractionY) => ({
  minX: fractionX * 1000 - 8,
  minY: fractionY * 800 - 8,
  maxX: fractionX * 1000 + 8,
  maxY: fractionY * 800 + 8,
});

describe("maps keyboard: revealing a focused pin", () => {
  test("a pin in view needs no pan", () => {
    assert.deepEqual(revealBox(VIEW, SIZE, pinAt(0.5, 0.5)), VIEW);
  });

  test("a pin past the right edge pans left just enough", () => {
    const next = revealBox(VIEW, SIZE, pinAt(0.95, 0.5));
    // Pin right edge on screen: -500 + 958 * 2 = 1416; pan by 416.
    assert.equal(next.x, VIEW.x - 416);
    assert.equal(next.y, VIEW.y);
    assert.equal(next.scale, 2);
  });

  test("a pin past the top edge pans down just enough", () => {
    const next = revealBox(VIEW, SIZE, pinAt(0.5, 0.05));
    // Pin top on screen: -400 + 32 * 2 = -336; pan by 336.
    assert.equal(next.y, VIEW.y + 336);
    assert.equal(next.x, VIEW.x);
  });
});
