// Smoke tests for assets/js/resources.js. The key list is read as text because
// the module does not export it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildRenderPlan, groupIntoSections, resourceVerseHTML, rowsByBook } from "../assets/js/resources.js";

test("manuscripts is no longer a generic list key and the other 16 remain", () => {
  const source = readFileSync(
    new URL("../assets/js/resources.js", import.meta.url),
    "utf8",
  );
  const keysBlock = source.match(/const VALID_LIST_KEYS = \[([\s\S]*?)\];/)[1];
  const keys = [...keysBlock.matchAll(/"([^"]+)"/g)].map((match) => match[1]);
  assert.equal(keys.length, 16);
  assert.ok(!keys.includes("manuscripts"));
  assert.ok(keys.includes("parables"));
  assert.ok(keys.includes("sources"));
  assert.ok(!source.includes('manuscripts: "Manuscripts"'));
});

test("the generic renderer still numbers items under their subheading", () => {
  const plan = buildRenderPlan([
    { item_type: "subheading", resource_title: "Group" },
    { item_type: "item", resource_title: "One" },
    { item_type: "item", resource_title: "Two" },
  ]);
  assert.deepEqual(
    plan.filter((entry) => entry.type === "item").map((entry) => entry.ordinal),
    [1, 2],
  );
});

const prediction = {
  primary_verse: "Micah 5:2-5",
  secondary_verse: "Matthew 2:6",
};

test("OT predictions links the primary verse to the secondary verse with an arrow", () => {
  const verses = resourceVerseHTML(prediction, "ot-predictions");
  assert.ok(verses.includes("resource-verse-arrow"));
  assert.ok(verses.includes('aria-hidden="true"'));
  assert.ok(verses.includes(">→</span"));
  assert.ok(verses.includes('class="sr-only"> to </span>'));
  assert.ok(verses.indexOf("Micah 5:2-5") < verses.indexOf("Matthew 2:6"));
});

test("another list shows only the primary verse", () => {
  const verses = resourceVerseHTML(prediction, "people");
  assert.ok(verses.includes("Micah 5:2-5"));
  assert.ok(!verses.includes("Matthew 2:6"));
  assert.ok(!verses.includes("resource-verse-arrow"));
});

test("no primary verse means no verse links, arrow or secondary verse", () => {
  assert.equal(resourceVerseHTML({ secondary_verse: "Matthew 2:6" }, "ot-predictions"), "");
});

test("a primary verse alone on the OT predictions list has no arrow", () => {
  const verses = resourceVerseHTML({ primary_verse: "Micah 5:2-5" }, "ot-predictions");
  assert.ok(verses.includes("Micah 5:2-5"));
  assert.ok(!verses.includes("resource-verse-arrow"));
});

test("rowsByBook puts books in Bible order and rows with no verse last", () => {
  const rows = rowsByBook([
    { item_type: "subheading", resource_title: "Stored" },
    { item_type: "item", resource_title: "Cross", primary_verse: "John 19:17" },
    { item_type: "item", resource_title: "Lamp" },
    { item_type: "item", resource_title: "Star", primary_verse: "Matthew 2:2" },
  ]);
  assert.deepEqual(
    groupIntoSections(rows).map((section) => [section.heading.resource_title, section.items.map((i) => i.resource_title)]),
    [["Matthew", ["Star"]], ["John", ["Cross"]], ["No Bible reference", ["Lamp"]]],
  );
});
