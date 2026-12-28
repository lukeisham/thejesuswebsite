// Arbor geometry tests — uses node:test + node:assert.
// Run with: node --test frontend/assets/js/arbor/tests/arbor-geometry.test.js

const { test, describe, before } = require("node:test");
const assert = require("node:assert/strict");

let rowPush;
let rowPusher;
let NODE_HEIGHT;

before(async () => {
  ({ rowPush, rowPusher, NODE_HEIGHT } = await import("../arbor-geometry.js"));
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

// The quadratic form rowPush() had before D-351, kept here as the reference
// that rowPusher() must match.
function referencePush(y, cards) {
  const sorted = [...cards].sort((a, b) => a.y - b.y);
  const pushes = [];
  const pushAt = (pointY) =>
    pushes.reduce((most, p) => (p.clearsAt <= pointY ? Math.max(most, p.push) : most), 0);
  for (const card of sorted) {
    pushes.push({ clearsAt: card.y + NODE_HEIGHT, push: pushAt(card.y) + Math.max(0, card.height - NODE_HEIGHT) });
  }
  return pushAt(y);
}

describe("rowPusher", () => {
  test("gives the same pushes as the reference for lanes of wrapped cards", () => {
    let seed = 7;
    const next = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const cards = [];
    for (let row = 0; row < 120; row++) {
      for (let col = 0; col < 4; col++) {
        cards.push({ y: 40 + row * 130 + (col % 2) * 10, height: NODE_HEIGHT + Math.floor(next() * 3) * 27 });
      }
    }
    const pushOf = rowPusher(cards);
    for (const { y } of cards) assert.equal(pushOf(y), referencePush(y, cards));
    for (const y of [0, 39, 125, 5000, 99999]) assert.equal(pushOf(y), referencePush(y, cards));
  });

  test("is quick for a full arbor of cards", () => {
    const cards = Array.from({ length: 2000 }, (_, i) => ({ y: i * 130, height: NODE_HEIGHT + (i % 3) * 27 }));
    const start = Date.now();
    const pushOf = rowPusher(cards);
    for (const { y } of cards) pushOf(y);
    assert.ok(Date.now() - start < 200);
  });
});
