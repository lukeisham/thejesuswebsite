// Verse span tests — node:test + node:assert.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { pathToFileURL } = require("url");

const MODULE = pathToFileURL(path.resolve(__dirname, "..", "verse-spans.js")).href;

describe("verse-spans", () => {
  test("reads a range, a list and a whole chapter", async () => {
    const { verseSpans } = await import(MODULE);
    assert.deepEqual(verseSpans("1 Corinthians 15:5-7, 9"), [
      { book: "1 Corinthians", from: 15005, to: 15007 },
      { book: "1 Corinthians", from: 15009, to: 15009 },
    ]);
    assert.deepEqual(verseSpans("Matthew 5-7"), [{ book: "Matthew", from: 5000, to: 7999 }]);
    assert.deepEqual(verseSpans("Luke 9:51-10:2"), [{ book: "Luke", from: 9051, to: 10002 }]);
  });

  test("gives nothing for an empty or unreadable reference", async () => {
    const { verseSpans } = await import(MODULE);
    assert.deepEqual(verseSpans(null), []);
    assert.deepEqual(verseSpans("the sea"), []);
  });
});
