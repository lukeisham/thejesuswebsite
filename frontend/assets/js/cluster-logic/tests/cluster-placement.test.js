// Cluster placement tests — node:test + node:assert.
// Imports the real module. Checks the solo, column, book-group, shifted-column
// and dense cases from the node pattern table.

const { test, describe, before } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { pathToFileURL } = require("url");

let placement;
let offsets;
let PITCH;
let BOOK_GAP;
let SPINE_LIMIT;

before(async () => {
  placement = await import(pathToFileURL(path.resolve(__dirname, "..", "cluster-placement.js")).href);
  offsets = await import(pathToFileURL(path.resolve(__dirname, "..", "timeline-offsets.js")).href);
  PITCH = offsets.boxPixelsToCrossAxisPixels(12);
  BOOK_GAP = offsets.boxPixelsToCrossAxisPixels(24);
  SPINE_LIMIT = offsets.boxPixelsToCrossAxisPixels(132);
});

describe("computeDotPositions", () => {
  test("a solo node sits on the spine", () => {
    const grouped = new Map([["P1", [{ id: 1, primary_verse: "John 3:16" }]]]);
    const positions = placement
      .computeDotPositions(grouped, { periodOrder: ["P1"] })
      .get("P1");

    assert.equal(positions.length, 1);
    assert.equal(positions[0].yOffset, 0);
    assert.equal(positions[0].xFan, 0);
  });

  test("one book in a period forms a column that grows up from the spine", () => {
    const grouped = new Map([
      [
        "P1",
        [
          { id: 1, primary_verse: "John 3:16" },
          { id: 2, primary_verse: "John 1:1" },
        ],
      ],
    ]);
    const positions = placement
      .computeDotPositions(grouped, { periodOrder: ["P1"] })
      .get("P1");

    assert.deepEqual(
      positions.map((position) => [position.event.id, position.yOffset]),
      [
        [2, 0],
        [1, -PITCH],
      ],
    );
  });

  test("two book groups put the largest above and the other 24 px below it", () => {
    const grouped = new Map([
      [
        "P1",
        [
          { id: 1, primary_verse: "John 3:16" },
          { id: 2, primary_verse: "John 1:1" },
          { id: 3, primary_verse: "John 2:1" },
          { id: 4, primary_verse: "Matthew 5:3" },
          { id: 5, primary_verse: "Matthew 4:1" },
        ],
      ],
    ]);
    const positions = placement
      .computeDotPositions(grouped, { periodOrder: ["P1"] })
      .get("P1");

    assert.deepEqual(
      positions.map((position) => position.yOffset),
      [0, -PITCH, -2 * PITCH, BOOK_GAP, BOOK_GAP + PITCH],
    );
  });

  test("a column that passes 132 px from the spine shifts until it fits", () => {
    const books = [
      "Matthew",
      "Mark",
      "Luke",
      "John",
      "Acts",
      "Romans",
      "Genesis",
      "Exodus",
      "Leviticus",
      "Numbers",
    ];
    const grouped = new Map([
      [
        "P1",
        books.map((book, index) => ({
          id: index + 1,
          primary_verse: `${book} 1:1`,
        })),
      ],
    ]);
    const positions = placement
      .computeDotPositions(grouped, { periodOrder: ["P1"] })
      .get("P1");
    const offsetsList = positions.map((position) => position.yOffset);

    assert.equal(positions.length, 10);
    assert.ok(Math.max(...offsetsList) <= SPINE_LIMIT + 1e-9);
    assert.ok(Math.min(...offsetsList) >= -SPINE_LIMIT - 1e-9);
    assert.ok(Math.abs(Math.max(...offsetsList) - SPINE_LIMIT) < 1e-9);
    for (let i = 1; i < offsetsList.length; i++) {
      assert.ok(Math.abs(offsetsList[i] - offsetsList[i - 1] - BOOK_GAP) < 1e-9);
    }
  });

  test("a dense period keeps its columns", () => {
    const grouped = new Map([
      [
        "P1",
        Array.from({ length: 11 }, (_, index) => ({
          id: index + 1,
          primary_verse: "John 1:1",
        })),
      ],
    ]);
    const positions = placement
      .computeDotPositions(grouped, { periodOrder: ["P1"] })
      .get("P1");

    assert.equal(positions.length, 11);
    assert.deepEqual(positions[0], { event: grouped.get("P1")[0], yOffset: -72, xFan: -20 });
    assert.deepEqual(positions[10], { event: grouped.get("P1")[10], yOffset: -72, xFan: 20 });
  });
});
