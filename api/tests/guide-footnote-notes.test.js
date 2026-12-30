// Guide test for setup/ARCHITECTURE/footnote-notes.md ("Cross-module behaviour",
// rows 1 to 4). Row 5 is behaviour, covered by
// admin/tests/admin-footnotes-panel.test.js.
//
// This file does not test behaviour. It reads source files as text and fails
// when code breaks a rule that the guide states. Each check is a pure function
// of the file texts, so the "each scan can fail" block can feed it a broken copy.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { SOURCES } = require("../lib/rich-text-sources");

const REPO = path.resolve(__dirname, "..", "..");
const GUIDE = "setup/ARCHITECTURE/footnote-notes.md";
const read = (relPath) => fs.readFileSync(path.join(REPO, relPath), "utf8");

const VALIDATOR = "api/lib/rich-text-document.js";
const ROUTE = "api/routes/footnote-notes.js";
const MODEL = "api/models/footnote-note.model.js";
const CHECKER = "api/scripts/check-rich-text.js";
const SCHEMA = "database/schema.sql";

// Tables with a body shadow that the propagation leaves out, with the reason.
const NO_FOOTNOTES = {
  collections: "admin-collection-editor.js turns footnotes off",
  witness_texts: "api/routes/witnesses.js refuses a footnote node",
};

const keepsNoteId = (validator) =>
  /unknownKeys\(node, \[[^\]]*"noteId"/.test(validator) && validator.includes("out.noteId = node.noteId");

const rewritesPages = (route) =>
  /router\.put\("\/:id"[\s\S]*?regenerateRecordPages\(changed\)/.test(route);

/** The note writes that do not run in a transaction and rewrite the bodies. */
const looseWrites = (model) =>
  ["create", "update", "remove"].filter((name) => {
    const body = model.match(new RegExp(`\\nfunction ${name}\\([\\s\\S]*?\\n}\\n`))?.[0] ?? "";
    return !(body.includes("db.transaction(") && body.includes("rewriteRecordBodies("));
  });

/** `table.column` of every column that has a plain-text shadow in the schema. */
function shadowedColumns(schema) {
  const tables = schema.matchAll(/CREATE TABLE (?:IF NOT EXISTS )?(\w+) \(([\s\S]*?)\n\);/g);
  return [...tables].flatMap(([, table, body]) =>
    [...body.matchAll(/^\s+(\w+)_plain\s+TEXT/gm)].map(([, column]) => `${table}.${column}`),
  );
}

const unlisted = (schema, sources) => {
  const listed = new Set(sources.flatMap((s) => s.fields.map((field) => `${s.table}.${field}`)));
  return shadowedColumns(schema).filter(
    (column) => !listed.has(column) && !NO_FOOTNOTES[column.split(".")[0]],
  );
};

describe(`${GUIDE}: cross-module behaviour`, () => {
  test("row 1: the validator keeps noteId", () => {
    assert.ok(keepsNoteId(read(VALIDATOR)), `${GUIDE} row 1: ${VALIDATOR} drops noteId.`);
  });

  test("row 2: a PUT rewrites the changed public pages", () => {
    assert.ok(rewritesPages(read(ROUTE)), `${GUIDE} row 2: ${ROUTE} PUT does not rewrite pages.`);
  });

  test("row 3: each write is one transaction, and a stored body is validated", () => {
    const model = read(MODEL);
    assert.deepEqual(looseWrites(model), [], `${GUIDE} row 3: ${MODEL} writes outside a transaction.`);
    assert.ok(model.includes("validateDocument(body, field)"), `${GUIDE} row 3: ${MODEL} rewrites an unchecked body.`);
  });

  test("row 4: every body field with a shadow is in SOURCES", () => {
    const schema = read(SCHEMA);
    assert.ok(shadowedColumns(schema).length >= SOURCES.length, `${GUIDE} row 4: the schema scan found too little.`);
    assert.deepEqual(unlisted(schema, SOURCES), [], `${GUIDE} row 4: add these to api/lib/rich-text-sources.js.`);
    for (const file of [MODEL, CHECKER]) {
      assert.match(read(file), /require\("\.\.\/lib\/rich-text-sources"\)/, `${GUIDE} row 4: ${file} has its own list.`);
    }
  });
});

describe(`${GUIDE}: each scan can fail`, () => {
  test("a broken copy is reported", () => {
    assert.equal(keepsNoteId(read(VALIDATOR).replace("out.noteId = node.noteId", "")), false);
    assert.equal(rewritesPages(read(ROUTE).replace("regenerateRecordPages(changed)", "")), false);
    assert.deepEqual(looseWrites(read(MODEL).replaceAll("db.transaction(", "run(")), ["create", "update", "remove"]);
    assert.deepEqual(unlisted(read(SCHEMA), SOURCES.filter((s) => s.table !== "evidence")), ["evidence.description"]);
    assert.match(read("api/routes/witnesses.js"), /REFUSED_NODE = \/"type":"\(footnote\|/, "NO_FOOTNOTES: the route no longer refuses them.");
  });
});
