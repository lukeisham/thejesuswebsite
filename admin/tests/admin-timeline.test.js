// Admin timeline tests — uses node:test + node:assert.
// Tests the period↔position helpers from admin-timeline/timeline-axis.js
// (periodToX, xToPeriod, round-trip stability, era-boundary mapping, a period
// widened by its nodes), and the
// density, placement and label-mode globals that the real timeline bridge
// publishes for timeline-events.js.
//
// The DOM-bound drag/click timeline wiring is validated manually via browser
// testing (see setup/CHECKLISTS/admin_tests.md for the manual checklist).

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { loadBridge, loadCanonical } = require("./helpers/load-bridge");

// ── Load timeline-axis.js in a sandboxed context ─────────────────────────────

const axisPath = path.resolve(
  __dirname,
  "..",
  "assets",
  "js",
  "admin-timeline",
  "timeline-axis.js",
);
const axisSource = fs.readFileSync(axisPath, "utf8");

const axisSandbox = {
  window: {},
  document: {
    createElement: function (tag) {
      return {
        tagName: tag,
        setAttribute: function () {},
        appendChild: function () {},
        style: {},
        classList: { add: function () {} },
        addEventListener: function () {},
      };
    },
    querySelectorAll: function () {
      return [];
    },
  },
  console: { error: function () {} },
};

// ── Load timeline-geometry.js (shared constants required by timeline-axis) ────

const geometryPath = path.resolve(
  __dirname,
  "..",
  "assets",
  "js",
  "admin-timeline",
  "timeline-geometry.js",
);
const geometrySource = fs.readFileSync(geometryPath, "utf8");

vm.runInNewContext(geometrySource, axisSandbox);

// ── Load the real timeline bridge (density, placement, labels) ──────────────
//
// The helper runs the real bridge file from admin/assets/js/cluster-logic-bridge/
// against the canonical modules, so these tests exercise what the editor loads.

Object.assign(axisSandbox.window, loadBridge("timeline-bridge.js"));

vm.runInNewContext(axisSource, axisSandbox);

const {
  periodToX,
  xToPeriod,
  periodOrdinal,
  eraOrdinal,
  eraStartX,
  totalWidth,
} = axisSandbox.window.AdminTimelineAxis;

const BASE_PX_PER_PERIOD =
  axisSandbox.window.AdminTimelineGeometry.BASE_PX_PER_PERIOD;

// ── periodOrdinal ────────────────────────────────────────────────────────────

describe("periodOrdinal", function () {
  test("returns 0 for PreIncarnation", function () {
    assert.equal(periodOrdinal("PreIncarnation"), 0);
  });

  test("returns correct ordinals for known periods", function () {
    assert.equal(periodOrdinal("OldTestamentLaw"), 1);
    assert.equal(periodOrdinal("OldTestamentMinorProphets"), 8);
    assert.equal(periodOrdinal("EarlyLifeBirth"), 10);
    assert.equal(periodOrdinal("GalileeSermonMount"), 17);
  });

  test("returns last index for unknown periods (sorts last)", function () {
    var ord = periodOrdinal("NonExistentPeriod");
    // Should equal PERIOD_ORDER.length since it's unknown
    assert.ok(ord >= 44, "unknown period should sort at or after the end");
  });
});

// ── eraOrdinal ───────────────────────────────────────────────────────────────

describe("eraOrdinal", function () {
  test("returns 0 for PreIncarnation", function () {
    assert.equal(eraOrdinal("PreIncarnation"), 0);
  });

  test("returns 1 for OldTestament", function () {
    assert.equal(eraOrdinal("OldTestament"), 1);
  });

  test("returns 4 for GalileeMinistry", function () {
    assert.equal(eraOrdinal("GalileeMinistry"), 4);
  });

  test("returns 7 for Post-Passion", function () {
    assert.equal(eraOrdinal("Post-Passion"), 7);
  });

  test("sorts unknown eras last", function () {
    assert.equal(eraOrdinal("unknown"), 8);
  });
});

// ── periodToX ────────────────────────────────────────────────────────────────

