// Smoke tests for assets/js/list-search.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { filterList, sectionsIn, centuryOf, centuryLabel } from "../assets/js/list-search.js";

const rows = [
  { resource_title: "One", primary_verse: "Isaiah 7:14", secondary_verse: "Matthew 1:23", date_from: -50, author: "Ann" },
  { resource_title: "Two", resource_description: "A lamp", primary_verse: "Micah 5:2", secondary_verse: "Luke 2:4", date_from: 120 },
];
const titles = (choice) => filterList(rows, choice).map((row) => row.resource_title);

test("each choice narrows the list, and they apply together", () => {
  assert.deepEqual(titles({ book: "Isaiah", fulfilled: "Matthew" }), ["One"]);
  assert.deepEqual(titles({ word: " LAMP " }), ["Two"]);
  assert.deepEqual(titles({ century: "-1", author: "Ann" }), ["One"]);
});

test("no choice means every row, and a clash means none", () => {
  assert.deepEqual(titles({}), ["One", "Two"]);
  assert.deepEqual(titles({ book: "Isaiah", word: "lamp" }), []);
});

test("a sub-section keeps only the rows under its subheading", () => {
  const sectioned = [
    { item_type: "subheading", resource_title: "Early" },
    { resource_title: "Birth" },
    { item_type: "subheading", resource_title: "Empty" },
    { item_type: "subheading", resource_title: "Late" },
    { resource_title: "Trial" },
  ];
  assert.deepEqual(sectionsIn(sectioned), ["Early", "Late"]);
  const kept = filterList(sectioned, { section: "Late" }).filter((row) => row.item_type !== "subheading");
  assert.deepEqual(kept.map((row) => row.resource_title), ["Trial"]);
});

test("centuries count BC backwards and leave undated rows out", () => {
  assert.equal(centuryOf(-50), -1);
  assert.equal(centuryOf(101), 2);
  assert.equal(centuryOf(null), 0);
  assert.equal(centuryLabel(-1), "the 1st century BC");
  assert.equal(centuryLabel(2), "the 2nd century");
});

test("filterList limits world events to one region", () => {
  const rows = [
    { item_type: "item", resource_title: "Fire", location: "Rome" },
    { item_type: "item", resource_title: "Quake", location: "Judea" },
  ];
  assert.deepEqual(filterList(rows, { region: "Judea" }).map((row) => row.resource_title), ["Quake"]);
});

test("filterList limits world events to one category", () => {
  const rows = [
    { item_type: "item", resource_title: "Siege", category: "war" },
    { item_type: "item", resource_title: "Untagged", category: null },
  ];
  assert.deepEqual(filterList(rows, { category: "war" }).map((row) => row.resource_title), ["Siege"]);
  assert.equal(filterList(rows, { category: "" }).length, 2);
});
