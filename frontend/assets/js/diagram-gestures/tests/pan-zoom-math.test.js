// Pan and zoom maths tests — node:test + node:assert.
// Imports the real pan-zoom-math.js: the same functions pan-zoom.js calls.

const { test, describe, before } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { pathToFileURL } = require("url");

let math;
before(async () => {
  math = await import(
    pathToFileURL(path.resolve(__dirname, "..", "pan-zoom-math.js")).href
  );
});

const BOX = { minX: 0, minY: 0, maxX: 4000, maxY: 1000 };
const SIZE = { width: 1000, height: 600 };

describe("zoomAt", () => {
  test("keeps the anchor point still on screen", () => {
    const view = { x: -200, y: -100, scale: 1 };
    const point = { x: 300, y: 200 };
    const worldBefore = {
      x: (point.x - view.x) / view.scale,
      y: (point.y - view.y) / view.scale,
    };
    const next = math.zoomAt(view, point, 2, { minScale: 0.1, maxScale: 10 });
    assert.equal(next.scale, 2);
    assert.equal((point.x - next.x) / next.scale, worldBefore.x);
    assert.equal((point.y - next.y) / next.scale, worldBefore.y);
  });

  test("clamps the scale to the limits", () => {
    const view = { x: 0, y: 0, scale: 2.9 };
    const next = math.zoomAt(view, { x: 500, y: 300 }, 2, {
      minScale: 0.3,
      maxScale: 3,
    });
    assert.equal(next.scale, 3);
  });

  test("a non-finite factor keeps the last good view", () => {
    const view = { x: -10, y: -20, scale: 1.5 };
    assert.deepEqual(math.zoomAt(view, { x: 0, y: 0 }, NaN), view);
    assert.deepEqual(math.zoomAt(view, { x: Infinity, y: 0 }, 2), view);
  });
});

describe("pinch", () => {
  test("keeps the middle of the two fingers still while zooming", () => {
    const view = { x: -500, y: -200, scale: 1 };
    const previous = [
      { x: 400, y: 300 },
      { x: 600, y: 300 },
    ];
    const next = [
      { x: 300, y: 300 },
      { x: 700, y: 300 },
    ];
    const result = math.pinch(previous, next, view, {
      minScale: 0.1,
      maxScale: 10,
    });
    assert.equal(result.scale, 2);
    // Midpoint (500, 300) held world point (1000, 500); it still does.
    assert.equal((500 - result.x) / result.scale, 1000);
    assert.equal((300 - result.y) / result.scale, 500);
  });

  test("follows a moving midpoint", () => {
    const view = { x: 0, y: 0, scale: 1 };
    const result = math.pinch(
      [
        { x: 400, y: 300 },
        { x: 600, y: 300 },
      ],
      [
        { x: 450, y: 320 },
        { x: 650, y: 320 },
      ],
      view,
    );
    assert.deepEqual(result, { x: 50, y: 20, scale: 1 });
  });
});

describe("clampView", () => {
  test("a far drag is clamped so the middle stays on the diagram", () => {
    const far = math.clampView({ x: -100000, y: 100000, scale: 1 }, SIZE, BOX);
    // Centre world point (500 - x, 300 - y) must sit inside the box.
    assert.equal((SIZE.width / 2 - far.x) / far.scale, BOX.maxX);
    assert.equal((SIZE.height / 2 - far.y) / far.scale, BOX.minY);
  });

  test("a view inside the box is unchanged", () => {
    const view = { x: -1000, y: -200, scale: 1 };
    assert.deepEqual(math.clampView(view, SIZE, BOX), view);
  });

  test("no viewport size yet leaves the view alone", () => {
    const view = { x: -100000, y: 0, scale: 2 };
    assert.deepEqual(
      math.clampView(view, { width: 0, height: 0 }, BOX),
      view,
    );
  });
});

describe("revealBox", () => {
  test("pans the least amount to show a box past the right edge", () => {
    const view = { x: 0, y: 0, scale: 1 };
    const next = math.revealBox(view, SIZE, {
      minX: 1200,
      minY: 100,
      maxX: 1220,
      maxY: 120,
    });
    assert.equal(next.x, -220);
    assert.equal(next.y, 0);
  });

  test("a visible box moves nothing", () => {
    const view = { x: -100, y: -50, scale: 1 };
    assert.deepEqual(
      math.revealBox(view, SIZE, { minX: 200, minY: 100, maxX: 220, maxY: 120 }),
      view,
    );
  });
});
