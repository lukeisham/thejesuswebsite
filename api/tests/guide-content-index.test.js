// Guide test for setup/ARCHITECTURE/content-index.md ("Cross-module behaviour", rows 1 to 3).
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each check is a pure function
// of the file texts, so the "each scan can fail" block can feed it a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { read } = require("./helpers/page-contract");
const { createTestDb } = require("./helpers/db");

const GUIDE = "setup/ARCHITECTURE/content-index.md";
const MODEL = "api/models/content.model.js";
const DASHBOARD = "admin/assets/js/dashboard.js";

/** The entries of CONTENT_ENTITIES, read as text so that no real database opens. */
function entities(modelText) {
  const list = modelText.match(/const CONTENT_ENTITIES = \[([\s\S]*?)\n\];/)?.[1] ?? "";
  return list.split("\n").filter((line) => line.includes("type:")).map((line) => ({
    type: line.match(/type: '([\w-]+)'/)[1],
    table: line.match(/table: '(\w+)'/)[1],
    columns: [
      line.match(/title: '(\w+)'/)[1],
      "id",
      "published_draft",
      ...(line.includes("hasSlug: true") ? ["slug"] : []),
      ...(line.includes("hasUpdated: true") ? ["updated_at"] : []),
      ...(line.includes("hasListKey: true") ? ["list_key"] : []),
    ],
  }));
}

/** Row 3: true when the list leaves out copies and the trigger keeps them equal. */
function hidesOnlySyncedCopies(modelText, schemaText) {
  const resources = modelText.split("\n").find((line) => line.includes("type: 'resources'")) ?? "";
  const trigger = schemaText.match(/CREATE TRIGGER resources_evidence_sync[\s\S]*?\nEND;/)?.[0] ?? "";
  return (
    resources.includes("filter: 'evidence_id IS NULL'") &&
    ["resource_title = NEW.title", "published_draft = NEW.published_draft"].every((set) => trigger.includes(set))
  );
}

/** Row 1: the types that the dashboard cannot name or open. */
function unknownTypes(list, dashboardText) {
  const labels = dashboardText.match(/var TYPE_LABELS = \{([\s\S]*?)\n\};/)?.[1] ?? "";
  return list
    .map((e) => e.type)
    .filter((type) => !new RegExp(`^\\s+"?${type}"?:`, "m").test(labels) || !dashboardText.includes(`case "${type}":`));
}

/** Row 2: the named columns that the schema does not have. */
function missingColumns(list, db) {
  return list.flatMap(({ table, columns }) => {
    const real = db.prepare("SELECT name FROM pragma_table_info(?)").all(table).map((c) => c.name);
    return columns.filter((c) => !real.includes(c)).map((c) => `${table}.${c}`);
  });
}

describe(`${GUIDE} cross-module behaviour`, () => {
  const list = entities(read(MODEL));

  test("row 1: the dashboard names and opens each type", () => {
    assert.ok(list.length > 0, `${MODEL} lists no content entity.`);
    assert.deepEqual(unknownTypes(list, read(DASHBOARD)), [], `${DASHBOARD} lacks a label or a link case. Rule: ${GUIDE}, row 1.`);
  });

  test("row 2: the schema has each named column", () => {
    assert.deepEqual(missingColumns(list, createTestDb()), [], `database/schema.sql lacks these columns. Rule: ${GUIDE}, row 2.`);
  });
});

describe(`${GUIDE} each scan can fail`, () => {
  test("row 1: a type with no link case is reported", () => {
    const altered = read(DASHBOARD).replace('case "essays":', "");
    assert.deepEqual(unknownTypes(entities(read(MODEL)), altered), ["essays"]);
  });

  test("row 2: a renamed column is reported", () => {
    assert.deepEqual(missingColumns([{ table: "evidence", columns: ["title", "headline"] }], createTestDb()), ["evidence.headline"]);
  });

  test("row 3: the list leaves out only the copies that the schema keeps equal", () => {
    const model = read(MODEL);
    const schema = read("database/schema.sql");
    assert.ok(hidesOnlySyncedCopies(model, schema), `The copy filter and the trigger differ. Rule: ${GUIDE}, row 3.`);
    assert.ok(!hidesOnlySyncedCopies(model.replace("evidence_id IS NULL", "1"), schema));
    assert.ok(!hidesOnlySyncedCopies(model, schema.replace("published_draft = NEW.published_draft", "")));
  });
});