describe("periodToX", function () {
  test("maps the first period to x = 50 at default scale (centred in slot)", function () {
    // PreIncarnation at index 0 with scale 100: 0*100 + 100/2 = 50
    var x = periodToX("PreIncarnation");
    assert.equal(x, 50);
  });

  test("an empty layout gives each period 100 px", function () {
    // OldTestamentLaw is index 1: 1*100 + 100/2 = 150
    assert.equal(periodToX("OldTestamentLaw"), 150);
  });

  test("BASE_PX_PER_PERIOD is 100", function () {
    assert.equal(BASE_PX_PER_PERIOD, 100);
  });

  test("an era starts at the left edge of its first slot, half a slot before the dot there", function () {
    // The era heading bars and the public era markers start at the slot edge.
    // A dot at the first period of an era sits at the slot centre.
    var dotX = periodToX("GalileeCallingTwelve");
    var eraX = eraStartX("GalileeMinistry");
    assert.equal(dotX - eraX, 50);
  });
});

// ── xToPeriod ────────────────────────────────────────────────────────────────

describe("xToPeriod", function () {
  test("maps x = 50 to PreIncarnation at default scale (centred snap)", function () {
    // With centering: period 0 centre is at 50, snap range for period 0 is x ∈ [0, 100)
    var period = xToPeriod(50);
    assert.equal(period, "PreIncarnation");
  });

  test("maps x = 150 to OldTestamentLaw at default scale", function () {
    var period = xToPeriod(150);
    assert.equal(period, "OldTestamentLaw");
  });

  test("snaps to the nearest period", function () {
    // x = 110 is between OldTestamentLaw (centre 150) and OldTestamentHistory (centre 250) → closer to OldTestamentLaw
    var period = xToPeriod(110);
    assert.equal(period, "OldTestamentLaw");

    // x = 200 is closer to OldTestamentHistory (centre 250)
    period = xToPeriod(200);
    assert.equal(period, "OldTestamentHistory");
  });

  test("clamps to the valid range", function () {
    var period = xToPeriod(-1000);
    assert.equal(period, "PreIncarnation");

    period = xToPeriod(999999);
    // Should be the last period (ReturnOfJesus)
    assert.ok(typeof period === "string");
    assert.ok(period.length > 0);
  });

  test("finds the first period of an empty layout", function () {
    var period = xToPeriod(50);
    assert.equal(period, "PreIncarnation");
  });

  test("boundary between adjacent periods handles centring correctly", function () {
    // At scale 100, period 0 centre = 50, period 1 centre = 150, boundary = 100.
    // x = 99 should snap to period 0, x = 101 should snap to period 1.
    assert.equal(xToPeriod(99), "PreIncarnation");
    assert.equal(xToPeriod(101), "OldTestamentLaw");
  });
});

// ── Round-trip stability ─────────────────────────────────────────────────────

describe("periodToX ↔ xToPeriod round-trip", function () {
  test("round-trips the first period", function () {
    var x = periodToX("PreIncarnation");
    var period = xToPeriod(x);
    assert.equal(period, "PreIncarnation");
  });

  test("round-trips a middle period", function () {
    var x = periodToX("GalileeSermonMount");
    var period = xToPeriod(x);
    assert.equal(period, "GalileeSermonMount");
  });

  test("round-trips the last period", function () {
    var x = periodToX("ReturnOfJesus");
    var period = xToPeriod(x);
    assert.equal(period, "ReturnOfJesus");
  });

  test("round-trips multiple periods", function () {
    var periods = [
      "EarlyLifeBirth",
      "LifeBaptism",
      "PassionFridayDeath",
      "Ascension",
    ];
    for (var p = 0; p < periods.length; p++) {
      var period = xToPeriod(periodToX(periods[p]));
      assert.equal(period, periods[p], "round-trip failed for " + periods[p]);
    }
  });
});

// ── eraStartX ────────────────────────────────────────────────────────────────

