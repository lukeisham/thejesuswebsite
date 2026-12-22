// Guide test for setup/ARCHITECTURE/map-labels.md ("Cross-module behaviour", rows 1 to 4).
//
// This file reads source files and the seed as data, and fails when code breaks
// a rule that the guide states. The "is rejected" tests feed each check a broken
// copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { read } = require("./helpers/page-contract");
const { createTestDb } = require("./helpers/db");
const { MAP_VIEWBOXES } = require("../lib/map-geo");
const { MAP_PLACES } = require("../scripts/map-places/map-places");
const { MAP_AREAS } = require("../scripts/map-places/map-areas");

const GUIDE = "setup/ARCHITECTURE/map-labels.md";
const model = read("api/models/resource.model.js");
const table = read("frontend/assets/js/utils/place-table.js");

const sorted = (values) => [...values].sort().join();
const block = (text, pattern) => text.match(pattern)?.[1] ?? "";
const found = (text, pattern) => [...text.matchAll(pattern)].map((m) => m[1]);
const mapKeys = sorted(Object.keys(MAP_VIEWBOXES));

const keysAgree = (modelText, tableText) =>
  sorted(found(block(modelText, /const PLACE_MAP_KEYS = \[([\s\S]*?)\];/), /'([\w-]+)'/g)) === mapKeys &&
  sorted(found(block(tableText, /const MAPS = \[([\s\S]*?)\];/), /key: "([\w-]+)"/g)) === mapKeys;

describe(`${GUIDE} row 1: map keys`, () => {
  test("the model and the public table hold the MAP_VIEWBOXES keys", () => {
    assert.ok(keysAgree(model, table), `The map keys differ. Rule: ${GUIDE}, row 1.`);
  });

  test("a missing map key is rejected", () => {
    assert.ok(!keysAgree(model.replace("'jerusalem'", "'other'"), table));
    assert.ok(!keysAgree(model, table.replace('key: "judea"', 'key: "other"')));
  });
});

const pointOf = ({ lat, lng }) => `${lat},${lng}`;
const registryPoints = new Set([...MAP_PLACES, ...MAP_AREAS].map(pointOf));
const strays = (rows) => rows.filter((row) => !registryPoints.has(pointOf(row))).map((row) => row.popular_name);

describe(`${GUIDE} row 2: seeded points`, () => {
  test("each seeded label has the point of a registry entry", () => {
    const db = createTestDb();
    const rows = db.prepare("SELECT popular_name, lat, lng FROM map_labels").all();
    db.close();
    assert.ok(rows.length > 0, `The seed holds no label. Rule: ${GUIDE}, row 2.`);
    assert.deepEqual(strays(rows), [], `Rule: ${GUIDE}, row 2.`);
  });

  test("a point in no registry is rejected", () => {
    assert.deepEqual(strays([{ popular_name: "x", lat: 0, lng: 0 }]), ["x"]);
  });
});

const LABEL_FILES = ["api/models/map-label.model.js", "api/routes/map-labels.js"];
const needsEvidence = (text) => /require\([^)]*evidence\.model/.test(text);

describe(`${GUIDE} row 3: labels and evidence records`, () => {
  test("no map label file requires the evidence model", () => {
    assert.deepEqual(LABEL_FILES.filter((file) => needsEvidence(read(file))), [], `Rule: ${GUIDE}, row 3.`);
  });

  test("a require of the evidence model is rejected", () => {
    assert.ok(needsEvidence('require("../models/evidence.model")'));
  });
});

// place-table.js builds its ids from the page prefix, so the ids are rebuilt here.
const tableIds = (prefix) =>
  found(table, /getElementById\(([`"][^`")]+[`"])\)/g).map((quoted) => quoted.slice(1, -1).replace("${prefix}", prefix));
const missing = (html, prefix) => tableIds(prefix).filter((id) => !html.includes(`id="${id}"`));

describe(`${GUIDE} row 4: table page ids`, () => {
  for (const prefix of ["places", "map-labels"]) {
    test(`${prefix}.html has every id the table looks up`, () => {
      assert.ok(tableIds(prefix).length > 0, `The scan found no id. Rule: ${GUIDE}, row 4.`);
      assert.deepEqual(missing(read(`frontend/resources/${prefix}.html`), prefix), [], `Rule: ${GUIDE}, row 4.`);
    });
  }

  test("a missing id is rejected", () => {
    const html = read("frontend/resources/places.html").replace('id="places-table-body"', "");
    assert.deepEqual(missing(html, "places"), ["places-table-body"]);
  });
});
