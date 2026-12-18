// Timeline offset maths tests — node:test + node:assert.
// The expected numbers are the mapping that the public timeline used before the
// maths moved into one module, so a stored node must not move.

const { test, describe, before } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { pathToFileURL } = require("url");

const MODULE = path.resolve(__dirname, "..", "timeline-offsets.js");

let offsets;

before(async () => {
  // Node detects the ES module syntax, so the real module and its geometry
  // import load as they are.
  offsets = await import(pathToFileURL(MODULE).href);
});

describe("timeline offsets: pixel conversion", () => {
  test("x offset moves 100 px per unit", () => {
    assert.equal(offsets.offsetXToPixels(0.1), 10);
    assert.equal(offsets.offsetXToPixels(-0.25), -25);
  });

  test("y offset scales by the 280 px canvas height", () => {
    assert.equal(offsets.offsetYToPixels(0.1), 28);
    assert.equal(offsets.offsetYToPixels(-0.5), -140);
  });

  test("pixels convert back to the same offset", () => {
    for (const f of [-0.4, -0.123, 0, 0.0059, 0.44]) {
      assert.ok(Math.abs(offsets.pixelsToOffsetX(offsets.offsetXToPixels(f)) - f) < 1e-12);
      assert.ok(Math.abs(offsets.pixelsToOffsetY(offsets.offsetYToPixels(f)) - f) < 1e-12);
    }
  });

  test("the spine is at 50% and the stored mapping adds half the pixels", () => {
    assert.equal(offsets.crossAxisToTopPercent(0), 50);
    assert.equal(offsets.crossAxisToTopPercent(offsets.offsetYToPixels(0.1)), 64);
    assert.equal(offsets.crossAxisToTopPercent(-20), 40);
  });

  test("topPercentToCrossAxis inverts crossAxisToTopPercent", () => {
    assert.equal(offsets.topPercentToCrossAxis(offsets.crossAxisToTopPercent(40)), 40);
  });

  test("crossAxisToVerticalLeftPx halves the cross-axis offset", () => {
    assert.equal(offsets.crossAxisToVerticalLeftPx(40), 20);
  });
});

describe("timeline offsets: pointer distance", () => {
  test("a pointer distance in the dot field moves the dot by the same distance", () => {
    // The dot's on-screen top is crossAxisToTopPercent(c) percent of the 280 px field.
    const fieldHeight = 280;
    for (const boxPixels of [-60, -7, 0, 25, 100]) {
      const c = offsets.boxPixelsToCrossAxisPixels(boxPixels);
      const movedPixels =
        ((offsets.crossAxisToTopPercent(c) - offsets.crossAxisToTopPercent(0)) / 100) *
        fieldHeight;
      assert.ok(Math.abs(movedPixels - boxPixels) < 1e-9);
    }
  });
});

describe("timeline offsets: clamps", () => {
  test("limits match the API limits and the drag margin", () => {
    assert.equal(offsets.OFFSET_LIMIT_X, 10);
    assert.equal(offsets.OFFSET_LIMIT_Y, 0.4);
    assert.equal(offsets.DRAG_MARGIN_X, 0.05);
  });

  test("a node is drawn inside its period", () => {
    assert.equal(offsets.clampToPeriod(3, 100), 0.5);
    assert.equal(offsets.clampToPeriod(-3, 800), -3);
    assert.equal(offsets.clampToPeriod(9, 800), 4);
    assert.equal(offsets.clampToPeriod(90, 4000), 10);
  });

  test("in a 100 px period a drag stops at 0.45 on x", () => {
    assert.equal(offsets.clampDragOffsetX(0.49, 0, 100), 0.45);
    assert.equal(offsets.clampDragOffsetX(-0.7, 0, 100), -0.45);
    assert.equal(offsets.clampDragOffsetX(0.2, 0, 100), 0.2);
  });

  test("in an 800 px period a drag reaches 3.95 either way", () => {
    assert.equal(offsets.clampDragOffsetX(5, 0, 800), 3.95);
    assert.equal(offsets.clampDragOffsetX(-5, 0, 800), -3.95);
  });

  test("a start of 0.5 stays at 0.5 going outwards", () => {
    assert.equal(offsets.clampDragOffsetX(0.5, 0.5, 100), 0.5);
    assert.equal(offsets.clampDragOffsetX(0.9, 0.5, 100), 0.5);
    assert.equal(offsets.clampDragOffsetX(-0.5, -0.5, 100), -0.5);
  });

  test("a start of 0.5 can move inwards to 0.3", () => {
    assert.equal(offsets.clampDragOffsetX(0.3, 0.5, 100), 0.3);
  });

  test("no result passes the edge of the period", () => {
    assert.equal(offsets.clampDragOffsetX(2, 2, 100), 0.5);
    assert.equal(offsets.clampDragOffsetX(-2, -2, 100), -0.5);
  });

  test("an invalid period width warns and counts as one unit", () => {
    const original = console.warn;
    let warned = 0;
    console.warn = () => { warned++; };
    try {
      assert.equal(offsets.clampToPeriod(3), 0.5);
    } finally {
      console.warn = original;
    }
    assert.equal(warned, 1);
  });

  test("y stops at 0.4", () => {
    assert.equal(offsets.clampOffsetY(0.9), 0.4);
    assert.equal(offsets.clampOffsetY(-0.9), -0.4);
    assert.equal(offsets.clampOffsetY(-0.1), -0.1);
  });
});
