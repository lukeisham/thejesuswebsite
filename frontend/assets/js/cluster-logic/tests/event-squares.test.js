// Event square sizing tests — node:test + node:assert.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { pathToFileURL } = require("url");

const MODULE = pathToFileURL(path.resolve(__dirname, "..", "event-squares.js")).href;

const event = (x, topPercent = 50, ...verses) => ({ x, topPercent, category: "events", verses });
const record = (x, topPercent = 50, category = "parables") => ({ x, topPercent, category });

async function sides(nodes) {
  const { sizeEventSquares } = await import(MODULE);
  return sizeEventSquares(nodes).map((square) => square && square.side);
}

describe("event-squares", () => {
  test("grows a square to hold the records placed around its event", async () => {
    // 10% of the 280px canvas is 28px, further than the 20px along the axis.
    assert.deepEqual(await sides([event(100), record(120, 60)]), [80, null]);
  });

  test("gives a record to the nearest event only", async () => {
    assert.deepEqual(await sides([event(100), event(160), record(140)]), [32, 64, null]);
  });

  test("holds no theme or Old Testament prediction", async () => {
    const nodes = [event(100), record(130, 50, "theme"), record(70, 50, "ot-predictions")];
    assert.deepEqual(await sides(nodes), [32, null, null]);
  });

  test("leaves out a record that is out of reach or not a member", async () => {
    const nodes = [event(100), record(200), { ...record(130), isMember: false }];
    assert.deepEqual(await sides(nodes), [32, null, null]);
  });

  test("grows a parent around a nearby sub-event, through each level", async () => {
    const { sizeEventSquares } = await import(MODULE);
    const squares = sizeEventSquares([
      event(100, 50, "Matthew 5-7"),
      event(150, 50, "Matthew 6:1-18"),
      event(160, 50, "Luke 11:1-4", "Matthew 6:9-13"),
    ]);
    assert.deepEqual(squares, [
      { side: 200, height: 2 },
      { side: 76, height: 1 },
      { side: 32, height: 0 },
    ]);
  });

  test("nests no event that is far off or has the same verses", async () => {
    assert.deepEqual(await sides([event(100, 50, "Mark 15:1-47"), event(300, 50, "Mark 15:42")]), [32, 32]);
    assert.deepEqual(await sides([event(100, 50, "Mark 15:42"), event(130, 50, "Mark 15:42")]), [32, 32]);
  });
});
