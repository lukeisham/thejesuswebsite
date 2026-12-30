// Tests of lib/life-stops.js, the grouping of the evidence site map.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildSiteMap, STOP_PERIODS, OUTSIDE_PERIODS } = require("../lib/life-stops");
const { EVENT_GROUPS } = require("../lib/event-groups");
const { PERIOD_ORDER } = require("../lib/timeline-periods");

const row = (title, extra) => ({
    title,
    slug: title,
    gospel_category: "people",
    timeline_period: null,
    event_group: null,
    ...extra,
});

test("every period is placed once, in a stop or outside the line", () => {
    const placed = [...Object.values(STOP_PERIODS).flat(), ...OUTSIDE_PERIODS];
    assert.deepEqual(placed.toSorted(), PERIOD_ORDER.toSorted());
    assert.deepEqual(Object.keys(STOP_PERIODS), EVENT_GROUPS.map((group) => group.key));
});

test("records group by stop and branch, in the order of the life", () => {
    const { stops, other } = buildSiteMap([
        row("later", { timeline_period: "GalileeMiraclesSea" }),
        row("earlier", { timeline_period: "GalileeCallingTwelve" }),
        row("sower", { timeline_period: "GalileeSermonMount", gospel_category: "parables" }),
        row("psalm", { timeline_period: "OldTestamentIsaiah", gospel_category: "ot-predictions" }),
        row("unplaced", { gospel_category: null }),
    ]);
    assert.deepEqual(stops.map((stop) => stop.key), ["great-galilean-ministry"]);
    assert.deepEqual(stops[0].branches.map((branch) => branch.title), ["Teaching", "People"]);
    assert.deepEqual(stops[0].branches[1].records.map((record) => record.slug), ["earlier", "later"]);
    assert.deepEqual(other.map((branch) => branch.title), ["OT Predictions", "Other"]);
});

test("an event group wins over the period", () => {
    const { stops } = buildSiteMap([
        row("a", { gospel_category: "events", timeline_period: "LifeBaptism", event_group: "in-the-shadow" }),
    ]);
    assert.deepEqual(stops.map((stop) => stop.key), ["in-the-shadow"]);
});

test("the grouping runs on a Node without Map.groupBy", (t) => {
    const { groupBy } = Map;
    delete Map.groupBy;
    t.after(() => (Map.groupBy = groupBy));
    assert.equal(buildSiteMap([row("a", { timeline_period: "LifeBaptism" })]).stops.length, 1);
});

test("no rows give an empty map", () => {
    assert.deepEqual(buildSiteMap([]), { stops: [], other: [] });
});
