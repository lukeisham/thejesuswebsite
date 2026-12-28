/**
 * The date text under each era heading and period name.
 *
 * DOM-free. timeline-render.js imports it, and the admin timeline-events.js
 * reads it as `window.AdminTimelineDates`
 * (admin/assets/js/cluster-logic-bridge/timeline-bridge.js), so both pages
 * show the same dates (setup/ARCHITECTURE/timeline.md row 22). The bridge
 * loads it as an ES module under /assets/js/.
 *
 * The dates are approximate and put the crucifixion on Friday 7 April AD 30.
 * Old Testament ranges follow the early, traditional dating of the events and
 * writers. A change of chronology changes every value from the Gospels on.
 *
 * @module timeline/timeline-dates
 */

/** Date text by `timeline_era` key.
 * @type {Readonly<Object<string, string>>} */
export const ERA_DATES = Object.freeze({
  PreIncarnation: "Before creation",
  OldTestament: "c. 1446–400 BC",
  EarlyLife: "c. 6 BC – AD 8",
  Life: "c. AD 8–27",
  GalileeMinistry: "c. AD 27–29",
  JudeanMinistry: "c. AD 29–30",
  PassionWeek: "2–9 April AD 30",
  "Post-Passion": "From AD 30",
});

/** Date text by period key, one for each period that has a caption
 * (`PERIOD_LABELS` in timeline-period-captions.js).
 * @type {Readonly<Object<string, string>>} */
export const PERIOD_DATES = Object.freeze({
  OldTestamentLaw: "c. 1446–1406 BC",
  OldTestamentHistory: "c. 1406–430 BC",
  OldTestamentPsalmsBook1: "c. 1000–400 BC",
  OldTestamentPsalmsBook2: "c. 1000–400 BC",
  OldTestamentPsalmsBook3: "c. 1000–400 BC",
  OldTestamentPsalmsBook4: "c. 1000–400 BC",
  OldTestamentPsalmsBook5: "c. 1000–400 BC",
  OldTestamentIsaiah: "c. 740–680 BC",
  OldTestamentMajorProphets: "c. 627–530 BC",
  OldTestamentMinorProphets: "c. 760–430 BC",
  GalileeCallingTwelve: "c. AD 28",
  GalileeSermonMount: "c. AD 28",
  GalileeMiraclesSea: "c. AD 28–29",
  GalileeTransfiguration: "c. AD 29",
  JudeanTeachingTemple: "c. AD 29",
  JudeanMissionSeventy: "c. AD 29",
  JudeanOutsideJudea: "c. AD 29",
  JudeanRaisingLazarus: "c. early AD 30",
  JudeanFinalJourney: "c. Feb–Mar AD 30",
  PassionPalmSunday: "2 Apr",
  PassionMondayCleansing: "3 Apr",
  PassionTuesdayTeaching: "4 Apr",
  PassionWednesdaySilent: "5 Apr",
  PassionMaundyThursday: "6 Apr",
  PassionMaundyLastSupper: "6 Apr",
  PassionMaundyGethsemane: "6 Apr",
  PassionMaundyBetrayal: "6 Apr",
  PassionFridaySanhedrin: "7 Apr",
  PassionFridayCivilTrials: "7 Apr",
  PassionFridayCrucifixionBegins: "7 Apr",
  PassionFridayDarkness: "7 Apr",
  PassionFridayDeath: "7 Apr",
  PassionFridayBurial: "7 Apr",
  PassionSaturdayWatch: "8 Apr",
  PassionSundayResurrection: "9 Apr",
  PostResurrectionAppearances: "Apr–May AD 30",
  Ascension: "18 May AD 30",
  OurResponse: "AD 30 on",
  ReturnOfJesus: "Still to come",
});
