// Text checks for the rows of setup/ARCHITECTURE/document-records.md section 4 (TEST-10).

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/document-records.md";
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");

function must(file, pattern, row) {
  assert.match(read(file), pattern, `${file}. Rule: ${GUIDE}, row ${row}.`);
}

const MODEL = "api/models/document-record.model.js";
const KINDS = ["witnesses", "apologetics", "world-events"];
const PAGE = "frontend/assets/js/record-detail.js";
const templateOf = (kind) => `frontend/resources/${kind}/[slug].html`;

const missingIds = (script, html) =>
  [...new Set([...script.matchAll(/byId\("([\w-]+)"\)/g)].map((m) => m[1]))].filter((id) => !html.includes(`id="${id}"`));

describe(`${GUIDE} cross-module behaviour`, () => {
  test("row 10: the public text read keeps the published filter", () => {
    must("api/models/witness-text.model.js", /function getPublished[\s\S]*?w\.published_draft = 1/, 10);
  });

  test("row 11: each side names the same two text kinds", () => {
    must("database/schema.sql", /kind IN \('passage', 'full'\)/, 11);
    must("api/models/witness-text.model.js", /TEXT_KINDS = \["passage", "full"\]/, 11);
    must("admin/assets/js/admin-witness-texts.js", /kind: "passage"[\s\S]*kind: "full"/, 11);
    must("frontend/assets/js/witness-text.js", /KIND_NAMES = \{ passage: [^}]*full: /, 11);
  });

  test("row 12: the route requires a source and a formatting statement", () => {
    must("api/routes/witnesses.js", /TEXT_FIELDS = \["body", "source_note", "format_note"\]/, 12);
  });

  test("row 13: the text page has each id its script looks up", () => {
    const script = read("frontend/assets/js/witness-text.js");
    assert.match(script, /byId\("/, `no id found. Rule: ${GUIDE}, row 13.`);
    assert.deepEqual(missingIds(script, read("frontend/resources/witness-text.html")), [], `Rule: ${GUIDE}, row 13.`);
  });

  test("row 1: publish.js writes published_draft through each record model", () => {
    must("api/routes/publish.js", /witnesses: witnessModel/, 1);
    must("api/routes/publish.js", /apologetics: apologeticModel/, 1);
    must("api/routes/publish.js", /"world-events": worldEventModel/, 1);
    for (const file of ["witness", "apologetic", "world-event"])
      must(`api/models/${file}.model.js`, /WRITABLE_COLUMNS = \[[^\]]*"published_draft"/, 1);
  });

  test("row 2: each public read filters on published_draft", () => {
    const source = read(MODEL);
    for (const name of ["getAllPublished", "getBySlug"]) {
      const body = source.slice(source.indexOf(`function ${name}(`)).split("\n  }\n")[0];
      assert.match(body, /published_draft = 1/, `${MODEL} ${name}. Rule: ${GUIDE}, row 2.`);
    }
  });

  test("row 3: the lists are derived from the records", () => {
    const file = "api/models/resource.model.js";
    must(file, /DERIVED_LIST_KEYS = \[[^\]]*'internal-witnesses', 'external-witnesses', 'apologetics', 'world-events'/, 3);
    must(file, /'\/resources\/witnesses\/' \|\| w\.slug/, 3);
    must(file, /'\/resources\/\$\{type\}\/' \|\| r\.slug/, 3);
  });

  test("row 4: each template holds every id the script looks up", () => {
    const script = read(PAGE);
    assert.ok(script.includes('byId("record-facts")'), "the scan finds the ids");
    for (const kind of KINDS)
      assert.deepEqual(missingIds(script, read(templateOf(kind))), [], `${templateOf(kind)}. Rule: ${GUIDE}, row 4.`);
  });

  test("row 4: a missing id is reported", () => {
    assert.deepEqual(missingIds('byId("gone")', "<p></p>"), ["gone"]);
  });

  test("row 5: the files hold the same types", () => {
    must("database/schema.sql", /witness_type\s[^\n]*(\n\s*)?CHECK\s*\(witness_type IN \('internal', ?'external'\)\)/, 5);
    must("api/models/witness.model.js", /CODE_PREFIXES = \{ internal: "IW", external: "EW" \}/, 5);
    must("admin/assets/js/admin-record-kinds.js", /value: "internal"[\s\S]*value: "external"/, 5);
    must("database/schema.sql", /record_type IN \('apologetics', 'world-events'\)/, 5);
    for (const file of ["api/lib/record-types.js", "admin/assets/js/admin-record-kinds.js", PAGE]) {
      must(file, /apologetics/, 5);
      must(file, /world-events/, 5);
    }
  });

  test("row 6: the page shows the credit and the list thumbnail links to it", () => {
    must(PAGE, /renderCredit\(byId\("record-credit"\), record\.image_credit\)/, 6);
    must("frontend/assets/js/resources.js", /class="resource-thumbnail" href="\$\{href\}"/, 6);
  });

  test("row 7: only create() sets the code, and each route refuses one", () => {
    assert.equal(read(MODEL).match(/row\[codeColumn\] =/g).length, 1, `${MODEL}. Rule: ${GUIDE}, row 7.`);
    for (const file of ["witness", "apologetic", "world-event"])
      assert.doesNotMatch(read(`api/models/${file}.model.js`).match(/WRITABLE_COLUMNS = \[[^\]]*\]/)[0], /"(witness_)?code"/);
    must("api/routes/witnesses.js", /fixedFields: \["witness_type", "witness_code"\]/, 7);
    must("api/routes/apologetics.js", /fixedFields: \["code"\]/, 7);
    must("api/routes/world-events.js", /fixedFields: \["code"\]/, 7);
  });

  test("row 9: the admin offers the kinds the API saves", () => {
    const { IDENTIFIER_KINDS } = require("../lib/record-identifiers");
    const admin = require("../../admin/assets/js/admin-record-kinds.js").IDENTIFIER_KINDS;
    assert.deepEqual(admin.map((k) => [k.value, k.label]), IDENTIFIER_KINDS.map((k) => [k.column, k.label]),
      `admin/assets/js/admin-record-kinds.js. Rule: ${GUIDE}, row 9.`);
  });

  test("row 15: the place and link fields have one name everywhere", () => {
    const places = ["database/schema.sql", "api/models/world-event.model.js", "api/routes/world-events.js",
      "admin/assets/js/admin-record-kinds.js", PAGE];
    for (const file of places)
      for (const field of ["map_lat", "map_lng", "map_radius_km", "encyclopedia_url"])
        must(file, new RegExp(`\\b${field}\\b`), 15);
  });

  test("row 16: the categories are one set in the schema, API, admin and list", () => {
    const admin = require("../../admin/assets/js/admin-record-kinds.js").RECORD_KINDS["world-events"].fields
      .find((field) => field.name === "category").options.slice(1).map((option) => option.value);
    const quoted = (values, mark) => values.map((value) => `${mark}${value}${mark}`).join(", ");
    for (const file of ["database/schema.sql", "database/migrations/175_add_world_event_category.sql"])
      must(file, new RegExp(`category IN \\(${quoted(admin, "'")}\\)`), 16);
    must("api/routes/world-events.js", new RegExp(`CATEGORIES = \\[${quoted(admin, '"')}\\]`), 16);
    for (const value of admin) must("frontend/assets/js/list-search.js", new RegExp(`\\["${value}", "`), 16);
  });

  test("row 8: a save checks that the ISBN is on one record only", () => {
    must("api/models/apologetic.model.js", /isbnKey\(other\) === isbnKey\(own\)/, 8);
    must("api/models/apologetic.model.js", /check: checkOneRecordToABook/, 8);
  });
});