describe("eraStartX", function () {
  test("maps PreIncarnation era to the left edge of its slot", function () {
    assert.equal(eraStartX("PreIncarnation"), 0);
  });

  test("maps GalileeMinistry era to the left edge of GalileeCallingTwelve", function () {
    // GalileeCallingTwelve is period index 16.
    assert.equal(eraStartX("GalileeMinistry"), 1600);
  });

  test("maps PassionWeek era to the left edge of PassionPalmSunday", function () {
    // PassionPalmSunday is period index 25.
    assert.equal(eraStartX("PassionWeek"), 2500);
  });

  test("returns 0 for an unknown era", function () {
    assert.equal(eraStartX("NotAnEra"), 0);
  });
});

// ── totalWidth ───────────────────────────────────────────────────────────────

describe("totalWidth", function () {
  test("is 100 px a period when no period is dense", function () {
    var w = totalWidth();
    // 45 periods * 100px = 4500
    assert.equal(w, 4500);
  });
});

// ── Axis.renderAxis DOM output ──────────────────────────────────────────────
// An inline `style.height` on the axis line overrides the CSS class's
// counter-scaled `height`, so the line thickness changes with zoom.

describe("Axis.renderAxis DOM output", function () {
  test("does not set an inline height on the axis line (CSS governs thickness)", function () {
    var appendedChildren = [];
    var fakeContainer = {
      innerHTML: "",
      style: {},
      appendChild: function (child) {
        appendedChildren.push(child);
      },
    };

    axisSandbox.window.AdminTimelineAxis.init(fakeContainer);

    var axisLine = appendedChildren.filter(function (child) {
      return child.className === "admin-timeline-axis-line";
    })[0];

    assert.ok(
      axisLine,
      "axis line element should be appended to the container",
    );
    assert.equal(axisLine.style.height, undefined);
  });
});

// ── Variable-width axis ─────────────────────────────────────────────────────

describe("a 30-node period", function () {
  const Axis = axisSandbox.window.AdminTimelineAxis;
  const periodLayout = axisSandbox.window.AdminTimelinePeriodLayout;

  test("widens its period and moves every later one", function () {
    const counts = new Array(45).fill(0);
    counts[1] = 30; // OldTestamentLaw: 3 columns of 40 px
    Axis.renderAxis(periodLayout.computePeriodLayout(counts));
    try {
      assert.equal(Axis.periodWidth("OldTestamentLaw"), 120);
      assert.equal(periodToX("OldTestamentLaw"), 160);
      assert.equal(periodToX("OldTestamentHistory"), 270);
      assert.equal(xToPeriod(219), "OldTestamentLaw");
      assert.equal(eraStartX("EarlyLife"), 920);
      assert.equal(totalWidth(), 4520);
    } finally {
      Axis.renderAxis(periodLayout.computePeriodLayout(new Array(45).fill(0)));
    }
  });
});

// ── Mirror-consistency: period ordering ───────────────────────────────────────
// These tests verify the admin timeline axis produces results that mirror
// the public timeline rendering, so a dragged event lands in the same place.

describe("period ordering consistency", function () {
  test("ordinals are strictly increasing", function () {
    var prev = -1;
    // PERIOD_ORDER is captured via periodOrdinal on each value
    var periods = [
      "PreIncarnation",
      "OldTestamentLaw",
      "OldTestamentHistory",
      "OldTestamentPsalmsEarly",
      "OldTestamentPsalmsLater",
      "OldTestamentIsaiahEarly",
      "OldTestamentIsaiahLater",
      "OldTestamentMajorProphets",
      "OldTestamentMinorProphets",
      "EarlyLifeUnborn",
      "EarlyLifeBirth",
      "EarlyLifeInfancy",
      "EarlyLifeChildhood",
      "LifeTradie",
      "LifeBaptism",
      "LifeTemptation",
      "GalileeCallingTwelve",
      "GalileeSermonMount",
      "GalileeMiraclesSea",
      "GalileeTransfiguration",
      "JudeanOutsideJudea",
      "JudeanMissionSeventy",
      "JudeanTeachingTemple",
      "JudeanRaisingLazarus",
      "JudeanFinalJourney",
      "PassionPalmSunday",
      "ReturnOfJesus",
    ];
    for (var i = 0; i < periods.length; i++) {
      var ord = periodOrdinal(periods[i]);
      assert.ok(
        ord > prev,
        periods[i] + " ordinal " + ord + " should be > " + prev,
      );
      prev = ord;
    }
  });
});

