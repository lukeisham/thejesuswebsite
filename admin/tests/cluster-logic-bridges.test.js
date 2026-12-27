// Cluster-logic bridge tests — uses node:test + node:assert.
// Each file in admin/assets/js/cluster-logic-bridge/ must be a pure re-export:
// every property of its window.Admin* globals is the same value as the matching
// canonical export (compared with ===), and it adds no property of its own.
// A bridge that wraps or renames a function is a second copy of a rule, and the
// editor and the public page then drift apart without any error.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { loadBridge, loadCanonical } = require("./helpers/load-bridge");

const CLUSTER = "/assets/js/cluster-logic/";

// bridge file -> window global, canonical module, and the names it must expose.
const BRIDGES = [
  {
    file: "timeline-bridge.js",
    global: "AdminTimelineClusterDensity",
    canonical: CLUSTER + "cluster-density.js",
    names: ["DENSITY_SPREAD", "getClusterDensity"],
  },
  {
    file: "timeline-bridge.js",
    global: "AdminTimelinePlacement",
    canonical: CLUSTER + "manual-placement.js",
    names: ["placeNode"],
  },
  {
    file: "timeline-bridge.js",
    global: "AdminTimelineEventSquares",
    canonical: CLUSTER + "event-squares.js",
    names: ["sizeEventSquares"],
  },
  {
    file: "timeline-bridge.js",
    global: "AdminTimelinePeriodLayout",
    canonical: CLUSTER + "period-layout.js",
    names: ["computePeriodLayout", "periodCentre", "clampToPeriod"],
    // The one name of this global that another module owns.
    from: { clampToPeriod: CLUSTER + "timeline-offsets.js" },
  },
  {
    file: "cluster-map-pins-bridge.js",
    global: "AdminMapsClusterPins",
    canonical: CLUSTER + "cluster-map-pins.js",
    names: ["computePinOffsets"],
  },
  {
    file: "timeline-bridge.js",
    global: "AdminTimelineOffsets",
    canonical: CLUSTER + "timeline-offsets.js",
    names: [
      "offsetXToPixels",
      "pixelsToOffsetX",
      "offsetYToPixels",
      "pixelsToOffsetY",
      "boxPixelsToCrossAxisPixels",
      "crossAxisToTopPercent",
      "topPercentToCrossAxis",
      "clampDragOffsetX",
      "clampOffsetY",
    ],
  },
  {
    file: "timeline-bridge.js",
    global: "AdminTimelineEraHeadingPlacement",
    canonical: "/assets/js/timeline/timeline-era-heading-placement.js",
    names: ["computeEraBandLayout"],
  },
  {
    file: "timeline-bridge.js",
    global: "AdminTimelinePeriodCaptions",
    canonical: "/assets/js/timeline/timeline-period-captions.js",
    names: ["computePeriodCaptionLayout", "PERIOD_LABELS"],
  },
  {
    file: "timeline-bridge.js",
    global: "AdminTimelineDates",
    canonical: "/assets/js/timeline/timeline-dates.js",
    names: ["ERA_DATES", "PERIOD_DATES"],
  },
  {
    file: "timeline-bridge.js",
    global: "AdminTimelineDotCategory",
    canonical: "/assets/js/timeline/timeline-dot-category.js",
    names: ["dotCategoryClass"],
  },
  {
    file: "timeline-bridge.js",
    global: "AdminTimelinePanZoom",
    canonical: "/assets/js/diagram-gestures/pan-zoom.js",
    names: ["mountPanZoom"],
  },
  {
    file: "timeline-bridge.js",
    global: "AdminTimelineText",
    canonical: "/assets/js/utils/format.js",
    names: ["formatVerse"],
  },
];

describe("cluster-logic bridges are pure re-exports", () => {
  for (const bridge of BRIDGES) {
    test(`${bridge.file} publishes exactly the canonical exports it lists`, () => {
      const published = loadBridge(bridge.file)[bridge.global];

      assert.deepEqual(Object.keys(published).sort(), [...bridge.names].sort());
      for (const name of bridge.names) {
        const source = bridge.from?.[name] ?? bridge.canonical;
        const canonical = loadCanonical(source);
        assert.ok(name in canonical, `${source} does not export ${name}`);
        assert.strictEqual(
          published[name],
          canonical[name],
          `${bridge.file}: ${name} is not the canonical value`,
        );
      }
    });
  }

  test("edge-path-bridge.js publishes computeEdgePath itself", () => {
    const published = loadBridge("edge-path-bridge.js").AdminArborComputeEdgePath;
    const canonical = loadCanonical(CLUSTER + "edge-path.js");
    assert.strictEqual(published, canonical.computeEdgePath);
  });

  test("timeline-bridge.js publishes exactly its timeline globals", () => {
    const win = loadBridge("timeline-bridge.js");
    assert.deepEqual(Object.keys(win).sort(), [
      "AdminTimelineClusterDensity",
      "AdminTimelineDates",
      "AdminTimelineDotCategory",
      "AdminTimelineEraHeadingPlacement",
      "AdminTimelineEventSquares",
      "AdminTimelineOffsets",
      "AdminTimelinePanZoom",
      "AdminTimelinePeriodCaptions",
      "AdminTimelinePeriodLayout",
      "AdminTimelinePlacement",
      "AdminTimelineText",
    ]);
  });

  test("a bridge file that does not exist fails loudly", () => {
    assert.throws(() => loadBridge("no-such-bridge.js"), /ENOENT/);
  });
});
