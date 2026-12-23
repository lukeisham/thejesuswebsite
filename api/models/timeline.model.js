// There is no `timeline` table: the timeline is a view over `evidence` rows that
// carry a `timeline_period`. The narrative order is neither alphabetical nor
// creation order, so it is encoded here and applied in JS, which is simpler than
// a large SQL CASE. api/routes/timeline.js is the HTTP side.

const db = require("../config");
const { ALL_COLUMNS: EVIDENCE_COLUMNS } = require("./evidence.model");

// Narrative order. api/routes/timeline.js validates `:era` against this list, and
// the MCP tool and the era-page snapshots must hold the same eras.
const ERA_ORDER = [
  "PreIncarnation",
  "OldTestament",
  "EarlyLife",
  "Life",
  "GalileeMinistry",
  "JudeanMinistry",
  "PassionWeek",
  "Post-Passion",
];

// Mirrors the timeline_period CHECK in schema.sql and the period lists of the
// public and admin timelines. A period out of step sorts in the wrong slot.
const PERIOD_ORDER = [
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

// Unknown values sort last rather than throwing, so that a new schema value
// still renders before this file learns it.
const ordinalOf = (order, value) => {
  const index = order.indexOf(value);
  return index === -1 ? order.length : index;
};

// The fields the public page draws from. queryTimelineForEra in
// api/scripts/embed-initial-data.js must select the same columns in the same
// order: the page compares its snapshot with the live list as JSON text.
const NODE_COLUMNS =
  "id, slug, title, timeline_period, timeline_era, primary_verse, gospel_category, map_location, timeline_offset_x, timeline_offset_y";

// `columns` goes into the SQL text, so it takes only the constants of this file
// and of evidence.model.js, never caller input (SQL-4).
function queryNarrative(columns, { timeline_era, includeDrafts }) {
  const conditions = ["timeline_period IS NOT NULL"];
  const params = [];

  if (!includeDrafts) {
    conditions.push("published_draft = 1");
  }

  if (timeline_era) {
    conditions.push("timeline_era = ?");
    params.push(timeline_era);
  }

  const rows = db
    .prepare(`SELECT ${columns} FROM evidence WHERE ${conditions.join(" AND ")}`)
    .all(...params);

  return rows.sort((a, b) => {
    const eraDelta =
      ordinalOf(ERA_ORDER, a.timeline_era) -
      ordinalOf(ERA_ORDER, b.timeline_era);
    if (eraDelta !== 0) return eraDelta;
    return (
      ordinalOf(PERIOD_ORDER, a.timeline_period) -
      ordinalOf(PERIOD_ORDER, b.timeline_period)
    );
  });
}

/**
 * Whole evidence records on the timeline, in narrative order, for AI agents and
 * the admin editor. `includeDrafts` is for authenticated callers only.
 *
 * @param {{timeline_era?: string, includeDrafts?: boolean}} [filters]
 * @returns {Object[]}
 */
function getTimelineEvents({ timeline_era, includeDrafts } = {}) {
  return queryNarrative(EVIDENCE_COLUMNS, { timeline_era, includeDrafts });
}

/**
 * Published events in narrative order with only what the public page draws.
 * It takes no `includeDrafts`, so a public caller cannot reach a draft (API-5).
 *
 * @param {{timeline_era?: string}} [filters]
 * @returns {Object[]}
 */
function getTimelineNodes({ timeline_era } = {}) {
  return queryNarrative(NODE_COLUMNS, { timeline_era, includeDrafts: false });
}

// Serves GET /timeline/:era.
function getByEra(era) {
  return getTimelineEvents({ timeline_era: era });
}

/**
 * The admin "holding pen": records with no period, which do not appear on the
 * timeline until they get one. Rows with no era are included, because an admin
 * may set the era later.
 *
 * @returns {Object[]}
 */
function getUnplacedEvents() {
  const rows = db
    .prepare("SELECT " + EVIDENCE_COLUMNS + " FROM evidence WHERE timeline_period IS NULL")
    .all();

  return rows.sort(
    (a, b) =>
      ordinalOf(ERA_ORDER, a.timeline_era) -
      ordinalOf(ERA_ORDER, b.timeline_era),
  );
}

module.exports = {
  getTimelineEvents,
  getTimelineNodes,
  getByEra,
  getUnplacedEvents,
  ERA_ORDER,
  PERIOD_ORDER,
};
