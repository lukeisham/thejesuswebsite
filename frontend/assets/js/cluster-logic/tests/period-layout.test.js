// Period layout tests — node:test + node:assert.
// Imports the real module. Checks the widths that the node counts give, the
// running starts, the visible range and one guard.

const { test, describe, before } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { pathToFileURL } = require("url");

let periods;

before(async () => {
  periods = await import(pathToFileURL(path.resolve(__dirname, "..", "period-layout.js")).href);
});

describe("computePeriodLayout", () => {
  test("0, 10 and 11 nodes keep a 100 px period", () => {
    assert.deepEqual(periods.computePeriodLayout([0, 10, 11]).widths, [100, 100, 100]);
  });

  test("200 nodes give 800 px, and starts are the running sum of widths", () => {
    const layout = periods.computePeriodLayout([3, 200, 0]);
    assert.deepEqual(layout.widths, [100, 800, 100]);
    assert.deepEqual(layout.starts, [0, 100, 900]);
    assert.equal(layout.total, 1000);
    assert.equal(periods.periodCentre(layout, 1), 500);
  });

  test("one node per row widens a dense period by 24 px a node", () => {
    const layout = periods.computePeriodLayout([10, 200], periods.DENSE_ROW_OPTIONS);
    assert.deepEqual(layout.widths, [100, 4800]);
  });

  test("a period is dense above 10 nodes", () => {
    assert.equal(periods.isDensePeriod(10), false);
    assert.equal(periods.isDensePeriod(11), true);
  });

  test("a bad input warns", () => {
    const original = console.warn;
    let warned = 0;
    console.warn = () => { warned++; };
    try {
      assert.equal(periods.computePeriodLayout(null).total, 0);
      assert.deepEqual(periods.computePeriodLayout([-1]).widths, [100]);
    } finally {
      console.warn = original;
    }
    assert.equal(warned, 2);
  });
});

describe("visiblePeriodRange", () => {
  test("leaves out a period more than one view away", () => {
    const layout = periods.computePeriodLayout(new Array(45).fill(0));
    // View 0..500 px, so periods from -500 to 1000 px are drawn.
    assert.deepEqual(periods.visiblePeriodRange(layout, 0, 1, 500), { first: 0, last: 9 });
    assert.deepEqual(periods.visiblePeriodRange(layout, -2000, 1, 500), { first: 15, last: 29 });
  });
});
