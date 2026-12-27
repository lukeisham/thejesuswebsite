// Event square sizing tests — node:test + node:assert.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { pathToFileURL } = require("url");

const MODULE = pathToFileURL(path.resolve(__dirname, "..", "event-squares.js")).href;

const event = (x, topPercent = 50) => ({ x, topPercent, isEvent: true });
const record = (x, topPercent = 50) => ({ x, topPercent, isEvent: false });

describe("event-squares", () => {
  test("grows a square to hold the records placed around its event", async () => {
    const { sizeEventSquares } = await import(MODULE);
    // 10% of the 280px canvas is 28px, further than the 20px along the axis.
    assert.deepEqual(sizeEventSquares([event(100), record(120, 60)]), [80, null]);
  });

  test("gives a record to the nearest event only", async () => {
    const { sizeEventSquares } = await import(MODULE);
    assert.deepEqual(sizeEventSquares([event(100), event(160), record(140)]), [32, 64, null]);
  });

  test("leaves out a record that is out of reach or not a member", async () => {
    const { sizeEventSquares } = await import(MODULE);
    const nodes = [event(100), record(200), { ...record(130), isMember: false }];
    assert.deepEqual(sizeEventSquares(nodes), [32, null, null]);
  });
});
