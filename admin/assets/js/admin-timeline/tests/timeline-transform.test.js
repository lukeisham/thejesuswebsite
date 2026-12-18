// Admin timeline-transform tests — node:test + node:assert + vm.
// Tests the admin transform math module: era bounds, pan computation,
// and pan clamping.  Mirrors the frontend timeline-transform.test.js
// but runs against the admin implementation.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const geomPath = path.resolve(
  __dirname,
  "..",
  "timeline-geometry.js",
);
const transformPath = path.resolve(
  __dirname,
  "..",
  "timeline-transform.js",
);

const geomSource = fs.readFileSync(geomPath, "utf8");
const transformSource = fs.readFileSync(transformPath, "utf8");

// ── Sandbox setup ──────────────────────────────────────────────────────────

/** The axis as the transform reads it: a layout of `widths`, end to end. */
function fakeAxis(widths) {
  const starts = [];
  let total = 0;
  for (const width of widths) {
    starts.push(total);
    total += width;
  }
  return { getPeriodLayout: () => ({ starts, widths, total }) };
}

function createSandbox(widths = new Array(45).fill(100)) {
  var sandbox = {
    window: { AdminTimelineAxis: fakeAxis(widths) },
    document: {},
    console: {
      warn: function () {},
    },
  };

  // Load geometry module first (populates window.AdminTimelineGeometry)
  vm.runInNewContext(geomSource, sandbox);

  // Load transform module (depends on window.AdminTimelineGeometry)
  vm.runInNewContext(transformSource, sandbox);

  return {
    Transform: sandbox.window.AdminTimelineTransform,
    Geom: sandbox.window.AdminTimelineGeometry,
  };
}

// ── Tests ──────────────────────────────────────────────────────────────────

describe("AdminTimelineTransform — module loads", () => {
  test("module loads without throwing", () => {
    var ctx = createSandbox();
    assert.ok(ctx.Transform !== undefined);
    assert.strictEqual(typeof ctx.Transform.getEraWorldBounds, "function");
    assert.strictEqual(typeof ctx.Transform.computePanForEra, "function");
    assert.strictEqual(typeof ctx.Transform.clampPan, "function");
  });
});

describe("AdminTimelineTransform — getEraWorldBounds", () => {
  test("returns bounds for a known era", () => {
    var ctx = createSandbox();
    var bounds = ctx.Transform.getEraWorldBounds("Life");
    assert.ok(bounds !== null);
    // Life spans periods 13-15 of 100 px each.
    assert.strictEqual(bounds.minX, 1300);
    assert.strictEqual(bounds.maxX, 1600);
  });

  test("bounds for PassionWeek cover 16 periods (25-40)", () => {
    var ctx = createSandbox();
    var bounds = ctx.Transform.getEraWorldBounds("PassionWeek");
    assert.ok(bounds !== null);
    assert.strictEqual(bounds.minX, 2500);
    assert.strictEqual(bounds.maxX, 4100);
  });

  test("returns null for an unrecognised era key", () => {
    var ctx = createSandbox();
    assert.strictEqual(ctx.Transform.getEraWorldBounds("InvalidEra"), null);
    assert.strictEqual(ctx.Transform.getEraWorldBounds(""), null);
  });

  test('"all" / "All" sentinel returns full-timeline bounds', () => {
    var ctx = createSandbox();
    var allBounds = ctx.Transform.getEraWorldBounds("all");
    assert.ok(allBounds !== null);
    assert.strictEqual(allBounds.minX, 0);
    assert.strictEqual(allBounds.maxX, 4500);

    var AllBounds = ctx.Transform.getEraWorldBounds("All");
    assert.deepStrictEqual(AllBounds, allBounds);
  });
});

describe("AdminTimelineTransform — a wide period", () => {
  test("widens its era and moves the eras after it", () => {
    const widths = new Array(45).fill(100);
    widths[14] = 800;
    const ctx = createSandbox(widths);
    const life = ctx.Transform.getEraWorldBounds("Life");
    assert.deepStrictEqual([life.minX, life.maxX], [1300, 2300]);
    assert.strictEqual(ctx.Transform.getEraWorldBounds("PassionWeek").minX, 3200);
    assert.strictEqual(ctx.Transform.computePanForEra("Life", 1280, 1.0).panX, 640 - 1800);
  });
});

describe("AdminTimelineTransform — computePanForEra", () => {
  test("centres Life era at scale 1.0 in a 1280px viewport", () => {
    var ctx = createSandbox();
    var pan = ctx.Transform.computePanForEra("Life", 1280, 1.0);
    assert.ok(pan !== null);
    // Life centre = (1300+1600)/2 = 1450; panX = 640 - 1450 = -810
    assert.strictEqual(pan.panX, -810);
    assert.strictEqual(pan.panY, 0);
  });

  test("centres Life era at scale 2.0 in a 1280px viewport", () => {
    var ctx = createSandbox();
    var pan = ctx.Transform.computePanForEra("Life", 1280, 2.0);
    assert.ok(pan !== null);
    assert.strictEqual(pan.panX, -2260);
  });

  test('returns valid pan for "all" era (reset to default)', () => {
    var ctx = createSandbox();
    var pan = ctx.Transform.computePanForEra("all", 1280, 1.0);
    assert.ok(pan !== null);
    // Full timeline centre = 2250; panX = 640 - 2250 = -1610
    assert.strictEqual(pan.panX, -1610);
  });

  test("defaults scale to 1.0 when omitted", () => {
    var ctx = createSandbox();
    var withScale = ctx.Transform.computePanForEra("Life", 1280, 1.0);
    var withoutScale = ctx.Transform.computePanForEra("Life", 1280);
    assert.deepStrictEqual(withScale, withoutScale);
  });

  test("returns null for an unrecognised era key", () => {
    var ctx = createSandbox();
    assert.strictEqual(ctx.Transform.computePanForEra("InvalidEra", 1280, 1.0), null);
  });
});

describe("AdminTimelineTransform — clampPan", () => {
  test("passes through a safe pan value", () => {
    var ctx = createSandbox();
    var clamped = ctx.Transform.clampPan(-500, 0, 1.0, 3800);
    assert.strictEqual(clamped.panX, -500);
    assert.strictEqual(clamped.panY, 0);
  });

  test("clamps panX away from left edge when too far left", () => {
    var ctx = createSandbox();
    // minPanX = -3800 * 0.9 = -3420
    var clamped = ctx.Transform.clampPan(-5000, 0, 1.0, 3800);
    assert.strictEqual(clamped.panX, -3420);
  });

  test("clamps panX away from right edge when too far right", () => {
    var ctx = createSandbox();
    // maxPanX = 3800 * 0.1 = 380
    var clamped = ctx.Transform.clampPan(2000, 0, 1.0, 3800);
    assert.strictEqual(clamped.panX, 380);
  });

  test("scale affects the clamp bounds", () => {
    var ctx = createSandbox();
    // At scale 2.0, scaledWorld = 7600, minPanX = -6840
    var clamped = ctx.Transform.clampPan(-7000, 0, 2.0, 3800);
    assert.strictEqual(clamped.panX, -6840);
  });
});
