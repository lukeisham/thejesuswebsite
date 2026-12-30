// The eras and periods of the timeline, in narrative order. The order is neither
// alphabetical nor creation order. routes/evidence.js refuses a record that
// breaks it, and models/timeline.model.js sorts by it.
//
// The timeline_period CHECK in schema.sql and the period lists of the public and
// admin timelines hold the same periods in the same order (Timeline guide, row 9).

const PERIODS_BY_ERA = {
  PreIncarnation: ["PreIncarnation"],
  OldTestament: [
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
  ],
  EarlyLife: ["EarlyLifeUnborn", "EarlyLifeBirth", "EarlyLifeInfancy", "EarlyLifeChildhood"],
  Life: ["LifeTradie", "LifeBaptism", "LifeTemptation"],
  GalileeMinistry: ["GalileeCallingTwelve", "GalileeSermonMount", "GalileeMiraclesSea", "GalileeTransfiguration"],
  JudeanMinistry: [
    "JudeanTeachingTemple",
    "JudeanMissionSeventy",
    "JudeanOutsideJudea",
    "JudeanRaisingLazarus",
    "JudeanFinalJourney",
  ],
  PassionWeek: [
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
  ],
  "Post-Passion": ["PostResurrectionAppearances", "Ascension", "OurResponse", "ReturnOfJesus"],
};

// models/timeline.model.js sorts by both lists. The MCP tool and the era-page
// snapshots hold the same eras (Timeline guide, row 16).
const ERA_ORDER = Object.keys(PERIODS_BY_ERA);
const PERIOD_ORDER = Object.values(PERIODS_BY_ERA).flat();

/**
 * Whether the period of a record lies in its era. A record that lacks either
 * one passes, because the admin can place it later.
 *
 * @param {{ timeline_era?: string|null, timeline_period?: string|null }} record
 * @returns {boolean}
 */
function isPeriodInEra({ timeline_era: era, timeline_period: period }) {
  if (!era || !period) return true;
  return Object.hasOwn(PERIODS_BY_ERA, era) && PERIODS_BY_ERA[era].includes(period);
}

module.exports = { PERIODS_BY_ERA, ERA_ORDER, PERIOD_ORDER, isPeriodInEra };
