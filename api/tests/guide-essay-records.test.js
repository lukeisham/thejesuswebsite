// Guide test for setup/ARCHITECTURE/essay-records.md ("Cross-module behaviour", rows 1 to 3).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. The "is rejected" tests feed
// each check a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { read } = require("./helpers/page-contract");
const validator = require("../lib/journal-field-validation");

const GUIDE = "setup/ARCHITECTURE/essay-records.md";
const EDIT_PAGES = [
  "admin/essays/edit-[id].html",
  "admin/debate/edit-[id].html",
  "admin/historiography/edit-[id].html",
];
const TYPES = [
  { route: "essays", model: "essay", spec: "ESSAY_COLUMNS", strength: false },
  { route: "responses", model: "response", spec: "RESPONSE_COLUMNS", strength: true },
  { route: "historiography", model: "historiography", spec: "HISTORIOGRAPHY_COLUMNS", strength: false },
];

// ── Row 1 ────────────────────────────────────────────────────────────────────

const abstractLimit = (html) => Number(html.match(/id: "[a-z]+-abstract"[\s\S]*?maxLength: (\d+)/)?.[1]);
const panelLimit = (script, name) => Number(script.match(new RegExp(`var ${name} = (\\d+);`))?.[1]);

describe(`${GUIDE} row 1: admin limits equal the API limits`, () => {
  const panel = read("admin/assets/js/admin-footnotes-panel.js");

  for (const page of EDIT_PAGES) {
    test(`${page} limits the abstract as the API does`, () => {
      assert.equal(abstractLimit(read(page)), validator.ABSTRACT_MAX_LENGTH, `${page} abstract limit differs. Rule: ${GUIDE}, row 1.`);
    });
  }

  test("the footnote panel limits equal the API limits", () => {
    assert.equal(panelLimit(panel, "MAX_LENGTH"), validator.FOOTNOTE_MAX_LENGTH, `Footnote length differs. Rule: ${GUIDE}, row 1.`);
    assert.equal(panelLimit(panel, "MAX_COUNT"), validator.FOOTNOTE_MAX_COUNT, `Footnote count differs. Rule: ${GUIDE}, row 1.`);
  });

  test("a changed or missing limit is rejected", () => {
    const changed = read(EDIT_PAGES[0]).replace(`maxLength: ${validator.ABSTRACT_MAX_LENGTH}`, "maxLength: 9");
    assert.notEqual(abstractLimit(changed), validator.ABSTRACT_MAX_LENGTH);
    assert.notEqual(panelLimit(panel.replace("var MAX_COUNT", "var OTHER"), "MAX_COUNT"), validator.FOOTNOTE_MAX_COUNT);
  });
});

// ── Row 2 ────────────────────────────────────────────────────────────────────

/** Row 2: both write routes pass the spec and the strength switch of their type. */
function validatesBothWrites(source, { spec, strength }) {
  const calls = [...source.matchAll(/validateJournalFields\(req\.body, \{([^}]*)\}\)/g)].map((m) => m[1]);
  return calls.length === 2 && calls.every((c) => c.includes(`columns: ${spec}`) && c.includes(`allowStrength: ${strength}`));
}

describe(`${GUIDE} row 2: write routes check the body`, () => {
  for (const type of TYPES) {
    const source = read(`api/routes/${type.route}.js`);

    test(`${type.route}.js checks POST and PUT`, () => {
      assert.ok(validatesBothWrites(source, type), `api/routes/${type.route}.js skips a body check. Rule: ${GUIDE}, row 2.`);
    });

    test(`${type.route}.js with one check removed is rejected`, () => {
      assert.ok(!validatesBothWrites(source.replace("validateJournalFields(req.body", "skip(req.body"), type));
    });
  }
});

// ── Row 3 ────────────────────────────────────────────────────────────────────

// Each of these has its own check in the validator, so no column spec names it.
const OWN_CHECK = ["slug", "abstract", "strength"];

const writableColumns = (model) =>
  [...(model.match(/const WRITABLE_COLUMNS = \[([\s\S]*?)\];/)?.[1] ?? "").matchAll(/"(\w+)"/g)].map((m) => m[1]);

