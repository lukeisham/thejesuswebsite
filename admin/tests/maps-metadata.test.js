// Smoke tests for admin-maps/maps-metadata.js, run with the real maps-regions.js.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const source = (name) => fs.readFileSync(path.join(__dirname, "..", "assets", "js", "admin-maps", name), "utf8");

async function setUp() {
  const selector = {
    options: [],
    set innerHTML(_) { this.options = []; },
    appendChild(option) { this.options.push(option); },
  };
  const elements = {
    "map-selector": selector,
    "map-details-name": { value: "", focus() {} },
    "map-details-description": { value: "" },
    "map-details-error": { textContent: "" },
  };
  const puts = [];
  const sandbox = {
    window: {},
    console,
    document: { getElementById: (id) => elements[id] ?? null, createElement: () => ({}) },
    Admin: {
      api: {
        get: async () => [{ id: 4, map_key: "galilee", map_name: "Galilee", pin_count: 2 }],
        // The server's reply to PUT /maps/:id carries no pin_count.
        put: async (url, body) => {
          puts.push(url);
          return { id: 4, map_key: "galilee", ...body };
        },
      },
    },
  };
  // Separate contexts, as each module declares its own top-level names.
  for (const name of ["maps-regions.js", "maps-metadata.js"]) {
    vm.runInNewContext(source(name), { ...sandbox });
  }
  await sandbox.window.AdminMapsRegions.loadMaps();
  const metadata = sandbox.window.AdminMapsMetadata;
  metadata.loadMap(sandbox.window.AdminMapsRegions.getMaps()[0]);
  return { metadata, elements, selector, puts, regions: sandbox.window.AdminMapsRegions };
}

test("each save shows the new name and keeps the pin count", async () => {
  const { metadata, elements, selector, regions } = await setUp();
  for (const name of ["Lower Galilee", "Upper Galilee"]) {
    elements["map-details-name"].value = name;
    await metadata.onSave();
    assert.equal(selector.options[0].textContent, name + " (2 pins)");
    assert.equal(regions.getMaps()[0].map_name, name);
  }
});

test("an empty name is refused without a request", async () => {
  const { metadata, elements, puts } = await setUp();
  elements["map-details-name"].value = "  ";
  await metadata.onSave();
  assert.equal(elements["map-details-error"].textContent, "Map name cannot be empty.");
  assert.equal(puts.length, 0);
});
