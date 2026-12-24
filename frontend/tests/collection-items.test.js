// Smoke tests for assets/js/collection-items.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { namedContemporaries, prophecies } from "../assets/js/collection-items.js";

const row = (resource_title, primary_verse, resource_url = "/evidence/invented") => ({
  item_type: "item",
  resource_title,
  primary_verse,
  resource_url,
});

test("a subheading is not counted as a prophecy", () => {
  assert.equal(prophecies([row("Invented", "Micah 1:1"), { item_type: "subheading" }]).length, 1);
});

test("only contemporaries of Jesus named in a Gospel are counted", () => {
  const kept = namedContemporaries([
    row("Invented Mark", "Mark 1:1"),
    row("Unnamed invented man", "Mark 1:1"),
    row("Invented Acts", "Acts 1:1"),
    row("The Logos", "John 1:1-2", "/evidence/the-logos"),
    { item_type: "subheading", resource_title: "Invented heading" },
  ]);
  assert.deepEqual(kept.map((person) => person.resource_title), ["Invented Mark"]);
});
