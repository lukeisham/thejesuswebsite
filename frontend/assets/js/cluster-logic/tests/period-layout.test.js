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
  test("up to 10 nodes keep the plain width, 170 px for the first period and 100 px after", () => {
    assert.deepEqual(periods.computePeriodLayout([0, 10, 11]).widths, [170, 100, 100]);
  });

  test("200 nodes give 800 px, and starts are the running sum of widths", () => {
    const layout = periods.computePeriodLayout([3, 200, 0]);
    assert.deepEqual(layout.widths, [170, 800, 100]);
    assert.deepEqual(layout.starts, [0, 170, 970]);
    assert.equal(layout.total, 1070);
    assert.equal(periods.periodCentre(layout, 1), 570);
  });


  test("the wider periods are the ones their comment names", () => {
    const source = require("node:fs").readFileSync(
      path.resolve(__dirname, "..", "..", "timeline", "timeline-data.js"), "utf8");
    const order = source.match(/TIMELINE_PERIODS = \[([^\]]*)\]/)[1].match(/\w+/g);
    assert.deepEqual(
      [...periods.MIN_PERIOD_PX.keys()].map((i) => order[i]),
      [
        "PreIncarnation", "OldTestamentIsaiah",
        "EarlyLifeUnborn", "EarlyLifeBirth", "EarlyLifeInfancy", "EarlyLifeChildhood",
        "LifeTradie", "LifeBaptism", "LifeTemptation",
        "JudeanTeachingTemple", "JudeanMissionSeventy", "JudeanOutsideJudea",
        "JudeanRaisingLazarus", "JudeanFinalJourney",
      ],
    );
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
      assert.deepEqual(periods.computePeriodLayout([-1]).widths, [170]);
    } finally {
      console.warn = original;
    }
    assert.equal(warned, 2);
  });
});

describe("visiblePeriodRange", () => {
  test("leaves out a period more than one view away", () => {
    const layout = periods.computePeriodLayout(new Array(47).fill(0));
    // View 0..500 px, so periods from -500 to 1000 px are drawn.
    assert.deepEqual(periods.visiblePeriodRange(layout, 0, 1, 500), { first: 0, last: 8 });
    assert.deepEqual(periods.visiblePeriodRange(layout, -2000, 1, 500), { first: 9, last: 19 });
  });
});
