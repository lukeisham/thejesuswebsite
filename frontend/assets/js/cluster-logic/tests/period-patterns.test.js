// Period pattern tests — node:test + node:assert.
// Imports the real module. Checks the passage parser, the book groups and a
// staircase run of seven, which returns to step 0.

const { test, describe, before } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { pathToFileURL } = require("url");

let patterns;

before(async () => {
  patterns = await import(pathToFileURL(path.resolve(__dirname, "..", "period-patterns.js")).href);
});

describe("parsePassage", () => {
  test("reads a book, chapter and verse, including a numbered book", () => {
    assert.deepEqual(patterns.parsePassage("John 3:16"), { book: "John", chapter: 3, verse: 16 });
    assert.deepEqual(patterns.parsePassage("1 Samuel 3:4"), {
      book: "1 Samuel",
      chapter: 3,
      verse: 4,
    });
  });

  test("Psalms and Psalm are the same book", () => {
    assert.equal(patterns.parsePassage("Psalms 23:1").book, "Psalm");
    assert.equal(patterns.parsePassage("Psalm 23:1").book, "Psalm");
  });

  test("an empty or unreadable verse gives null", () => {
    assert.equal(patterns.parsePassage(""), null);
    assert.equal(patterns.parsePassage("not a verse"), null);
    assert.equal(patterns.parsePassage(undefined), null);
  });
});

describe("groupByBook", () => {
  test("groups by size then book name, and each group by chapter, verse, id", () => {
    const groups = patterns.groupByBook([
      { id: 1, primary_verse: "John 3:16" },
      { id: 2, primary_verse: "Matthew 5:3" },
      { id: 6, primary_verse: "John 1:1" },
      { id: 7, primary_verse: "John 1:1" },
      { id: 5, primary_verse: "Matthew 4:1" },
      { id: 4, primary_verse: "" },
    ]);

    assert.deepEqual(
      groups.map((group) => group.book),
      ["John", "Matthew", null],
    );
    assert.deepEqual(
      groups[0].events.map((event) => event.id),
      [6, 7, 1],
    );
    assert.deepEqual(
      groups[1].events.map((event) => event.id),
      [5, 2],
    );
  });

  test("a null verse is a group of its own", () => {
    const groups = patterns.groupByBook([
      { id: 1, primary_verse: "" },
      { id: 2, primary_verse: "not a verse" },
    ]);

    assert.equal(groups.length, 2);
    assert.deepEqual(
      groups.map((group) => group.events.map((event) => event.id)),
      [[1], [2]],
    );
  });
});

describe("findRuns", () => {
  test("a run of seven returns to step 0 on the seventh node", () => {
    const periodOrder = ["P1", "P2", "P3", "P4", "P5", "P6", "P7"];
    const grouped = new Map(
      periodOrder.map((period, index) => [
        period,
        [{ id: index + 1, primary_verse: "John 4:1", timeline_era: "Life" }],
      ]),
    );

    const steps = patterns.findRuns(grouped, periodOrder);

    assert.deepEqual(
      periodOrder.map((_, index) => steps.get(index + 1)),
      [0, 1, 2, 3, 4, 5, 0],
    );
  });
});
