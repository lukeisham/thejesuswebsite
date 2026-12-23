// Smoke tests for assets/js/parables-search.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { filterParables } from "../assets/js/parables-search.js";

const rows = [
  { resource_title: "One", primary_verse: "Matthew 1:1", secondary_verse: "Mark 2:2" },
  { resource_title: "Two", primary_verse: "Luke 3:3", secondary_verse: null },
];
const titles = (book) => filterParables(rows, book).map((row) => row.resource_title);

test("a parable is found by its first passage or its parallel", () => {
  assert.deepEqual(titles("Matthew"), ["One"]);
  assert.deepEqual(titles("Mark"), ["One"]);
});

test("no book means every parable, and an untold book means none", () => {
  assert.deepEqual(titles(""), ["One", "Two"]);
  assert.deepEqual(titles("John"), []);
});
