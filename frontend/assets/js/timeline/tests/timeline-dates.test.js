// Timeline date tests — node:test + node:assert.
// Every era and every captioned period has a date, and no date has an unknown key.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { pathToFileURL } = require("url");

const load = (name) => import(pathToFileURL(path.resolve(__dirname, "..", name)).href);

describe("timeline-dates", () => {
  test("every era has one date", async () => {
    const { ERA_DATES } = await load("timeline-dates.js");
    const { ERA_ORDER } = require("../../../../../api/lib/timeline-periods.js");
    assert.deepEqual(Object.keys(ERA_DATES), ERA_ORDER);
  });

  test("every captioned period has one date, and no other key has one", async () => {
    const { PERIOD_DATES } = await load("timeline-dates.js");
    const { PERIOD_LABELS } = await load("timeline-period-captions.js");
    assert.deepEqual(Object.keys(PERIOD_DATES), Object.keys(PERIOD_LABELS));
    assert.equal(PERIOD_DATES.PassionFridayDeath, "7 Apr");
  });
});
