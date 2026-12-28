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
const { loadBridge, loadCanonical, runClassicScript } = require("./helpers/load-bridge");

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
    assert.equal(periodOrdinal("OldTestamentMinorProphets"), 10);
    assert.equal(periodOrdinal("EarlyLifeBirth"), 12);
    assert.equal(periodOrdinal("GalileeSermonMount"), 19);
  });

  test("returns last index for unknown periods (sorts last)", function () {
    var ord = periodOrdinal("NonExistentPeriod");
    // Should equal PERIOD_ORDER.length since it's unknown
    assert.ok(ord >= 47, "unknown period should sort at or after the end");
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
  test("maps the first period to x = 85, the centre of its 170 px slot", function () {
    var x = periodToX("PreIncarnation");
    assert.equal(x, 85);
  });

  test("an empty layout gives each later period 100 px", function () {
    // OldTestamentLaw is index 1: 170 + 100/2 = 220
    assert.equal(periodToX("OldTestamentLaw"), 220);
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
  test("maps x = 85 to PreIncarnation", function () {
    assert.equal(xToPeriod(85), "PreIncarnation");
  });

  test("maps x = 220 to OldTestamentLaw", function () {
    assert.equal(xToPeriod(220), "OldTestamentLaw");
  });

  test("gives the period whose slot holds the position", function () {
    assert.equal(xToPeriod(260), "OldTestamentLaw");
    assert.equal(xToPeriod(280), "OldTestamentHistory");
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
    assert.equal(xToPeriod(50), "PreIncarnation");
  });

  test("changes period at the slot edge", function () {
    assert.equal(xToPeriod(169), "PreIncarnation");
    assert.equal(xToPeriod(171), "OldTestamentLaw");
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
    // GalileeCallingTwelve is period index 18, after the wider periods of
    // the eras before it.
    assert.equal(eraStartX("GalileeMinistry"), 2820);
  });

  test("maps PassionWeek era to the left edge of PassionPalmSunday", function () {
    // PassionPalmSunday is period index 27.
    assert.equal(eraStartX("PassionWeek"), 4520);
  });

  test("returns 0 for an unknown era", function () {
    assert.equal(eraStartX("NotAnEra"), 0);
  });
});

// ── totalWidth ───────────────────────────────────────────────────────────────

describe("totalWidth", function () {
  test("adds up the minimum width of every period when none is dense", function () {
    var w = totalWidth();
    // The first period and Isaiah, then Early Life, Life and Judean, then the
    // other 33 periods at 100 px.
    assert.equal(w, 170 + 600 + 4 * 160 + 3 * 170 + 5 * 260 + 33 * 100);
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
    const counts = new Array(47).fill(0);
    counts[1] = 30; // OldTestamentLaw: 3 columns of 40 px
    Axis.renderAxis(periodLayout.computePeriodLayout(counts));
    try {
      assert.equal(Axis.periodWidth("OldTestamentLaw"), 120);
      assert.equal(periodToX("OldTestamentLaw"), 230);
      assert.equal(periodToX("OldTestamentHistory"), 340);
      assert.equal(xToPeriod(289), "OldTestamentLaw");
      assert.equal(eraStartX("EarlyLife"), 1690);
      assert.equal(totalWidth(), 6540);
    } finally {
      Axis.renderAxis(periodLayout.computePeriodLayout(new Array(47).fill(0)));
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
      "OldTestamentPsalmsBook1",
      "OldTestamentPsalmsBook2",
      "OldTestamentPsalmsBook3",
      "OldTestamentPsalmsBook4",
      "OldTestamentPsalmsBook5",
      "OldTestamentIsaiah",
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
      "JudeanTeachingTemple",
      "JudeanMissionSeventy",
      "JudeanOutsideJudea",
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
      JudeanMinistry: "JudeanTeachingTemple",
      PassionWeek: "PassionPalmSunday",
      "Post-Passion": "PostResurrectionAppearances",
    };

    var eras = Object.keys(expectedBoundaries);
    for (var e = 0; e < eras.length; e++) {
      var era = eras[e];
      var firstPeriod = expectedBoundaries[era];
      var x = eraStartX(era);
      var halfSlots = { PreIncarnation: 85, EarlyLife: 80, Life: 85, JudeanMinistry: 130 };
      var halfSlot = halfSlots[era] || 50;
      var expectedX = periodToX(firstPeriod) - halfSlot;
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
      "OldTestamentPsalmsBook1",
      "OldTestamentPsalmsBook2",
      "OldTestamentPsalmsBook3",
      "OldTestamentPsalmsBook4",
      "OldTestamentPsalmsBook5",
      "OldTestamentIsaiah",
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
      "JudeanTeachingTemple",
      "JudeanMissionSeventy",
      "JudeanOutsideJudea",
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

// ── Drafts and period widths ─────────────────────────────────────────────────

/**
 * Render the records with the real editor scripts and return the period widths.
 *
 * @param {Array<Object>} records - what GET /timeline/admin returns
 * @returns {Promise<number[]>}
 */
async function widthsAfterRender(records) {
  const element = () => ({ style: { setProperty() {} }, classList: { add() {} }, dataset: {}, setAttribute() {}, appendChild() {}, addEventListener() {}, remove() {} });
  const axisEl = Object.assign(element(), { querySelectorAll: () => [] });
  const win = Object.assign({}, loadBridge("timeline-bridge.js"));
  const extra = {
    window: win,
    console: { warn() {}, error() {} },
    document: { getElementById: (id) => (id === "timeline-axis" ? axisEl : null), createElement: element },
    AdminEraUtils: { eraToKebab: () => "" },
    Admin: { api: { get: async () => records } },
  };
  for (const file of ["timeline-geometry.js", "timeline-axis.js"]) {
    runClassicScript("admin-timeline/" + file, win, extra);
  }
  win.AdminTimelineAxis.init(Object.assign(element(), { innerHTML: "" }));
  win.AdminTimelineZoom = { getPan: () => ({ x: 0, y: 0 }), getScale: () => 1 };
  runClassicScript("admin-timeline/timeline-events.js", win, extra);
  await win.AdminTimelineEvents.loadEvents();
  return Array.from(win.AdminTimelineAxis.getPeriodLayout().widths);
}

describe("drafts and period widths", () => {
  const crowd = (published) =>
    Array.from({ length: 60 }, (_, i) => ({
      id: i + 1,
      title: "Invented " + i,
      timeline_period: "GalileeSermonMount",
      published_draft: published,
    }));

  test("published records widen a crowded period and drafts do not", async () => {
    const empty = await widthsAfterRender([]);
    assert.deepEqual(await widthsAfterRender(crowd(0)), empty);
    assert.notDeepEqual(await widthsAfterRender(crowd(1)), empty);
  });
});
