const { test } = require("node:test");
const assert = require("node:assert/strict");
const { weigh, judge } = require("../lib/dating-argument");

const argument = (weight) => ({
  bounds: { born: [-3, -1], first: [28, 28], lastDeath: 28 },
  reigns: [{ id: "king-end", years: [-2, -1] }],
  reignWeights: [{ reign: "king-end", year: -2, stance: "for", weight, fact: "a" }, { reign: "king-end", year: -1, stance: "for", weight: 1, fact: "b" }],
  tests: [{ id: "before-king", rules: [{ value: "born", max: { reign: "king-end" } }] }],
  weights: [
    { stance: "for", weight: 1, fact: "x", rule: { value: "born", min: -2, max: -2 } },
    { stance: "for", weight: 1, fact: "x", rule: { value: "born", min: -2, max: -2 } },
  ],
  rivals: [],
});

test("the weights pick among passing dates, and one fact counts once", () => {
  const { winner, reigns } = weigh(argument(2));
  assert.equal(reigns["king-end"], -2);
  assert.deepEqual([winner.born, winner.score], [-2, 1]);
});

test("a failing date names its tests, whatever its weights", () => {
  assert.deepEqual(judge(argument(2), { born: -1, first: 28, died: 28 }).failed, ["before-king"]);
});

test("tied weights stop the run", () => {
  assert.throws(() => weigh(argument(1)), /tie for king-end/);
});
