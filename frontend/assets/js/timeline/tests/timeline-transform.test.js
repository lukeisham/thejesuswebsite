// Timeline transform tests — node:test + node:assert.
// Imports the real timeline-transform.js. The expected numbers are written out
// by hand from a layout of 45 periods of 100 px, so a change to the era spans
// fails here. One case widens a period.

const { test, describe, before } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { pathToFileURL } = require("url");

const MODULE = path.resolve(__dirname, "..", "timeline-transform.js");
const LAYOUT_MODULE = path.resolve(__dirname, "..", "..", "cluster-logic", "period-layout.js");

let getEraWorldBounds;
let computePanForEra;
let clampPan;
let computePeriodLayout;
let uniform;

before(async () => {
  ({ getEraWorldBounds, computePanForEra, clampPan } = await import(pathToFileURL(MODULE).href));
  ({ computePeriodLayout } = await import(pathToFileURL(LAYOUT_MODULE).href));
  uniform = computePeriodLayout(new Array(45).fill(0));
});

// ── Tests ────────────────────────────────────────────────────────────────────

describe("TimelineTransform — getEraWorldBounds", () => {
  test("returns bounds for a known era", () => {
    const bounds = getEraWorldBounds("Life", uniform);
    assert.ok(bounds !== null);
    assert.ok(typeof bounds.minX === "number");
    assert.ok(typeof bounds.maxX === "number");
    // Life spans periods 13-15: first period centre = 13*100+50 = 1350
    assert.strictEqual(bounds.minX, 1350 - 50); // 1300
    // Life ends at period 15: centre = 15*100+50 = 1550
    assert.strictEqual(bounds.maxX, 1550 + 50); // 1600
  });

  test("bounds for PassionWeek cover 16 periods (25-40)", () => {
    const bounds = getEraWorldBounds("PassionWeek", uniform);
    assert.ok(bounds !== null);
    // start=25: periodX(25)=2550, minX=2500
    assert.strictEqual(bounds.minX, 2500);
    // end=40: periodX(40)=4050, maxX=4100
    assert.strictEqual(bounds.maxX, 4100);
  });

  test("returns null for an unrecognised era key", () => {
    assert.strictEqual(getEraWorldBounds("InvalidEra", uniform), null);
    assert.strictEqual(getEraWorldBounds("", uniform), null);
  });

  test('"all" / "All" sentinel returns full-timeline bounds', () => {
    const allBounds = getEraWorldBounds("all", uniform);
    assert.ok(allBounds !== null);
    assert.strictEqual(allBounds.minX, 0);
    // Last period index: 44, periodX(44)=4450, maxX=4450+50=4500
    assert.strictEqual(allBounds.maxX, 4500);

    // "All" (capital A) returns the same
    const AllBounds = getEraWorldBounds("All", uniform);
    assert.deepStrictEqual(AllBounds, allBounds);
  });
});

describe("TimelineTransform — a wide period", () => {
  test("widens its era and moves the eras after it", () => {
    const counts = new Array(45).fill(0);
    counts[14] = 200; // 800 px, inside the Life era
    const layout = computePeriodLayout(counts);
    const life = getEraWorldBounds("Life", layout);
    assert.deepStrictEqual([life.minX, life.maxX], [1300, 2300]);
    assert.strictEqual(getEraWorldBounds("PassionWeek", layout).minX, 3200);
    assert.strictEqual(computePanForEra("Life", layout, 1280, 1.0).panX, 640 - 1800);
    assert.strictEqual(getEraWorldBounds("all", layout).maxX, 5200);
  });
});

describe("TimelineTransform — computePanForEra", () => {
  test("centres Life era at scale 1.0 in a 1280px viewport", () => {
    const pan = computePanForEra("Life", uniform, 1280, 1.0);
    assert.ok(pan !== null);
    // Life centre = (1300 + 1600)/2 = 1450
    // panX = 1280/2 - 1450*1.0 = 640 - 1450 = -810
    assert.strictEqual(pan.panX, -810);
    assert.strictEqual(pan.panY, 0);
  });

  test("centres Life era at scale 2.0 in a 1280px viewport", () => {
    const pan = computePanForEra("Life", uniform, 1280, 2.0);
    assert.ok(pan !== null);
    // panX = 640 - 1450*2.0 = 640 - 2900 = -2260
    assert.strictEqual(pan.panX, -2260);
  });

  test('returns valid pan for "all" era (reset to default)', () => {
    const pan = computePanForEra("all", uniform, 1280, 1.0);
    assert.ok(pan !== null);
    // Full timeline centre = 4500/2 = 2250
    // panX = 640 - 2250*1.0 = -1610
    assert.strictEqual(pan.panX, -1610);
  });

  test("defaults scale to 1.0 when omitted", () => {
    const withScale = computePanForEra("Life", uniform, 1280, 1.0);
    const withoutScale = computePanForEra("Life", uniform, 1280);
    assert.deepStrictEqual(withScale, withoutScale);
  });

  test("returns null for an unrecognised era key", () => {
    assert.strictEqual(computePanForEra("InvalidEra", uniform, 1280, 1.0), null);
  });

  test("Post-Passion era at scale 0.5 centres correctly", () => {
    // Post-Passion: start=41, end=44 (4 periods)
    // periodX(41)=4150, minX=4100; periodX(44)=4450, maxX=4500
    // centre = 4300
    const pan = computePanForEra("Post-Passion", uniform, 1280, 0.5);
    assert.ok(pan !== null);
    assert.strictEqual(pan.panX, 640 - 4300 * 0.5); // 640 - 2150 = -1510
    assert.strictEqual(pan.panX, -1510);
  });
});

describe("TimelineTransform — clampPan", () => {
  test("passes through a safe pan value", () => {
    const clamped = clampPan(-500, 0, 1.0, 3800);
    assert.strictEqual(clamped.panX, -500);
    assert.strictEqual(clamped.panY, 0);
  });

  test("clamps panX away from left edge when too far left", () => {
    // worldWidth=3800, scale=1.0, scaledWorld=3800
    // minPanX = -3800 * 0.9 = -3420
    const clamped = clampPan(-5000, 0, 1.0, 3800);
    assert.strictEqual(clamped.panX, -3420);
  });

  test("clamps panX away from right edge when too far right", () => {
    // maxPanX = 3800 * 0.1 = 380
    const clamped = clampPan(2000, 0, 1.0, 3800);
    assert.strictEqual(clamped.panX, 380);
  });

  test("scale affects the clamp bounds", () => {
    // At scale 2.0, scaledWorld = 7600
    // minPanX = -7600 * 0.9 = -6840
    const clamped = clampPan(-7000, 0, 2.0, 3800);
    assert.strictEqual(clamped.panX, -6840);
  });
});
