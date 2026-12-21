// Smoke tests for api/scripts/map-places/map-labels.js.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { MAP_LABELS } = require("../scripts/map-places/map-labels");
const { MAPS_DIR, currentFurniture } = require("../scripts/map-furniture/build-map-furniture");

const ENTITIES = { "&amp;": "&", "&#39;": "'", "&apos;": "'", "&quot;": '"' };

function artText(mapKey) {
  const svg = fs.readFileSync(path.join(MAPS_DIR, `${mapKey}.svg`), "utf8");
  const art = svg.replace(currentFurniture(svg) ?? "", "");
  return [...art.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)]
    .map((match) => match[1].replace(/<[^>]+>/g, " ").replace(/&[#a-z0-9]+;/g, (entity) => ENTITIES[entity] ?? entity))
    .join(" ")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

test("every label is written in the art of each map it lists", () => {
  const text = {};
  for (const label of MAP_LABELS) {
    assert.ok(label.maps.length > 0, `${label.name} lists no map`);
    for (const mapKey of label.maps) {
      text[mapKey] ??= artText(mapKey);
      const names = [label.name, ...(label.also ?? [])].map((name) => name.toLowerCase());
      assert.ok(names.some((name) => text[mapKey].includes(name)), `${label.name} is not on the ${mapKey} map`);
    }
  }
});

test("every label has a Pleiades page and how sure the match is, or says why it has none", () => {
  for (const label of MAP_LABELS) {
    if (label.pleiades === null) {
      assert.ok(label.pleiadesNote, `${label.name} has no Pleiades entry and no note saying why`);
    } else {
      assert.match(label.pleiades, /^https:\/\/pleiades\.stoa\.org\/places\/\d+$/, `${label.name}: not a Pleiades place page`);
      assert.ok(["sure", "likely", "doubtful"].includes(label.pleiadesMatch), `${label.name} does not say how sure its match is`);
    }
  }
});
