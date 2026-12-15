// Map tooltip position tests — node:test + node:assert.
// Imports the real module; the position maths is not copied here.

const { test, describe, before } = require("node:test");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const path = require("node:path");

let eventPoint;
let placeTooltip;

before(async () => {
  const moduleUrl = pathToFileURL(
    path.join(__dirname, "..", "maps-tooltip-position.js"),
  );
  ({ eventPoint, placeTooltip } = await import(moduleUrl));
});

const SIZE = { width: 200, height: 60 };
const VIEWPORT = { width: 1000, height: 800 };

describe("placeTooltip", () => {
  test("happy path puts the tooltip right of and above the pointer", () => {
    assert.deepEqual(placeTooltip({ x: 100, y: 100 }, SIZE, VIEWPORT), {
      left: 116,
      top: 92,
    });
  });

  test("flips to the left at the right edge", () => {
    assert.deepEqual(placeTooltip({ x: 950, y: 100 }, SIZE, VIEWPORT), {
      left: 734,
      top: 92,
    });
  });

  test("flips below at the top edge", () => {
    assert.deepEqual(placeTooltip({ x: 100, y: 4 }, SIZE, VIEWPORT), {
      left: 116,
      top: 20,
    });
  });

  test("flips above at the bottom edge", () => {
    assert.deepEqual(placeTooltip({ x: 100, y: 790 }, SIZE, VIEWPORT), {
      left: 116,
      top: 722,
    });
  });

  test("left and top are never negative", () => {
    const placed = placeTooltip(
      { x: 10, y: 10 },
      { width: 400, height: 400 },
      { width: 300, height: 300 },
    );
    assert.ok(placed.left >= 0, `left ${placed.left} is negative`);
    assert.ok(placed.top >= 0, `top ${placed.top} is negative`);
  });
});

describe("eventPoint", () => {
  test("reads a mouse event", () => {
    assert.deepEqual(eventPoint({ clientX: 30, clientY: 40 }), {
      x: 30,
      y: 40,
    });
  });

  test("reads a touch event", () => {
    assert.deepEqual(
      eventPoint({ touches: [{ clientX: 50, clientY: 60 }] }),
      { x: 50, y: 60 },
    );
    assert.deepEqual(
      eventPoint({ changedTouches: [{ clientX: 70, clientY: 80 }] }),
      { x: 70, y: 80 },
    );
  });

  test("returns null for an event with no point", () => {
    assert.equal(eventPoint({}), null);
    assert.equal(eventPoint({ touches: [] }), null);
  });
});
