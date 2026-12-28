/**
 * Timeline period captions.
 *
 * Pure, DOM-free names and layout for the small period captions (for example
 * "Psalms 1–41") that sit under the era band, one over each named period's
 * dot columns, so a reader knows what a column holds without opening a
 * dot. Captions keep a fixed screen size while the world zooms, so a caption
 * that no longer fits its period, or would touch the caption before it, is
 * hidden rather than overlapped.
 *
 * The public timeline-render.js imports it, and the admin timeline-events.js
 * reads it as `window.AdminTimelinePeriodCaptions`
 * (admin/assets/js/cluster-logic-bridge/timeline-bridge.js), so both pages
 * show the same names in the same places (setup/ARCHITECTURE/timeline.md
 * row 22). The bridge loads it as an ES module under /assets/js/, so every
 * import here must resolve there too.
 *
 * @module timeline/timeline-period-captions
 */

import { periodCentre } from "../cluster-logic/period-layout.js";

/**
 * Caption text by period key: the Old Testament periods, which say which books
 * a column holds, and every period from the calling of the Twelve onward. A
 * period missing here gets no caption; one listed here also needs a date in
 * `PERIOD_DATES` (timeline-dates.js). A name must stay short enough
 * for a period of `BASE_PX_PER_PERIOD`, or it is hidden at zoom 1. The admin's
 * longer names for the same periods are in
 * admin/assets/js/admin-timeline-taxonomy.js; a period that changes its
 * meaning changes both.
 *
 * @type {Readonly<Object<string, string>>}
 */
export const PERIOD_LABELS = Object.freeze({
  OldTestamentLaw: "Law",
  OldTestamentHistory: "History",
  OldTestamentPsalmsBook1: "Psalms 1–41",
  OldTestamentPsalmsBook2: "Psalms 42–72",
  OldTestamentPsalmsBook3: "Psalms 73–89",
  OldTestamentPsalmsBook4: "Psalms 90–106",
  OldTestamentPsalmsBook5: "Psalms 107–150",
  OldTestamentIsaiah: "Isaiah",
  OldTestamentMajorProphets: "Major Prophets",
  OldTestamentMinorProphets: "Minor Prophets",
  GalileeCallingTwelve: "The Twelve",
  GalileeSermonMount: "On the Mount",
  GalileeMiraclesSea: "By the Sea",
  GalileeTransfiguration: "Transfiguration",
  JudeanTeachingTemple: "At the Temple",
  JudeanMissionSeventy: "The Seventy",
  JudeanOutsideJudea: "Outside Judea",
  JudeanRaisingLazarus: "Lazarus",
  JudeanFinalJourney: "Final Journey",
  PassionPalmSunday: "Palm Sunday",
  PassionMondayCleansing: "Monday",
  PassionTuesdayTeaching: "Tuesday",
  PassionWednesdaySilent: "Wednesday",
  PassionMaundyThursday: "Thursday",
  PassionMaundyLastSupper: "Last Supper",
  PassionMaundyGethsemane: "Gethsemane",
  PassionMaundyBetrayal: "Betrayal",
  PassionFridaySanhedrin: "Sanhedrin",
  PassionFridayCivilTrials: "Civil Trials",
  PassionFridayCrucifixionBegins: "Crucifixion",
  PassionFridayDarkness: "Darkness",
  PassionFridayDeath: "Death",
  PassionFridayBurial: "Burial",
  PassionSaturdayWatch: "Saturday",
  PassionSundayResurrection: "Resurrection",
  PostResurrectionAppearances: "Appearances",
  Ascension: "Ascension",
  OurResponse: "Our Response",
  ReturnOfJesus: "His Return",
});

/** Space kept free between two shown captions, in screen pixels. */
const CAPTION_GAP = 8;

/**
 * Place the period captions for the current zoom.
 *
 * All values are screen pixels from the left edge of the world, so the caller
 * shifts the whole strip by the current pan.
 *
 * @param {string[]} periodOrder - the canonical period list (TIMELINE_PERIODS)
 * @param {{starts:number[], widths:number[], total:number}} periodLayout - world pixels
 * @param {number} scale - current zoom scale, above 0
 * @param {Object<string,number>} textWidths - measured caption width in px, by period key;
 *   only periods with a width here get a caption
 * @param {Object<string,number>} [dateWidths] - measured width of the date line
 *   under each caption; the stylesheets centre it under the name
 * @returns {Array<{period:string, left:number, visible:boolean, dateVisible:boolean}>}
 *   one entry per captioned period in period order; `left` centres the name on
 *   its period. A date shows only under a shown name, where it fits.
 */
export function computePeriodCaptionLayout(periodOrder, periodLayout, scale, textWidths, dateWidths) {
  if (!Array.isArray(periodOrder) || !Array.isArray(periodLayout?.widths) || !(scale > 0)) {
    console.warn("timeline-period-captions: invalid period list, layout or scale", { scale });
    return [];
  }

  const result = [];
  let lastRight = -Infinity;
  let lastDateRight = -Infinity;

  periodOrder.forEach((period, index) => {
    const textWidth = textWidths?.[period];
    const width = periodLayout.widths[index];
    if (!Number.isFinite(textWidth) || !Number.isFinite(width)) return;

    const centre = periodCentre(periodLayout, index) * scale;
    const left = centre - textWidth / 2;
    const fitsPeriod = textWidth + CAPTION_GAP <= width * scale;
    const clearOfPrevious = left >= lastRight + CAPTION_GAP;
    const visible = fitsPeriod && clearOfPrevious;
    if (visible) lastRight = left + textWidth;

    const dateWidth = dateWidths?.[period];
    const dateVisible =
      visible &&
      Number.isFinite(dateWidth) &&
      dateWidth + CAPTION_GAP <= width * scale &&
      centre - dateWidth / 2 >= lastDateRight + CAPTION_GAP;
    if (dateVisible) lastDateRight = centre + dateWidth / 2;

    result.push({ period, left, visible, dateVisible });
  });

  return result;
}
