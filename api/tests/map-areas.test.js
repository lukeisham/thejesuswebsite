// Smoke tests for api/scripts/map-places/map-areas.js.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { MAP_AREAS } = require("../scripts/map-places/map-areas");
const { isInBounds } = require("../lib/map-geo");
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

test("every area is written in the art of each map it lists", () => {
  const text = {};
  for (const area of MAP_AREAS) {
    assert.ok(area.maps.length > 0, `${area.name} lists no map`);
    for (const mapKey of area.maps) {
      text[mapKey] ??= artText(mapKey);
      const names = [area.name, ...(area.also ?? [])].map((name) => name.toLowerCase());
      assert.ok(names.some((name) => text[mapKey].includes(name)), `${area.name} is not on the ${mapKey} map`);
    }
  }
});

test("every area has a Pleiades page and how sure the match is, or says why it has none", () => {
  for (const area of MAP_AREAS) {
    if (area.pleiades === null) {
      assert.ok(area.pleiadesNote, `${area.name} has no Pleiades entry and no note saying why`);
    } else {
      assert.match(area.pleiades, /^https:\/\/pleiades\.stoa\.org\/places\/\d+$/, `${area.name}: not a Pleiades place page`);
      assert.ok(["sure", "likely", "doubtful"].includes(area.pleiadesMatch), `${area.name} does not say how sure its match is`);
    }
  }
});

// Features that run past a map's edge, or whose only published point does, so
// the map names them without holding their centre.
const LEAVES_A_MAP = [
  "MEDITERRANEAN SEA", "ATLANTIC OCEAN", "RED SEA", "Jabbok", "Nilus", "PEREA", "NABATAEA",
  "SYRIA", "EGYPT", "BRITANNIA", "GERMANIA", "PARTHIAN EMPIRE", "ARABIA",
];

test("every area has a sourced point inside each map that names it", () => {
  for (const area of MAP_AREAS) {
    assert.ok(Number.isFinite(area.lat) && Number.isFinite(area.lng) && area.source, `${area.name} has no sourced point`);
    assert.ok(["sure", "likely", "doubtful"].includes(area.positionCertainty), `${area.name} does not say how sure its point is`);
    const outside = area.maps.filter((mapKey) => !isInBounds(mapKey, area.lat, area.lng));
    assert.equal(outside.length > 0, LEAVES_A_MAP.includes(area.name), `${area.name}: outside ${outside.join(", ") || "no map"}`);
  }
});
