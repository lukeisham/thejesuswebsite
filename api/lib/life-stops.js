// Groups published evidence into the stops of the public evidence site map.
// models/evidence.model.js passes the rows, and routes/evidence.js answers the
// result to frontend/assets/js/evidence-site-map.js.
//
// A stop key is an EVENT_GROUPS key, so a record's own event_group names its
// stop. A new period in timeline-periods.js needs a place here, or its records
// fall outside the line (api/tests/life-stops.test.js).

const { EVENT_GROUPS } = require("./event-groups");
const { PERIOD_ORDER } = require("./timeline-periods");

const STOP_PERIODS = {
    "birth-and-childhood": ["EarlyLifeUnborn", "EarlyLifeBirth", "EarlyLifeInfancy", "EarlyLifeChildhood"],
    "beginnings-of-ministry": ["LifeTradie", "LifeBaptism", "LifeTemptation"],
    "great-galilean-ministry": ["GalileeCallingTwelve", "GalileeSermonMount", "GalileeMiraclesSea"],
    "training-of-the-twelve": ["GalileeTransfiguration"],
    "later-judean-and-perean": [
        "JudeanTeachingTemple",
        "JudeanMissionSeventy",
        "JudeanOutsideJudea",
        "JudeanRaisingLazarus",
        "JudeanFinalJourney",
    ],
    "last-ministry-in-jerusalem": ["PassionPalmSunday", "PassionMondayCleansing", "PassionTuesdayTeaching"],
    "in-the-shadow": [
        "PassionWednesdaySilent",
        "PassionMaundyThursday",
        "PassionMaundyLastSupper",
        "PassionMaundyGethsemane",
    ],
    "arrest-trial-and-crucifixion": [
        "PassionMaundyBetrayal",
        "PassionFridaySanhedrin",
        "PassionFridayCivilTrials",
        "PassionFridayCrucifixionBegins",
        "PassionFridayDarkness",
        "PassionFridayDeath",
        "PassionFridayBurial",
        "PassionSaturdayWatch",
    ],
    "resurrection-and-ascension": ["PassionSundayResurrection", "PostResurrectionAppearances", "Ascension"],
};

// Before and after the life of Jesus.
const OUTSIDE_PERIODS = [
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
    "OurResponse",
    "ReturnOfJesus",
];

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

const STOP_OF_PERIOD = new Map(
    Object.entries(STOP_PERIODS).flatMap(([key, periods]) => periods.map((period) => [period, key])),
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
 * The stops that hold records, in the order of the life, and the branches of the
 * records outside it.
 *
 * @param {Array<{title: string, slug: string, gospel_category: string|null, timeline_period: string|null, event_group: string|null}>} rows
 * @returns {{stops: Array<{key: string, title: string, branches: Array<{title: string, records: Array<{title: string, slug: string}>}>}>, other: Array<{title: string, records: Array<{title: string, slug: string}>}>}}
 */
function buildSiteMap(rows) {
    const sorted = rows.toSorted((a, b) => periodRank(a) - periodRank(b) || a.title.localeCompare(b.title));
    const byStop = groupBy(sorted, (row) => row.event_group ?? STOP_OF_PERIOD.get(row.timeline_period) ?? null);
    const stops = EVENT_GROUPS.filter(({ key }) => byStop.has(key)).map(({ key, title }) => ({
        key,
        title,
        branches: toBranches(byStop.get(key)),
    }));
    return { stops, other: toBranches(byStop.get(null) ?? []) };
}

module.exports = { buildSiteMap, STOP_PERIODS, OUTSIDE_PERIODS };
