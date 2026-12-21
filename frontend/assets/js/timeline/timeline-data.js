/**
 * Timeline data module.
 *
 * Fetches the timeline nodes from the API, defines the canonical period ordering
 * and era boundaries, and groups events by period.
 *
 * Used by timeline-interactions.js (fetch, group) and timeline-render.js
 * (period order, era boundaries). The admin editor cannot import this module;
 * admin/assets/js/admin-timeline/timeline-geometry.js keeps its own copy of the
 * period and era lists, so a change to either list is made in both.
 *
 * @module timeline/timeline-data
 */

import { getTimelineNodes } from "../api.js";

/**
 * Canonical chronological order of timeline_period values as defined in schema.sql.
 * Position in this array determines horizontal placement on the timeline spine.
 * A period missing here is not drawn: `groupEventsByPeriod` drops its events.
 *
 * @type {string[]}
 */
export const TIMELINE_PERIODS = [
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

/**
 * Mapping from timeline_era values to their display labels.
 *
 * A new era also needs an `--era-*` token in both variables.css files, an
 * `era--<kebab>` rule in each stylesheet that has them, a chip and a page in
 * frontend/evidence/timeline/, and the lists that setup/ARCHITECTURE/timeline.md
 * rows 9 and 16 name. Without them the era has no colour or no way in.
 *
 * @type {Object<string, string>}
 */
export const ERA_LABELS = {
  PreIncarnation: "Pre-Incarnation",
  OldTestament: "Old Testament",
  EarlyLife: "Early Life",
  Life: "Life",
  GalileeMinistry: "Galilee Ministry",
  JudeanMinistry: "Judean Ministry",
  PassionWeek: "Passion Week",
  "Post-Passion": "Post-Passion",
};

/**
 * Short names drawn over a period's dot columns, under the era band. Only the
 * Old Testament periods have one: each holds several books, so the name says
 * which books a column holds. A period missing here gets no caption. The
 * admin's longer names for the same periods are in
 * admin/assets/js/admin-timeline-taxonomy.js; a period that changes its books
 * changes both.
 *
 * @type {Object<string, string>}
 */
export const PERIOD_LABELS = {
  OldTestamentLaw: "Law",
  OldTestamentHistory: "History",
  OldTestamentPsalmsEarly: "Psalms 1–41",
  OldTestamentPsalmsLater: "Psalms 42–150",
  OldTestamentIsaiahEarly: "Isaiah 1–39",
  OldTestamentIsaiahLater: "Isaiah 40–66",
  OldTestamentMajorProphets: "Major Prophets",
  OldTestamentMinorProphets: "Minor Prophets",
};

/**
 * Era boundaries: each era's first and last period index (inclusive) in TIMELINE_PERIODS.
 * The numbers are literals, so they must be changed with TIMELINE_PERIODS. The
 * admin copy (`ERA_STARTS` in admin-timeline/timeline-geometry.js) must agree,
 * or the editor draws era bars where the public page does not.
 *
 * @type {Object<string, { start: number, end: number, label: string }>}
 */
export const ERA_BOUNDARIES = {
  PreIncarnation: { start: 0, end: 0, label: ERA_LABELS.PreIncarnation },
  OldTestament: { start: 1, end: 8, label: ERA_LABELS.OldTestament },
  EarlyLife: { start: 9, end: 12, label: ERA_LABELS.EarlyLife },
  Life: { start: 13, end: 15, label: ERA_LABELS.Life },
  GalileeMinistry: { start: 16, end: 19, label: ERA_LABELS.GalileeMinistry },
  JudeanMinistry: { start: 20, end: 24, label: ERA_LABELS.JudeanMinistry },
  PassionWeek: { start: 25, end: 40, label: ERA_LABELS.PassionWeek },
  "Post-Passion": {
    start: 41,
    end: TIMELINE_PERIODS.length - 1,
    label: ERA_LABELS["Post-Passion"],
  },
};

/** @type {Object<string, number>}
 */
const PERIOD_INDEX = Object.fromEntries(TIMELINE_PERIODS.map((p, i) => [p, i]));

/**
 * Fetch all published timeline events. timeline-interactions.js calls this for
 * the first load and for the background refresh, so both get the lean list.
 *
 * @returns {Promise<{data: Array|null, error: string|null}>}
 */
export async function fetchTimelineEvents() {
  return getTimelineNodes();
}

/**
 * Validate that each event has the required timeline fields.
 *
 * @param {Object} event
 * @returns {boolean}
 */
function isValidTimelineEvent(event) {
  return Boolean(
    event &&
      typeof event.id === "number" &&
      typeof event.title === "string" &&
      typeof event.timeline_period === "string" &&
      PERIOD_INDEX.hasOwnProperty(event.timeline_period),
  );
}

/**
 * Group events by their timeline_period, ordered by TIMELINE_PERIODS.
 * Filters out events with invalid or missing period data.
 *
 * @param {Array} events - Raw events array from the API.
 * @returns {Map<string, Array>} Map keyed by period, each value is an array of events.
 */
export function groupEventsByPeriod(events) {
  const groups = new Map();

  if (!Array.isArray(events)) {
    console.warn("timeline-data: expected an array of events", { received: typeof events });
    return groups;
  }

  for (const event of events) {
    if (!isValidTimelineEvent(event)) {
      console.warn("timeline-data: dropping an event with missing fields or an unknown period", {
        id: event?.id,
        period: event?.timeline_period,
      });
      continue;
    }

    const period = event.timeline_period;
    if (!groups.has(period)) {
      groups.set(period, []);
    }
    groups.get(period).push(event);
  }

  // The API's row order is not the period order, so rebuild the Map in
  // TIMELINE_PERIODS order; callers iterate it in period order.
  const ordered = new Map();
  for (const period of TIMELINE_PERIODS) {
    if (groups.has(period)) {
      ordered.set(period, groups.get(period));
    }
  }

  return ordered;
}

/**
 * Get the index of a period in the canonical ordering.
 *
 * @param {string} period
 * @returns {number} -1 if not found.
 */
export function getPeriodIndex(period) {
  return PERIOD_INDEX.hasOwnProperty(period) ? PERIOD_INDEX[period] : -1;
}
