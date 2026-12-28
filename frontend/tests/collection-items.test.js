// Smoke tests for assets/js/collection-items.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { prophecies } from "../assets/js/collection-items.js";

const row = (resource_title, primary_verse) => ({ item_type: "item", resource_title, primary_verse });

test("a subheading is not counted as a prophecy", () => {
  assert.equal(prophecies([row("Invented", "Micah 1:1"), { item_type: "subheading" }]).length, 1);
});
