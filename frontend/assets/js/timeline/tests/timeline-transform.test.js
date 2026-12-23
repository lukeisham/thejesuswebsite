// Timeline transform tests — node:test + node:assert.
// Imports the real timeline-transform.js. The expected numbers are written out
// by hand from a layout of 47 periods, 100 px each but the first (170 px) and
// Isaiah (600 px), so a change to the era spans
// fails here. One case widens a period.

const { test, describe, before } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { pathToFileURL } = require("url");

const MODULE = path.resolve(__dirname, "..", "timeline-transform.js");
const LAYOUT_MODULE = path.resolve(__dirname, "..", "..", "cluster-logic", "period-layout.js");

let getEraWorldBounds;
let computePanForEra;
let computePeriodLayout;
let uniform;

before(async () => {
  ({ getEraWorldBounds, computePanForEra } = await import(pathToFileURL(MODULE).href));
  ({ computePeriodLayout } = await import(pathToFileURL(LAYOUT_MODULE).href));
  uniform = computePeriodLayout(new Array(47).fill(0));
});

// ── Tests ────────────────────────────────────────────────────────────────────

describe("TimelineTransform — getEraWorldBounds", () => {
  test("returns bounds for a known era", () => {
    const bounds = getEraWorldBounds("Life", uniform);
    assert.ok(bounds !== null);
    assert.ok(typeof bounds.minX === "number");
    assert.ok(typeof bounds.maxX === "number");
    // Life spans periods 16-18; a period after Isaiah (8) starts at
    // 100 * i + 570.
    assert.strictEqual(bounds.minX, 2070);
    assert.strictEqual(bounds.maxX, 2370);
  });

  test("bounds for PassionWeek cover 16 periods (27-42)", () => {
    const bounds = getEraWorldBounds("PassionWeek", uniform);
    assert.ok(bounds !== null);
    assert.strictEqual(bounds.minX, 3270);
    assert.strictEqual(bounds.maxX, 4870);
  });

  test("returns null for an unrecognised era key", () => {
    assert.strictEqual(getEraWorldBounds("InvalidEra", uniform), null);
    assert.strictEqual(getEraWorldBounds("", uniform), null);
  });

  test('"all" / "All" sentinel returns full-timeline bounds', () => {
    const allBounds = getEraWorldBounds("all", uniform);
    assert.ok(allBounds !== null);
    assert.strictEqual(allBounds.minX, 0);
    // The last period, 46, ends at 5270.
    assert.strictEqual(allBounds.maxX, 5270);

    // "All" (capital A) returns the same
    const AllBounds = getEraWorldBounds("All", uniform);
    assert.deepStrictEqual(AllBounds, allBounds);
  });
});

describe("TimelineTransform — a wide period", () => {
  test("widens its era and moves the eras after it", () => {
    const counts = new Array(47).fill(0);
    counts[17] = 200; // 800 px, inside the Life era
    const layout = computePeriodLayout(counts);
    const life = getEraWorldBounds("Life", layout);
    assert.deepStrictEqual([life.minX, life.maxX], [2070, 3070]);
    assert.strictEqual(getEraWorldBounds("PassionWeek", layout).minX, 3970);
    assert.strictEqual(computePanForEra("Life", layout, 1280, 1.0).panX, 640 - 2570);
    assert.strictEqual(getEraWorldBounds("all", layout).maxX, 5970);
  });
});

describe("TimelineTransform — computePanForEra", () => {
  test("centres Life era at scale 1.0 in a 1280px viewport", () => {
    const pan = computePanForEra("Life", uniform, 1280, 1.0);
    assert.ok(pan !== null);
    // Life centre = (2070 + 2370)/2 = 2220
    assert.strictEqual(pan.panX, -1580);
    assert.strictEqual(pan.panY, 0);
  });

  test("centres Life era at scale 2.0 in a 1280px viewport", () => {
    const pan = computePanForEra("Life", uniform, 1280, 2.0);
    assert.ok(pan !== null);
    // panX = 640 - 2220*2.0
    assert.strictEqual(pan.panX, -3800);
  });

  test('returns valid pan for "all" era (reset to default)', () => {
    const pan = computePanForEra("all", uniform, 1280, 1.0);
    assert.ok(pan !== null);
    // Full timeline centre = 5270/2 = 2635
    assert.strictEqual(pan.panX, -1995);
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
    // Post-Passion: periods 43-46, from 4870 to 5270, centre 5070
    const pan = computePanForEra("Post-Passion", uniform, 1280, 0.5);
    assert.ok(pan !== null);
    assert.strictEqual(pan.panX, -1895);
  });
});
