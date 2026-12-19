// Label mode tests — node:test + node:assert.
// Imports the real module. Checks the mode that a period's event count gives,
// and the dense-period rule with a zoom scale.

const { test, describe, before } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { pathToFileURL } = require("url");

let labels;

before(async () => {
  labels = await import(pathToFileURL(path.resolve(__dirname, "..", "cluster-labels.js")).href);
});

/** The mode of the first of `count` events in one period. */
function modeOf(count, tier, scale) {
  const list = Array.from({ length: count }, () => ({ event: {}, timeline_period: "p" }));
  return labels.computeLabelModes(list, tier, scale)[0].mode;
}

describe("computeLabelModes", () => {
  test("a period shows full labels below 4 events and one line from 4", () => {
    assert.equal(modeOf(3, "normal", 1), labels.LABEL_FULL);
    assert.equal(modeOf(4, "normal", 1), labels.LABEL_TRUNCATED);
    assert.equal(modeOf(10, "spread", 1.5), labels.LABEL_TRUNCATED);
  });

  test("a dense period and a compact crowded period hide their labels", () => {
    assert.equal(modeOf(11, "normal", 1), labels.LABEL_HIDDEN);
    assert.equal(modeOf(4, "compact", 0.5), labels.LABEL_HIDDEN);
  });
});
