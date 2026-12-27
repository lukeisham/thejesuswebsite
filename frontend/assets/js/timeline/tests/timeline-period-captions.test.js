// Timeline period caption tests — node:test + node:assert.
// Imports the real module and the real period layout: a module-loads check, a
// happy path, a zoomed-out view that hides captions, the name list, and a guard.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { pathToFileURL } = require("url");

const MODULE = path.resolve(__dirname, "..", "timeline-period-captions.js");
const LAYOUT_MODULE = path.resolve(__dirname, "..", "..", "cluster-logic", "period-layout.js");

const PERIODS = ["PreIncarnation", "OldTestamentLaw", "OldTestamentHistory", "EarlyLifeBirth"];
// Only the two Old Testament periods have a caption.
const TEXT_WIDTHS = { OldTestamentLaw: 24, OldTestamentHistory: 40 };

let computePeriodCaptionLayout;
let PERIOD_LABELS;
let computePeriodLayout;

describe("timeline-period-captions", () => {
  test("module loads", async () => {
    ({ computePeriodCaptionLayout, PERIOD_LABELS } = await import(pathToFileURL(MODULE).href));
    ({ computePeriodLayout } = await import(pathToFileURL(LAYOUT_MODULE).href));
    assert.equal(typeof computePeriodCaptionLayout, "function");
  });

  test("centres each caption on its period and skips periods with no caption", () => {
    const layout = computePeriodLayout([1, 4, 3, 2]);
    const result = computePeriodCaptionLayout(PERIODS, layout, 1, TEXT_WIDTHS);
    assert.deepEqual(
      result.map((c) => c.period),
      ["OldTestamentLaw", "OldTestamentHistory"],
    );
    assert.equal(result[0].left, 220 - 12);
    assert.equal(result[1].left, 320 - 20);
    assert.ok(result.every((c) => c.visible));
  });

  test("hides a caption wider than its zoomed-out period", () => {
    const layout = computePeriodLayout([1, 4, 3, 2]);
    const result = computePeriodCaptionLayout(PERIODS, layout, 0.4, TEXT_WIDTHS);
    assert.equal(result[0].visible, true);
    assert.equal(result[1].visible, false);
  });

  test("names the Old Testament periods and every period from the Twelve onward", () => {
    assert.deepEqual(Object.keys(PERIOD_LABELS), [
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
    ]);
    assert.ok(Object.isFrozen(PERIOD_LABELS));
  });

  test("returns nothing for a bad scale", () => {
    const layout = computePeriodLayout([1, 4, 3, 2]);
    assert.deepEqual(computePeriodCaptionLayout(PERIODS, layout, 0, TEXT_WIDTHS), []);
  });
});

describe("timeline-period-captions: dates", () => {
  test("hides a date that does not fit and keeps its name", async () => {
    ({ computePeriodCaptionLayout } = await import(pathToFileURL(MODULE).href));
    ({ computePeriodLayout } = await import(pathToFileURL(LAYOUT_MODULE).href));
    const layout = computePeriodLayout([1, 4, 3, 2]);
    const result = computePeriodCaptionLayout(PERIODS, layout, 1, TEXT_WIDTHS, {
      OldTestamentLaw: 60,
      OldTestamentHistory: 200,
    });
    assert.deepEqual(result.map((c) => [c.visible, c.dateVisible]), [[true, true], [true, false]]);
  });
});
