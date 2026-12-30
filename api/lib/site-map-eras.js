// Groups published evidence under the eras of the Timeline for the public
// evidence site map. models/evidence.model.js passes the rows, and
// routes/evidence.js answers the result to
// frontend/assets/js/evidence-site-map.js, which names each era with the
// Timeline's ERA_LABELS. The page has no heading of its own.

const { PERIODS_BY_ERA, ERA_ORDER, PERIOD_ORDER } = require("./timeline-periods");

const BRANCHES = [
    { title: "Events", categories: ["events"] },
    { title: "Teaching", categories: ["parables", "sermons", "aphorisms", "discourses"] },
    { title: "Miracles", categories: ["miracles"] },
    { title: "People", categories: ["people"] },
    { title: "Places", categories: ["places"] },
    { title: "Objects", categories: ["objects"] },
    { title: "OT Predictions", categories: ["ot-predictions"] },
    { title: "Spiritual Entities", categories: ["spiritual-entities"] },
    { title: "Themes", categories: ["theme"] },
];
const UNCATEGORISED = "Other";

const ERA_OF_PERIOD = new Map(
    Object.entries(PERIODS_BY_ERA).flatMap(([era, periods]) => periods.map((period) => [period, era])),
);
const BRANCH_OF_CATEGORY = new Map(
    BRANCHES.flatMap(({ title, categories }) => categories.map((category) => [category, title])),
);
const BRANCH_TITLES = [...BRANCHES.map((branch) => branch.title), UNCATEGORISED];

const periodRank = (row) => {
    const rank = PERIOD_ORDER.indexOf(row.timeline_period);
    return rank === -1 ? PERIOD_ORDER.length : rank;
};

// Not Map.groupBy: package.json allows Node versions that lack it.
function groupBy(rows, keyOf) {
    const groups = new Map();
    for (const row of rows) {
        const key = keyOf(row);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(row);
    }
    return groups;
}

/** The branches that hold at least one of the rows, in BRANCH_TITLES order. */
function toBranches(rows) {
    const byTitle = groupBy(rows, (row) => BRANCH_OF_CATEGORY.get(row.gospel_category) ?? UNCATEGORISED);
    return BRANCH_TITLES.filter((title) => byTitle.has(title)).map((title) => ({
        title,
        records: byTitle.get(title).map((row) => ({ title: row.title, slug: row.slug })),
    }));
}

/**
 * The eras that hold records, in Timeline order. A record with neither a period
 * nor an era has no place on the Timeline, so it is left out.
 *
 * @param {Array<{title: string, slug: string, gospel_category: string|null, timeline_era: string|null, timeline_period: string|null}>} rows
 * @returns {{eras: Array<{era: string, branches: Array<{title: string, records: Array<{title: string, slug: string}>}>}>}}
 */
function buildSiteMap(rows) {
    const sorted = rows.toSorted((a, b) => periodRank(a) - periodRank(b) || a.title.localeCompare(b.title));
    const byEra = groupBy(sorted, (row) => ERA_OF_PERIOD.get(row.timeline_period) ?? row.timeline_era);
    return {
        eras: ERA_ORDER.filter((era) => byEra.has(era)).map((era) => ({ era, branches: toBranches(byEra.get(era)) })),
    };
}

module.exports = { buildSiteMap };