// ── Mirror-consistency: era-for-period mapping ────────────────────────────────

describe("era-for-period mapping matches schema CHECK groupings", function () {
  // Era boundaries defined in the admin axis and matching the public timeline.
  // Each era starts at the left edge of its first period slot, which is where eraStartX puts it.
  test("era boundaries match expected periods", function () {
    var expectedBoundaries = {
      PreIncarnation: "PreIncarnation",
      OldTestament: "OldTestamentLaw",
      EarlyLife: "EarlyLifeUnborn",
      Life: "LifeTradie",
      GalileeMinistry: "GalileeCallingTwelve",
      JudeanMinistry: "JudeanOutsideJudea",
      PassionWeek: "PassionPalmSunday",
      "Post-Passion": "PostResurrectionAppearances",
    };

    var eras = Object.keys(expectedBoundaries);
    for (var e = 0; e < eras.length; e++) {
      var era = eras[e];
      var firstPeriod = expectedBoundaries[era];
      var x = eraStartX(era);
      var expectedX = periodToX(firstPeriod) - 50;
      assert.equal(
        x,
        expectedX,
        "era " + era + " should start at " + firstPeriod,
      );
    }
  });

  test("every era has at least one period in its range", function () {
    var eras = [
      "PreIncarnation",
      "OldTestament",
      "EarlyLife",
      "Life",
      "GalileeMinistry",
      "JudeanMinistry",
      "PassionWeek",
      "Post-Passion",
    ];
    for (var e = 0; e < eras.length - 1; e++) {
      var thisEra = eras[e];
      var nextEra = eras[e + 1];
      var thisStart = eraStartX(thisEra);
      var nextStart = eraStartX(nextEra);
      assert.ok(
        nextStart > thisStart,
        nextEra + " should start after " + thisEra,
      );
    }
  });
});

// ── Mirror-consistency: drag-snap round-trip identity ─────────────────────────

describe("drag-snap round-trip identity for every period", function () {
  test("periodToX then xToPeriod returns the same period for all periods", function () {
    // Verify round-trip for ALL periods — zoom is a CSS transform,
    // so world coordinates do not change with it.
    var periods = [
      "PreIncarnation",
      "OldTestamentLaw",
      "OldTestamentHistory",
      "OldTestamentPsalmsEarly",
      "OldTestamentPsalmsLater",
      "OldTestamentIsaiahEarly",
      "OldTestamentIsaiahLater",
      "OldTestamentMajorProphets",
      "OldTestamentMinorProphets",
      "EarlyLifeUnborn",
      "EarlyLifeBirth",
      "EarlyLifeInfancy",
      "EarlyLifeChildhood",
      "LifeTradie",
      "LifeBaptism",
      "LifeTemptation",
      "GalileeCallingTwelve",
      "GalileeSermonMount",
      "GalileeMiraclesSea",
      "GalileeTransfiguration",
      "JudeanOutsideJudea",
      "JudeanMissionSeventy",
      "JudeanTeachingTemple",
      "JudeanRaisingLazarus",
      "JudeanFinalJourney",
      "PassionPalmSunday",
      "PassionMondayCleansing",
      "PassionTuesdayTeaching",
      "PassionWednesdaySilent",
      "PassionMaundyThursday",
      "PassionMaundyLastSupper",
      "PassionMaundyGethsemane",
      "PassionMaundyBetrayal",
      "PassionFridaySanhedrin",
      "PassionFridayCivilTrials",
      "PassionFridayCrucifixionBegins",
      "PassionFridayDarkness",
      "PassionFridayDeath",
      "PassionFridayBurial",
      "PassionSaturdayWatch",
      "PassionSundayResurrection",
      "PostResurrectionAppearances",
      "Ascension",
      "OurResponse",
      "ReturnOfJesus",
    ];

    for (var p = 0; p < periods.length; p++) {
      var period = periods[p];
      var x = periodToX(period);
      var result = xToPeriod(x);
      assert.equal(
        result,
        period,
        "round-trip failed for " + period,
      );
    }
  });
});

// ── Cluster Density Tiers ──────────────────────────────────────────────────

