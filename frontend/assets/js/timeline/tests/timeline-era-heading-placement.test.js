// Timeline era heading placement tests — node:test + node:assert.
// Imports the real module. The band layout is covered with a module-loads
// check, a happy path, a wide period, the dates and a guard.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { pathToFileURL } = require("url");

const MODULE = path.resolve(__dirname, "..", "timeline-era-heading-placement.js");

// Same eras and spans as ERA_BOUNDARIES in timeline-data.js.
const ERA_BOUNDARIES = {
  PreIncarnation: { start: 0, end: 0, label: "Pre-Incarnation" },
  OldTestament: { start: 1, end: 10, label: "Old Testament" },
  EarlyLife: { start: 11, end: 14, label: "Early Life" },
  Life: { start: 15, end: 17, label: "Life" },
  GalileeMinistry: { start: 18, end: 21, label: "Galilean Ministry" },
  JudeanMinistry: { start: 22, end: 26, label: "Judean Ministry" },
  PassionWeek: { start: 27, end: 42, label: "Passion Week" },
  "Post-Passion": { start: 43, end: 46, label: "Post-Passion" },
};

// Heading widths in px, as a browser measures them at the fixed heading size.
const TEXT_WIDTHS = {
  PreIncarnation: 150,
  OldTestament: 125,
  EarlyLife: 85,
  Life: 40,
  GalileeMinistry: 135,
  JudeanMinistry: 130,
  PassionWeek: 105,
  "Post-Passion": 100,
};

const LAYOUT_MODULE = path.resolve(__dirname, "..", "..", "cluster-logic", "period-layout.js");

let placement;
let computePeriodLayout;
let uniform;

async function load() {
  if (!placement) {
    ({ computePeriodLayout } = await import(pathToFileURL(LAYOUT_MODULE).href));
    uniform = computePeriodLayout(new Array(47).fill(0));
    placement = await import(pathToFileURL(MODULE).href);
  }
  return placement;
}

/** Run `fn` with console.warn captured; returns the captured messages. */
function captureWarnings(fn) {
  const original = console.warn;
  const messages = [];
  console.warn = (...args) => messages.push(args.join(" "));
  try {
    fn();
  } finally {
    console.warn = original;
  }
  return messages;
}

