// Label mode tests — node:test + node:assert.
// Imports the real module. Checks the mode that a cluster's size gives.

const { test, describe, before } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { pathToFileURL } = require("url");

let labels;

before(async () => {
  labels = await import(pathToFileURL(path.resolve(__dirname, "..", "cluster-labels.js")).href);
});

/** The mode of the first of `count` events in one period. */
function modeOf(count, tier) {
  const list = Array.from({ length: count }, () => ({ event: {}, timeline_period: "p" }));
  return labels.computeLabelModes(list, tier)[0].mode;
}

describe("computeLabelModes", () => {
  test("outside the compact tier every label shows in full", () => {
    assert.equal(modeOf(10, "normal"), labels.LABEL_FULL);
  });

  test("the compact tier truncates a small cluster and hides a large one", () => {
    assert.equal(modeOf(3, "compact"), labels.LABEL_TRUNCATED);
    assert.equal(modeOf(4, "compact"), labels.LABEL_HIDDEN);
  });
});