describe("cluster density tiers", function () {
  // DENSITY_COMPACT and DENSITY_NORMAL are expected values in this test only;
  // no editor script reads them, so the bridge does not publish them. Read
  // them from the canonical module (TEST-9).
  const density = loadCanonical("/assets/js/cluster-logic/cluster-density.js");
  const DENSITY_COMPACT = density.DENSITY_COMPACT;
  const DENSITY_NORMAL = density.DENSITY_NORMAL;
  const DENSITY_SPREAD =
    axisSandbox.window.AdminTimelineClusterDensity.DENSITY_SPREAD;
  const getClusterDensity =
    axisSandbox.window.AdminTimelineClusterDensity.getClusterDensity.bind(
      axisSandbox.window.AdminTimelineClusterDensity,
    );

  test("compact at 30 px/period", function () {
    assert.equal(getClusterDensity(null, 30), DENSITY_COMPACT);
  });

  test("compact at 55 px/period (boundary)", function () {
    assert.equal(getClusterDensity(null, 55), DENSITY_COMPACT);
  });

  test("normal at 80 px/period", function () {
    assert.equal(getClusterDensity(null, 80), DENSITY_NORMAL);
  });

  test("normal at 119 px/period", function () {
    assert.equal(getClusterDensity(null, 119), DENSITY_NORMAL);
  });

  test("spread at 120 px/period (boundary)", function () {
    assert.equal(getClusterDensity(null, 120), DENSITY_SPREAD);
  });

  test("spread at 200 px/period", function () {
    assert.equal(getClusterDensity(null, 200), DENSITY_SPREAD);
  });
});

// ── Dot Placement ─────────────────────────────────────────────────────────

describe("dot placement", function () {
  const placeDots =
    axisSandbox.window.AdminTimelineClusterPlacement.computeDotPositions;
  const TIMELINE_PERIODS =
    axisSandbox.window.AdminTimelineGeometry.TIMELINE_PERIODS;
  const DOT_PITCH =
    axisSandbox.window.AdminTimelineOffsets.boxPixelsToCrossAxisPixels(12);

  // The canonical function takes and returns a Map (period -> events).
  function computeDotPositions(groupedObject) {
    return placeDots(new Map(Object.entries(groupedObject)), {
      periodOrder: TIMELINE_PERIODS,
    });
  }

  test("single event per period — y offset is 0", function () {
    var grouped = {
      PreIncarnation: [{ id: 1, primary_verse: "John 3:16", title: "Test" }],
    };
    var result = computeDotPositions(grouped);
    var positions = result.get("PreIncarnation");
    assert.equal(positions.length, 1);
    assert.equal(positions[0].yOffset, 0);
    assert.equal(positions[0].xFan, 0);
  });

  test("two events of one book — a column grows up from the spine", function () {
    var grouped = {
      PreIncarnation: [
        { id: 1, primary_verse: "John 3:16" },
        { id: 2, primary_verse: "John 1:1" },
      ],
    };
    var result = computeDotPositions(grouped);
    var positions = result.get("PreIncarnation");
    assert.equal(positions.length, 2);
    assert.equal(positions[0].event.id, 2);
    assert.equal(positions[0].yOffset, 0);
    assert.equal(positions[1].event.id, 1);
    assert.equal(positions[1].yOffset, -DOT_PITCH);
  });

  test("a book column gives every dot its own offset", function () {
    var grouped = {
      PreIncarnation: [
        { id: 1, primary_verse: "John 1:1" },
        { id: 2, primary_verse: "John 1:2" },
        { id: 3, primary_verse: "John 1:3" },
        { id: 4, primary_verse: "John 1:4" },
        { id: 5, primary_verse: "John 1:5" },
      ],
    };
    var result = computeDotPositions(grouped);
    var positions = result.get("PreIncarnation");
    assert.equal(positions.length, 5);
    var offsets = positions.map(function (p) {
      return p.yOffset;
    });
    assert.equal(new Set(offsets).size, offsets.length);
  });

  test("non-dense placement has no horizontal fan", function () {
    var grouped = {
      PreIncarnation: [
        { id: 1, primary_verse: "John 1:1" },
        { id: 2, primary_verse: "John 1:2" },
        { id: 3, primary_verse: "John 1:3" },
      ],
    };
    var result = computeDotPositions(grouped);
    var positions = result.get("PreIncarnation");
    assert.ok(
      positions.every(function (p) {
        return p.xFan === 0;
      }),
      "non-dense placement should not fan out",
    );
  });
});

