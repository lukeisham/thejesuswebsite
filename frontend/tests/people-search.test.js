// Smoke tests for assets/js/people-search.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bookOf, booksIn, filterPeople } from "../assets/js/people-search.js";

const rows = [
  { item_type: "subheading", resource_title: "Group" },
  { item_type: "item", resource_title: "Named one", primary_verse: "Acts 1:23" },
  { item_type: "item", resource_title: "Unnamed two", primary_verse: "Mark 6:3" },
  { item_type: "item", resource_title: "Named three" },
];
const titles = (choice) => filterPeople(rows, choice).map((row) => row.resource_title);

test("named or unnamed and book narrow the people and keep the subheadings", () => {
  assert.deepEqual(titles({ naming: "unnamed", book: "" }), ["Group", "Unnamed two"]);
  assert.deepEqual(titles({ naming: "named", book: "Acts" }), ["Group", "Named one"]);
  assert.deepEqual(titles({ naming: "", book: "" }), rows.map((row) => row.resource_title));
});

test("books come from the primary reference, in Bible order", () => {
  assert.equal(bookOf("1 Corinthians 15:5"), "1 Corinthians");
  assert.equal(bookOf(undefined), "");
  assert.deepEqual(booksIn(rows), ["Mark", "Acts"]);
});
