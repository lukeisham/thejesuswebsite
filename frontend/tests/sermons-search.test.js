// Smoke tests for assets/js/sermons-search.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { filterSermons } from "../assets/js/sermons-search.js";

const rows = [
  { resource_title: "One", gospel_category: "sermons", primary_verse: "Matthew 1:1", secondary_verse: "Luke 2:2" },
  { resource_title: "Two", gospel_category: "aphorisms", primary_verse: "Mark 3:3", secondary_verse: null },
  { resource_title: "Three", gospel_category: "discourses", primary_verse: "John 3:1", secondary_verse: null },
];
const titles = (category, book) => filterSermons(rows, { category, book }).map((row) => row.resource_title);

test("the category and either passage narrow the list together", () => {
  assert.deepEqual(titles("sermons", "Luke"), ["One"]);
  assert.deepEqual(titles("aphorisms", ""), ["Two"]);
});

test("no choice means every row, and a clash means none", () => {
  assert.deepEqual(titles("", ""), ["One", "Two", "Three"]);
  assert.deepEqual(titles("discourses", "John"), ["Three"]);
  assert.deepEqual(titles("aphorisms", "Matthew"), []);
});