// ── Label Modes ───────────────────────────────────────────────────────────

describe("label modes", function () {
  // The mode constants are expected values in this test only; no editor script
  // reads them, so the bridge does not publish them. Read them from the
  // canonical module (TEST-9).
  const labels = loadCanonical("/assets/js/cluster-logic/cluster-labels.js");
  const LABEL_FULL = labels.LABEL_FULL;
  const LABEL_TRUNCATED = labels.LABEL_TRUNCATED;
  const LABEL_HIDDEN = labels.LABEL_HIDDEN;
  const computeLabelModes =
    axisSandbox.window.AdminTimelineClusterLabels.computeLabelModes.bind(
      axisSandbox.window.AdminTimelineClusterLabels,
    );

  test("single event — full label in all tiers", function () {
    var descs = [{ event: { id: 1 }, timeline_period: "PreIncarnation" }];
    var modes = computeLabelModes(descs, "compact");
    assert.equal(modes[0].mode, LABEL_FULL);

    modes = computeLabelModes(descs, "normal");
    assert.equal(modes[0].mode, LABEL_FULL);

    modes = computeLabelModes(descs, "spread");
    assert.equal(modes[0].mode, LABEL_FULL);
  });

  test("compact tier: 2-3 events → truncated, 4+ → hidden", function () {
    var twoEvents = [
      { event: { id: 1 }, timeline_period: "Life" },
      { event: { id: 2 }, timeline_period: "Life" },
    ];
    var modes = computeLabelModes(twoEvents, "compact");
    assert.equal(modes[0].mode, LABEL_TRUNCATED);
    assert.equal(modes[1].mode, LABEL_TRUNCATED);

    var fourEvents = [
      { event: { id: 1 }, timeline_period: "Life" },
      { event: { id: 2 }, timeline_period: "Life" },
      { event: { id: 3 }, timeline_period: "Life" },
      { event: { id: 4 }, timeline_period: "Life" },
    ];
    modes = computeLabelModes(fourEvents, "compact");
    assert.equal(modes[0].mode, LABEL_HIDDEN);
  });

  test("normal and spread tiers: all labels full", function () {
    var descs = [
      { event: { id: 1 }, timeline_period: "Life" },
      { event: { id: 2 }, timeline_period: "Life" },
      { event: { id: 3 }, timeline_period: "Life" },
    ];
    var modes = computeLabelModes(descs, "normal");
    for (var i = 0; i < modes.length; i++) {
      assert.equal(modes[i].mode, LABEL_FULL);
    }

    modes = computeLabelModes(descs, "spread");
    for (var i = 0; i < modes.length; i++) {
      assert.equal(modes[i].mode, LABEL_FULL);
    }
  });
});

// ── Load timeline-events.js for eraForPeriod tests ──────────────────────────

const eventsPath = path.resolve(
  __dirname,
  "..",
  "assets",
  "js",
  "admin-timeline",
  "timeline-events.js",
);
const eventsSource = fs.readFileSync(eventsPath, "utf8");
vm.runInNewContext(eventsSource, axisSandbox);

const eraForPeriod = axisSandbox.window.AdminTimelineEvents.eraForPeriod;

// ═══════════════════════════════════════════════════════════════════════════════
// eraForPeriod — boundary mapping
// ═══════════════════════════════════════════════════════════════════════════════