describe("computeEraBandLayout", () => {
  test("returns one entry per era, in order", async () => {
    const { computeEraBandLayout } = await load();
    const layout = computeEraBandLayout(ERA_BOUNDARIES, uniform, 1, TEXT_WIDTHS);
    assert.deepEqual(
      layout.map((e) => e.era),
      Object.keys(ERA_BOUNDARIES),
    );
  });

  test("an era's x and width follow its period span", async () => {
    const { computeEraBandLayout } = await load();
    const layout = computeEraBandLayout(ERA_BOUNDARIES, uniform, 0.5, TEXT_WIDTHS);
    const early = layout.find((e) => e.era === "EarlyLife");
    assert.equal(early.x, 835);
    assert.equal(early.width, 320);
  });

  test("heading text starts a little inside the left edge of its era", async () => {
    const { computeEraBandLayout } = await load();
    const [first] = computeEraBandLayout(ERA_BOUNDARIES, uniform, 1, TEXT_WIDTHS);
    assert.ok(first.textX > first.x && first.textX - first.x < 10);
  });

  test("a heading that fits its era stays in the first lane without a leader", async () => {
    const { computeEraBandLayout } = await load();
    const layout = computeEraBandLayout(ERA_BOUNDARIES, uniform, 3, TEXT_WIDTHS);
    const galilee = layout.find((e) => e.era === "GalileeMinistry");
    assert.equal(galilee.lane, 0);
    assert.equal(galilee.leader, false);
  });

  test("Pre-Incarnation fits its own era at zoom 1: first lane, no leader", async () => {
    const { computeEraBandLayout } = await load();
    const layout = computeEraBandLayout(ERA_BOUNDARIES, uniform, 1, TEXT_WIDTHS);
    const pre = layout.find((e) => e.era === "PreIncarnation");
    assert.deepEqual([pre.lane, pre.leader], [0, false]);
    assert.equal(layout.find((e) => e.era === "OldTestament").lane, 0);
  });

  test("a heading whose lane is taken moves down and gets a leader", async () => {
    const { computeEraBandLayout } = await load();
    const layout = computeEraBandLayout(ERA_BOUNDARIES, uniform, 0.5, TEXT_WIDTHS);
    const old = layout.find((e) => e.era === "OldTestament");
    assert.equal(old.lane, 1);
    assert.equal(old.leader, true);
  });

  test("no two headings overlap in the same lane at zoom 0.3, 1 and 3", async () => {
    const { computeEraBandLayout } = await load();
    for (const scale of [0.3, 1, 3]) {
      const layout = computeEraBandLayout(ERA_BOUNDARIES, uniform, scale, TEXT_WIDTHS);
      for (const a of layout) {
        for (const b of layout) {
          if (a === b || a.lane !== b.lane || a.x >= b.x) continue;
          assert.ok(
            a.x + 4 + TEXT_WIDTHS[a.era] <= b.x + 4,
            `at zoom ${scale}, ${a.era} overlaps ${b.era} in lane ${a.lane}`,
          );
        }
      }
    }
  });

  test("a missing text width counts as zero and warns about nothing", async () => {
    const { computeEraBandLayout } = await load();
    const warnings = captureWarnings(() => {
      const layout = computeEraBandLayout(ERA_BOUNDARIES, uniform, 1, {});
      assert.ok(layout.every((e) => e.lane === 0));
    });
    assert.deepEqual(warnings, []);
  });

  test("with every lane taken it uses the last lane and warns", async () => {
    const { computeEraBandLayout, ERA_BAND_LANES } = await load();
    const crowded = {};
    const widths = {};
    for (let i = 0; i < ERA_BAND_LANES + 1; i++) {
      crowded["E" + i] = { start: i, end: i, label: "E" + i };
      widths["E" + i] = 5000;
    }
    const warnings = captureWarnings(() => {
      const layout = computeEraBandLayout(crowded, uniform, 1, widths);
      assert.equal(layout[ERA_BAND_LANES].lane, ERA_BAND_LANES - 1);
    });
    assert.equal(warnings.length, 1);
  });

  test("invalid input returns an empty list and warns", async () => {
    const { computeEraBandLayout } = await load();
    const warnings = captureWarnings(() => {
      assert.deepEqual(computeEraBandLayout(null, uniform, 1, TEXT_WIDTHS), []);
      assert.deepEqual(computeEraBandLayout(ERA_BOUNDARIES, uniform, 0, TEXT_WIDTHS), []);
    });
    assert.equal(warnings.length, 2);
  });
});

describe("an era that holds a wide period", () => {
  test("is as wide as its periods, and the eras after it move along", async () => {
    const { computeEraBandLayout } = await load();
    const counts = new Array(47).fill(0);
    counts[16] = 200; // 800 px, inside the Life era
    const layout = computePeriodLayout(counts);
    const band = computeEraBandLayout(ERA_BOUNDARIES, layout, 0.5, TEXT_WIDTHS);
    const life = band.find((e) => e.era === "Life");
    assert.deepEqual([life.x, life.width], [1155, 570]);
    assert.equal(band.find((e) => e.era === "GalileeMinistry").x, 1725);
  });
});


describe("computeEraBandLayout: dates", () => {
  const DATE_WIDTHS = Object.fromEntries(Object.keys(ERA_BOUNDARIES).map((era) => [era, 90]));

  test("shows every date where there is room", async () => {
    const { computeEraBandLayout } = await load();
    const layout = computeEraBandLayout(ERA_BOUNDARIES, uniform, 3, TEXT_WIDTHS, DATE_WIDTHS);
    assert.ok(layout.every((entry) => entry.showDate));
  });

  test("where the dates cannot all fit, hides some and moves no name from its lane", async () => {
    const { computeEraBandLayout } = await load();
    const wide = Object.fromEntries(Object.keys(ERA_BOUNDARIES).map((era) => [era, 400]));
    let plain;
    let dated;
    captureWarnings(() => {
      plain = computeEraBandLayout(ERA_BOUNDARIES, uniform, 0.3, TEXT_WIDTHS);
      dated = computeEraBandLayout(ERA_BOUNDARIES, uniform, 0.3, TEXT_WIDTHS, wide);
    });
    assert.deepEqual(dated.map((e) => e.lane), plain.map((e) => e.lane));
    assert.ok(dated.some((entry) => !entry.showDate));
    for (const [i, entry] of dated.entries()) {
      const next = dated.slice(i + 1).find((other) => other.lane === entry.lane);
      if (entry.showDate && next) {
        assert.ok(entry.textX + TEXT_WIDTHS[entry.era] + 400 <= next.textX, entry.era);
      }
    }
  });
});
