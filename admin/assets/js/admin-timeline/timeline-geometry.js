/**
 * Admin timeline geometry shim.
 *
 * Classic-script copy of the geometry in the public timeline modules
 * (frontend/assets/js/timeline/timeline-data.js and timeline-geometry.js), so
 * the editor draws dots, labels and era markers with the same dimensions.
 * The admin pages cannot import ES modules in their classic scripts, so the
 * values are repeated here. api/tests/guide-timeline.test.js fails
 * when `BASE_PX_PER_PERIOD` or `CANVAS_HEIGHT_PX` differs from the frontend
 * value. A stored `timeline_offset_x` or `timeline_offset_y` is converted to
 * pixels with these two values, so a mismatch shows a node at one spot in the
 * editor and another on the public page.
 *
 * Read by timeline-axis.js, timeline-era-filter.js, timeline-events.js,
 * timeline-node-drag.js, timeline-transform.js and timeline-zoom.js, so it
 * loads first (admin/diagrams/timeline.html). Positions are fixed world
 * coordinates; zoom is a CSS transform wrapper. A new period or era needs the
 * same change in frontend/assets/js/timeline/timeline-data.js.
 *
 * @module admin-timeline/timeline-geometry
 */
window.AdminTimelineGeometry = {
  /** Canonical chronological order of timeline_period values. */
  TIMELINE_PERIODS: [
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
  ],

  /** Canonical chronological order of timeline_era values. */
  ERA_ORDER: [
    "PreIncarnation",
    "OldTestament",
    "EarlyLife",
    "Life",
    "GalileeMinistry",
    "JudeanMinistry",
    "PassionWeek",
    "Post-Passion",
  ],

  /** Era display labels. */
  ERA_LABELS: {
    PreIncarnation: "Pre-Incarnation",
    OldTestament: "Old Testament",
    EarlyLife: "Early Life",
    Life: "Life",
    GalileeMinistry: "Galilee Ministry",
    JudeanMinistry: "Judean Ministry",
    PassionWeek: "Passion Week",
    "Post-Passion": "Post-Passion",
  },

  /** Era boundaries: each era's first period in TIMELINE_PERIODS. */
  ERA_STARTS: {
    PreIncarnation: "PreIncarnation",
    OldTestament: "OldTestamentLaw",
    EarlyLife: "EarlyLifeUnborn",
    Life: "LifeTradie",
    GalileeMinistry: "GalileeCallingTwelve",
    JudeanMinistry: "JudeanOutsideJudea",
    PassionWeek: "PassionPalmSunday",
    "Post-Passion": "PostResurrectionAppearances",
  },

  /**
   * Each era's first and last period index (inclusive) in TIMELINE_PERIODS,
   * with its label. Filled in below the object literal.
   */
  ERA_BOUNDARIES: null,

  /** Fixed base pixels per period at world scale (zoom is applied by CSS transform). */
  BASE_PX_PER_PERIOD: 100,

  /** Height in pixels of the canvas inner box. A stored `timeline_offset_y` is
   * a fraction of this height. */
  CANVAS_HEIGHT_PX: 280,

  /**
   * Pixel X of a period's slot centre, matching the public `periodX`. Fixed
   * world pixels; zoom is applied by the transform wrapper.
   *
   * @param {number} periodIndex - zero-based index in TIMELINE_PERIODS
   * @param {number} [basePx] - pixels per period; defaults to BASE_PX_PER_PERIOD
   * @returns {number} pixel X coordinate in world space
   */
  periodToXCentered: function (periodIndex, basePx) {
    var slotWidth = basePx || window.AdminTimelineGeometry.BASE_PX_PER_PERIOD;
    return periodIndex * slotWidth + slotWidth / 2;
  },
};

// ERA_BOUNDARIES reads TIMELINE_PERIODS, ERA_STARTS and ERA_ORDER, so it is built
// after the object exists. Each era ends one period before the next era starts;
// the last era ends at the last period. Mirrors frontend timeline-data.js.
(function () {
  var G = window.AdminTimelineGeometry;
  var periods = G.TIMELINE_PERIODS;
  var starts = G.ERA_STARTS;
  var order = G.ERA_ORDER;
  var bounds = {};
  for (var i = 0; i < order.length; i++) {
    var era = order[i];
    var startPeriod = starts[era];
    var startIdx = periods.indexOf(startPeriod);
    if (startIdx === -1) {
      console.warn("AdminTimelineGeometry: era start period is not in TIMELINE_PERIODS", {
        era: era,
        startPeriod: startPeriod,
      });
      continue;
    }
    var endIdx;
    if (i < order.length - 1) {
      var nextStartPeriod = starts[order[i + 1]];
      endIdx = periods.indexOf(nextStartPeriod) - 1;
    } else {
      endIdx = periods.length - 1;
    }
    bounds[era] = { start: startIdx, end: endIdx, label: G.ERA_LABELS[era] };
  }
  G.ERA_BOUNDARIES = bounds;
})();
