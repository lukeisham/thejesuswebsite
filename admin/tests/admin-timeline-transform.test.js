// The expected numbers are written out by hand from a layout of 47 periods,
// 100 px each, so a change to the era spans in timeline-geometry.js fails here.
// The maths is a hand-kept copy of the public timeline-transform.js, and
// frontend/assets/js/timeline/tests/timeline-transform.test.js guards that one.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const sourceDir = path.resolve(__dirname, "..", "assets", "js", "admin-timeline");
const geomPath = path.join(sourceDir, "timeline-geometry.js");
const transformPath = path.join(sourceDir, "timeline-transform.js");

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

function createSandbox(widths = new Array(47).fill(100)) {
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
    // Life spans period indexes 15-17.
    assert.strictEqual(bounds.minX, 1500);
    assert.strictEqual(bounds.maxX, 1800);
  });

  test("bounds for PassionWeek cover 16 periods (indexes 27-42)", () => {
    var ctx = createSandbox();
    var bounds = ctx.Transform.getEraWorldBounds("PassionWeek");
    assert.ok(bounds !== null);
    assert.strictEqual(bounds.minX, 2700);
    assert.strictEqual(bounds.maxX, 4300);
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
    assert.strictEqual(allBounds.maxX, 4700);

    var AllBounds = ctx.Transform.getEraWorldBounds("All");
    assert.deepStrictEqual(AllBounds, allBounds);
  });
});

describe("AdminTimelineTransform — a wide period", () => {
  test("widens its era and moves the eras after it", () => {
    const widths = new Array(47).fill(100);
    widths[16] = 800;
    const ctx = createSandbox(widths);
    const life = ctx.Transform.getEraWorldBounds("Life");
    assert.deepStrictEqual([life.minX, life.maxX], [1500, 2500]);
    assert.strictEqual(ctx.Transform.getEraWorldBounds("PassionWeek").minX, 3400);
    assert.strictEqual(ctx.Transform.computePanForEra("Life", 1280, 1.0).panX, 640 - 2000);
  });
});

describe("AdminTimelineTransform — computePanForEra", () => {
  test("centres Life era at scale 1.0 in a 1280px viewport", () => {
    var ctx = createSandbox();
    var pan = ctx.Transform.computePanForEra("Life", 1280, 1.0);
    assert.ok(pan !== null);
    // Life centre = (1500+1800)/2 = 1650; panX = 640 - 1650 = -1010
    assert.strictEqual(pan.panX, -1010);
    assert.strictEqual(pan.panY, 0);
  });

  test("centres Life era at scale 2.0 in a 1280px viewport", () => {
    var ctx = createSandbox();
    var pan = ctx.Transform.computePanForEra("Life", 1280, 2.0);
    assert.ok(pan !== null);
    assert.strictEqual(pan.panX, -2660);
  });

  test('returns valid pan for "all" era (reset to default)', () => {
    var ctx = createSandbox();
    var pan = ctx.Transform.computePanForEra("all", 1280, 1.0);
    assert.ok(pan !== null);
    // Full timeline centre = 2350; panX = 640 - 2350 = -1710
    assert.strictEqual(pan.panX, -1710);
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
