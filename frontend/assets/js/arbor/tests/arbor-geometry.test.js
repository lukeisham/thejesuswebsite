// Arbor geometry tests — uses node:test + node:assert.
// Run with: node --test frontend/assets/js/arbor/tests/arbor-geometry.test.js

const { test, describe, before } = require("node:test");
const assert = require("node:assert/strict");

let rowPush;
let NODE_HEIGHT;

before(async () => {
  ({ rowPush, NODE_HEIGHT } = await import("../arbor-geometry.js"));
});

describe("rowPush", () => {
  test("cards of the designed height move nothing", () => {
    const cards = [{ y: 0, height: NODE_HEIGHT }, { y: 130, height: NODE_HEIGHT }];
    assert.equal(rowPush(130, cards), 0);
  });

  test("tall cards push lower rows by each row's largest overflow, summed", () => {
    const cards = [
      { y: 260, height: 80 },
      { y: 0, height: 104 },
      { y: 0, height: 134 },
      { y: 130, height: 104 },
    ];
    assert.equal(rowPush(0, cards), 0);
    assert.equal(rowPush(130, cards), 54);
    assert.equal(rowPush(260, cards), 78);
  });

  test("a card level with another does not push it", () => {
    const cards = [{ y: 100, height: 164 }, { y: 110, height: 80 }];
    assert.equal(rowPush(110, cards), 0);
  });
});