describe("eraForPeriod", function () {
  test("maps PreIncarnation to PreIncarnation", function () {
    assert.equal(eraForPeriod("PreIncarnation"), "PreIncarnation");
  });

  test("maps OldTestamentLaw to OldTestament", function () {
    assert.equal(eraForPeriod("OldTestamentLaw"), "OldTestament");
  });

  test("maps OldTestamentMinorProphets to OldTestament", function () {
    assert.equal(eraForPeriod("OldTestamentMinorProphets"), "OldTestament");
  });

  test("maps EarlyLifeUnborn to EarlyLife", function () {
    assert.equal(eraForPeriod("EarlyLifeUnborn"), "EarlyLife");
  });

  test("maps EarlyLifeBirth to EarlyLife", function () {
    assert.equal(eraForPeriod("EarlyLifeBirth"), "EarlyLife");
  });

  test("maps EarlyLifeInfancy to EarlyLife", function () {
    assert.equal(eraForPeriod("EarlyLifeInfancy"), "EarlyLife");
  });

  test("maps EarlyLifeChildhood to EarlyLife", function () {
    assert.equal(eraForPeriod("EarlyLifeChildhood"), "EarlyLife");
  });

  test("maps LifeTradie to Life", function () {
    assert.equal(eraForPeriod("LifeTradie"), "Life");
  });

  test("maps LifeBaptism to Life", function () {
    assert.equal(eraForPeriod("LifeBaptism"), "Life");
  });

  test("maps LifeTemptation to Life", function () {
    assert.equal(eraForPeriod("LifeTemptation"), "Life");
  });

  test("maps GalileeCallingTwelve to GalileeMinistry", function () {
    assert.equal(eraForPeriod("GalileeCallingTwelve"), "GalileeMinistry");
  });

  test("maps GalileeSermonMount to GalileeMinistry", function () {
    assert.equal(eraForPeriod("GalileeSermonMount"), "GalileeMinistry");
  });

  test("maps GalileeMiraclesSea to GalileeMinistry", function () {
    assert.equal(eraForPeriod("GalileeMiraclesSea"), "GalileeMinistry");
  });

  test("maps GalileeTransfiguration to GalileeMinistry", function () {
    assert.equal(eraForPeriod("GalileeTransfiguration"), "GalileeMinistry");
  });

  test("maps JudeanOutsideJudea to JudeanMinistry", function () {
    assert.equal(eraForPeriod("JudeanOutsideJudea"), "JudeanMinistry");
  });

  test("maps JudeanMissionSeventy to JudeanMinistry", function () {
    assert.equal(eraForPeriod("JudeanMissionSeventy"), "JudeanMinistry");
  });

  test("maps JudeanTeachingTemple to JudeanMinistry", function () {
    assert.equal(eraForPeriod("JudeanTeachingTemple"), "JudeanMinistry");
  });

  test("maps JudeanRaisingLazarus to JudeanMinistry", function () {
    assert.equal(eraForPeriod("JudeanRaisingLazarus"), "JudeanMinistry");
  });

  test("maps JudeanFinalJourney to JudeanMinistry", function () {
    assert.equal(eraForPeriod("JudeanFinalJourney"), "JudeanMinistry");
  });

  test("maps PassionPalmSunday to PassionWeek", function () {
    assert.equal(eraForPeriod("PassionPalmSunday"), "PassionWeek");
  });

  test("maps PassionFridayCrucifixionBegins to PassionWeek", function () {
    assert.equal(eraForPeriod("PassionFridayCrucifixionBegins"), "PassionWeek");
  });

  test("maps PassionSundayResurrection to PassionWeek", function () {
    assert.equal(eraForPeriod("PassionSundayResurrection"), "PassionWeek");
  });

  test("maps PostResurrectionAppearances to Post-Passion", function () {
    assert.equal(eraForPeriod("PostResurrectionAppearances"), "Post-Passion");
  });

  test("maps Ascension to Post-Passion", function () {
    assert.equal(eraForPeriod("Ascension"), "Post-Passion");
  });

  test("maps OurResponse to Post-Passion", function () {
    assert.equal(eraForPeriod("OurResponse"), "Post-Passion");
  });

  test("maps ReturnOfJesus to Post-Passion", function () {
    assert.equal(eraForPeriod("ReturnOfJesus"), "Post-Passion");
  });

  test("every period in TIMELINE_PERIODS maps to a valid era", function () {
    var periods = axisSandbox.window.AdminTimelineGeometry.TIMELINE_PERIODS;
    var validEras = axisSandbox.window.AdminTimelineGeometry.ERA_ORDER;
    for (var i = 0; i < periods.length; i++) {
      var era = eraForPeriod(periods[i]);
      assert.ok(
        validEras.indexOf(era) !== -1,
        "period " + periods[i] + " maps to unknown era: " + era,
      );
    }
  });

  test("era boundaries are strictly monotonic", function () {
    var periods = axisSandbox.window.AdminTimelineGeometry.TIMELINE_PERIODS;
    var eraOrder = axisSandbox.window.AdminTimelineGeometry.ERA_ORDER;
    var prevEraIdx = -1;
    for (var i = 0; i < periods.length; i++) {
      var era = eraForPeriod(periods[i]);
      var eraIdx = eraOrder.indexOf(era);
      assert.ok(
        eraIdx >= prevEraIdx,
        "era order should be non-decreasing; period " +
          periods[i] +
          " maps to " +
          era +
          " (idx " +
          eraIdx +
          ") after prev idx " +
          prevEraIdx,
      );
      prevEraIdx = eraIdx;
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Era filter logic — pure function determining fade state
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Pure filter function: given an active era (or null for "show all") and
 * a list of dot elements with dataset.era, return the set of element indices
 * that should be faded (i.e. do NOT match the active era).
 *
 * @param {string|null} activeEra  — the selected era, or null/undefined
 * @param {Array<{dataset: {era: string}}>} dots
 * @returns {Array<number>} indices of dots that should be faded
 */
function computeFadedIndices(activeEra, dots) {
  if (!activeEra || activeEra === "all") {
    return [];
  }
  var faded = [];
  for (var i = 0; i < dots.length; i++) {
    if (dots[i].dataset.era !== activeEra) {
      faded.push(i);
    }
  }
  return faded;
}

describe("era filter logic (computeFadedIndices)", function () {
  test("returns empty array when activeEra is null (show all)", function () {
    var dots = [
      { dataset: { era: "EarlyLife" } },
      { dataset: { era: "PassionWeek" } },
    ];
    assert.deepEqual(computeFadedIndices(null, dots), []);
  });

  test("returns empty array when activeEra is undefined", function () {
    var dots = [{ dataset: { era: "Life" } }];
    assert.deepEqual(computeFadedIndices(undefined, dots), []);
  });

  test("returns empty array when activeEra is 'all'", function () {
    var dots = [
      { dataset: { era: "Life" } },
      { dataset: { era: "PassionWeek" } },
    ];
    assert.deepEqual(computeFadedIndices("all", dots), []);
  });

  test("returns empty array for empty dots list", function () {
    assert.deepEqual(computeFadedIndices("Life", []), []);
  });

  test("fades all dots when none match the active era", function () {
    var dots = [
      { dataset: { era: "EarlyLife" } },
      { dataset: { era: "Life" } },
    ];
    assert.deepEqual(computeFadedIndices("PassionWeek", dots), [0, 1]);
  });

  test("fades only non-matching dots", function () {
    var dots = [
      { dataset: { era: "Life" } },
      { dataset: { era: "PassionWeek" } },
      { dataset: { era: "Life" } },
      { dataset: { era: "EarlyLife" } },
    ];
    // active "Life" — indices 0,2 match; 1,3 should fade
    assert.deepEqual(computeFadedIndices("Life", dots), [1, 3]);
  });

  test("returns all indices when no dot matches", function () {
    var dots = [
      { dataset: { era: "OldTestament" } },
      { dataset: { era: "OldTestament" } },
      { dataset: { era: "OldTestament" } },
    ];
    assert.deepEqual(computeFadedIndices("PassionWeek", dots), [0, 1, 2]);
  });

  test("returns no indices when all dots match", function () {
    var dots = [{ dataset: { era: "Life" } }, { dataset: { era: "Life" } }];
    assert.deepEqual(computeFadedIndices("Life", dots), []);
  });

  test("handles single-element list correctly", function () {
    var dots = [{ dataset: { era: "Post-Passion" } }];
    assert.deepEqual(computeFadedIndices("Post-Passion", dots), []);
    assert.deepEqual(computeFadedIndices("EarlyLife", dots), [0]);
  });
});
