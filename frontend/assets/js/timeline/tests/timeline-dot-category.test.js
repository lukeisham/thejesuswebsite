// Timeline dot category tests — node:test + node:assert.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { pathToFileURL } = require("url");

const MODULE = pathToFileURL(path.resolve(__dirname, "..", "timeline-dot-category.js")).href;

describe("timeline-dot-category", () => {
  test("names one class for each shape group", async () => {
    const { dotCategoryClass } = await import(MODULE);
    assert.equal(dotCategoryClass("events"), "dot-cat--event");
    assert.equal(dotCategoryClass("miracles"), "dot-cat--miracle");
    for (const category of ["parables", "sermons", "aphorisms", "discourses"]) {
      assert.equal(dotCategoryClass(category), "dot-cat--teaching", category);
    }
    assert.equal(dotCategoryClass("people"), "dot-cat--person");
    assert.equal(dotCategoryClass("places"), "dot-cat--place");
    assert.equal(dotCategoryClass("objects"), "dot-cat--object");
  });

  test("leaves a plain circle for the rest and for no category", async () => {
    const { dotCategoryClass } = await import(MODULE);
    for (const category of ["theme", "ot-predictions", "spiritual-entities", "", null, undefined, "toString"]) {
      assert.equal(dotCategoryClass(category), "", String(category));
    }
  });
});