const uncheckedColumns = (model, spec) =>
  writableColumns(model).filter((column) => !OWN_CHECK.includes(column) && !Object.hasOwn(spec, column));

describe(`${GUIDE} row 3: each writable column has a type check`, () => {
  for (const type of TYPES) {
    const model = read(`api/models/${type.model}.model.js`);

    test(`${type.spec} covers ${type.model}.model.js`, () => {
      assert.ok(writableColumns(model).length > 0, `No WRITABLE_COLUMNS found in ${type.model}.model.js.`);
      assert.deepEqual(uncheckedColumns(model, validator[type.spec]), [], `A column has no type check. Rule: ${GUIDE}, row 3.`);
    });

    test(`${type.spec} without one column is rejected`, () => {
      const { published_draft, ...short } = validator[type.spec];
      assert.deepEqual(uncheckedColumns(model, short), ["published_draft"]);
    });
  }
});

const FOOTNOTE_TABLES = ["essay_footnotes", "response_footnotes", "historiography_footnotes"];

describe(`setup/ARCHITECTURE/essay-records.md the footnote tables exist everywhere they must`, () => {
  for (const table of FOOTNOTE_TABLES) {
    test(`${table} is in schema.sql and CHILD_TABLES`, () => {
      assert.ok(
        new RegExp(`CREATE TABLE ${table} \\(`).test(read("database/schema.sql")),
        `setup/ARCHITECTURE/essay-records.md: database/schema.sql has no CREATE TABLE ${table}.`,
      );
      assert.ok(
        read("api/models/relations/child-rows.js").includes(`'${table}'`),
        `setup/ARCHITECTURE/essay-records.md: ${table} is missing from CHILD_TABLES in api/models/relations/child-rows.js.`,
      );
    });
  }
});

// ── Pictures guide rows (plan §2.10) ─────────────────────────────────────────
{
  const fsPic = require("fs");
  const pathPic = require("path");
  const rootPic = pathPic.resolve(__dirname, "..", "..");
  const GUIDE_PIC = "setup/ARCHITECTURE/essay-records.md";
  const FILES_PIC = {"model": "api/models/essay.model.js", "journal": "api/lib/journal-field-validation.js", "guide": "setup/ARCHITECTURE/essay-records.md"};
  const readPic = (rel) => fsPic.readFileSync(pathPic.join(rootPic, rel), "utf8");
  const textsPic = () => Object.fromEntries(
    Object.entries(FILES_PIC).map(([key, rel]) => [key, readPic(rel)]));
  const holdsPic = (t) => (t.model.includes("essay_thumbnail") && t.model.includes("essay_thumbnail_alt") &&
    t.model.includes("essay_thumbnail_thumb_path") && t.journal.includes("essay_thumbnail:") &&
    t.journal.includes("essay_thumbnail_alt:") && t.guide.includes("exposed to Pictures for the usage scan"));
  describe(`${GUIDE_PIC} row 8: essay thumbnail in model, journal spec and list read`, () => {
    test("the scan finds the named files and the rule holds", () => {
      const t = textsPic();
      for (const [key, rel] of Object.entries(FILES_PIC)) {
        assert.ok(t[key].length > 0, `${rel}:1 is empty. Rule: ${GUIDE_PIC}, row 8: essay thumbnail in model, journal spec and list read.`);
      }
      assert.ok(holdsPic(t),
        `${Object.values(FILES_PIC)[0]}:1 breaks the rule. Rule: ${GUIDE_PIC}, row 8: essay thumbnail in model, journal spec and list read.`);
    });
    test("a broken copy is rejected", () => {
      const t = textsPic();
      for (const [key, from, to] of [["journal", "essay_thumbnail:", "essay_thumb:"]]) {
        assert.ok(t[key].includes(from),
          `${FILES_PIC[key]}:1 lacks "${from}", so the fail-proof cannot run. Rule: ${GUIDE_PIC}, row 8: essay thumbnail in model, journal spec and list read.`);
        assert.ok(!holdsPic({ ...t, [key]: t[key].replaceAll(from, to) }),
          `The check accepted a broken ${FILES_PIC[key]}. Rule: ${GUIDE_PIC}, row 8: essay thumbnail in model, journal spec and list read.`);
      }
    });
  });
}
