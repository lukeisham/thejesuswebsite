// Text checks for the rows of setup/ARCHITECTURE/witnesses.md section 4 (TEST-10).

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/witnesses.md";
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");

function must(file, pattern, row) {
  assert.match(read(file), pattern, `${file}. Rule: ${GUIDE}, row ${row}.`);
}

const MODEL = "api/models/witness.model.js";
const PAGE = "frontend/assets/js/witness-detail.js";
const TEMPLATE = "frontend/resources/witnesses/[slug].html";

const missingIds = (script, html) =>
  [...new Set([...script.matchAll(/byId\("([\w-]+)"\)/g)].map((m) => m[1]))].filter((id) => !html.includes(`id="${id}"`));

describe(`${GUIDE} cross-module behaviour`, () => {
  test("row 1: publish.js writes published_draft through the witness model", () => {
    must("api/routes/publish.js", /witnesses: witnessModel/, 1);
    must(MODEL, /WRITABLE_COLUMNS = \[[^\]]*"published_draft"/, 1);
  });

  test("row 2: each public read filters on published_draft", () => {
    const source = read(MODEL);
    for (const name of ["getAllPublished", "getBySlug"]) {
      const body = source.slice(source.indexOf(`function ${name}(`)).split("\n}\n")[0];
      assert.match(body, /published_draft = 1/, `${MODEL} ${name}. Rule: ${GUIDE}, row 2.`);
    }
  });

  test("row 3: the witness lists are derived from the witness records", () => {
    const file = "api/models/resource.model.js";
    must(file, /DERIVED_LIST_KEYS = \[[^\]]*'internal-witnesses', 'external-witnesses'/, 3);
    must(file, /'\/resources\/witnesses\/' \|\| w\.slug/, 3);
  });

  test("row 4: the template holds every id the script looks up", () => {
    const script = read(PAGE);
    assert.ok(script.includes('byId("witness-facts")'), "the scan finds the ids");
    assert.deepEqual(missingIds(script, read(TEMPLATE)), [], `${TEMPLATE}. Rule: ${GUIDE}, row 4.`);
  });

  test("row 4: a missing id is reported", () => {
    assert.deepEqual(missingIds('byId("gone")', "<p></p>"), ["gone"]);
  });

  test("row 5: the three files hold the same types", () => {
    must("database/schema.sql", /witness_type\s[^\n]*(\n\s*)?CHECK\s*\(witness_type IN \('internal', ?'external'\)\)/, 5);
    must(MODEL, /CODE_PREFIXES = \{ internal: "IW", external: "EW" \}/, 5);
    must("admin/assets/js/admin-witness-form.js", /value: "internal"[\s\S]*value: "external"/, 5);
  });

  test("row 6: the page shows the credit and the list thumbnail links to it", () => {
    must(PAGE, /renderCredit\(byId\("witness-credit"\), witness\.image_credit\)/, 6);
    must("frontend/assets/js/resources.js", /class="resource-thumbnail" href="\$\{href\}"/, 6);
  });

  test("row 7: only create() sets the code, and the route refuses one", () => {
    assert.equal(read(MODEL).match(/row\.witness_code =/g).length, 1, `${MODEL}. Rule: ${GUIDE}, row 7.`);
    assert.doesNotMatch(read(MODEL).match(/WRITABLE_COLUMNS = \[[^\]]*\]/)[0], /witness_code/);
    must("api/routes/witnesses.js", /\["witness_type", "witness_code"\]\.find/, 7);
  });
});
