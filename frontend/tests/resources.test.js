import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildRenderPlan, esvPassageUrl } from "../assets/js/resources.js";

test("a verse links to its passage page on esv.org", () => {
  assert.equal(esvPassageUrl("Psalm 40:6-8"), "https://www.esv.org/Psalm+40:6-8/");
});

test("stray spaces in a stored reference do not reach the address", () => {
  assert.equal(esvPassageUrl(" 1  Samuel 2:1 "), "https://www.esv.org/1+Samuel+2:1/");
});

test("manuscripts is no longer a generic list key and the other 15 remain", () => {
  const source = readFileSync(
    new URL("../assets/js/resources.js", import.meta.url),
    "utf8",
  );
  const keysBlock = source.match(/const VALID_LIST_KEYS = \[([\s\S]*?)\];/)[1];
  const keys = [...keysBlock.matchAll(/"([^"]+)"/g)].map((match) => match[1]);
  assert.equal(keys.length, 15);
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
