// Tests of lib/site-map-eras.js, the grouping of the evidence site map.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildSiteMap } = require("../lib/site-map-eras");

const row = (title, extra) => ({
    title,
    slug: title,
    gospel_category: "people",
    timeline_era: null,
    timeline_period: null,
    ...extra,
});

test("records group by era and branch, in Timeline order", () => {
    const { eras } = buildSiteMap([
        row("later", { timeline_period: "GalileeMiraclesSea" }),
        row("earlier", { timeline_period: "GalileeCallingTwelve" }),
        row("sower", { timeline_period: "GalileeSermonMount", gospel_category: "parables" }),
        row("psalm", { timeline_period: "OldTestamentIsaiah", gospel_category: "ot-predictions" }),
        row("era only", { timeline_era: "Life", gospel_category: null }),
    ]);
    assert.deepEqual(eras.map((group) => group.era), ["OldTestament", "Life", "GalileeMinistry"]);
    assert.deepEqual(eras[1].branches.map((branch) => branch.title), ["Other"]);
    assert.deepEqual(eras[2].branches.map((branch) => branch.title), ["Teaching", "People"]);
    assert.deepEqual(eras[2].branches[1].records.map((record) => record.slug), ["earlier", "later"]);
});

test("a record with no place on the Timeline is left out", () => {
    assert.deepEqual(buildSiteMap([row("unplaced")]), { eras: [] });
});

test("the grouping runs on a Node without Map.groupBy", (t) => {
    const { groupBy } = Map;
    delete Map.groupBy;
    t.after(() => (Map.groupBy = groupBy));
    assert.equal(buildSiteMap([row("a", { timeline_period: "LifeBaptism" })]).eras.length, 1);
});
